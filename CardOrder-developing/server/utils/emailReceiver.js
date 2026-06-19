import Imap from 'imap';
import { simpleParser } from 'mailparser';
import fs from 'fs/promises';
import path from 'path';
import Sales from '../models/sales.js';
import { fileURLToPath } from 'url';
import { emitNotification } from './socket.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class EmailReceiver {
    constructor() {
        this.imap = null;
        this.isConnected = false;
    }

    connect() {
        return new Promise((resolve, reject) => {
            this.imap = new Imap({
                user: process.env.IMAP_USER,
                password: process.env.IMAP_PASS,
                host: process.env.IMAP_HOST || 'imap.gmail.com',
                port: process.env.IMAP_PORT || 993,
                tls: true,
                tlsOptions: { rejectUnauthorized: false }
            });

            this.imap.once('ready', () => {
                this.isConnected = true;
                console.log('IMAP connection established');
                resolve();
            });

            this.imap.once('error', (err) => {
                console.error('IMAP connection error:', err);
                reject(err);
            });

            this.imap.connect();
        });
    }

    disconnect() {
        if (this.imap && this.isConnected) {
            this.imap.end();
            this.isConnected = false;
        }
    }

    async processInbox() {
        return new Promise((resolve, reject) => {
            this.imap.openBox('INBOX', false, (err, box) => {
                if (err) {
                    console.error('Error opening inbox:', err);
                    reject(err);
                    return;
                }

                console.log(`Opened inbox with ${box.messages.total} messages`);

                // Search for all messages and take the last 50 to check for replies
                this.imap.search(['ALL'], (err, results) => {
                    if (err) {
                        console.error('Error searching messages:', err);
                        reject(err);
                        return;
                    }

                    console.log(`Found ${results.length} total messages`);
                    if (results.length > 0) {
                        // Take the last 20 messages to check for replies (faster processing)
                        results = results.slice(-20);
                        console.log(`Will check last ${results.length} messages for replies`);
                    }

                    if (results.length === 0) {
                        console.log('No messages to process');
                        resolve([]);
                        return;
                    }

                    processMessages.call(this, results);
                });

                function processMessages(messageIds) {
                    console.log(`Processing ${messageIds.length} messages...`);
                    const fetch = this.imap.fetch(messageIds, {
                        bodies: '',
                        markSeen: false
                    });

                    const processedEmails = [];

                    fetch.on('message', (msg) => {
                        msg.on('body', async (stream) => {
                            try {
                                const parsed = await simpleParser(stream);
                                const processedEmail = await this.processEmail(parsed);
                                if (processedEmail) {
                                    processedEmails.push(processedEmail);
                                }
                            } catch (error) {
                                console.error('Error processing email:', error);
                            }
                        });
                    });

                    fetch.once('end', () => {
                        console.log(`Processed ${processedEmails.length} emails`);
                        resolve(processedEmails);
                    });

                    fetch.once('error', (err) => {
                        console.error('Fetch error:', err);
                        reject(err);
                    });
                }
            });
        });
    }

    async processEmail(parsedEmail) {
        try {
            const subject = (parsedEmail.subject || '').toString();
            const projectSubjectPattern = /Card Order Request|Thread ID:|order-[^-]+-\d+/i;

            // Only process emails that belong to the project workflow
            if (!projectSubjectPattern.test(subject) && !projectSubjectPattern.test(parsedEmail.inReplyTo || '')) {
            console.log('Skipping unrelated email subject:', subject);
                return null;
            }

            console.log('=== STARTING EMAIL PROCESSING ===');
            console.log('Processing email with subject:', subject);
            console.log('From:', parsedEmail.from?.text || parsedEmail.from?.value?.[0]?.address);
            console.log('To:', parsedEmail.to?.text || parsedEmail.to?.value?.[0]?.address);

            // Extract thread ID from subject or references
            const threadId = this.extractThreadId(parsedEmail);

            if (!threadId) {
                console.log('❌ No thread ID found, skipping email');
                return null;
            }

            console.log(`✅ Found threadId: ${threadId}`);

            // Find the order by thread ID in email communications
            console.log('Searching for order with threadId...');
            const order = await Sales.findOne({
                'emailCommunications.emailThreadId': threadId,
                'emailCommunications.emailType': 'system'
            }).populate('createdBy', 'role firstName lastName');

            if (!order) {
                console.log(`❌ No order found for thread ${threadId}`);
                console.log('Let me check what orders exist with email communications...');
                try {
                    const ordersWithEmails = await Sales.find({
                        'emailCommunications.0': { $exists: true }
                    }).select('_id emailCommunications').limit(5);

                    console.log(`Found ${ordersWithEmails.length} orders with email communications:`);
                    ordersWithEmails.forEach((o, i) => {
                        console.log(`Order ${i + 1} (${o._id}):`);
                        o.emailCommunications.forEach((email, j) => {
                            console.log(`  Email ${j + 1}: type=${email.emailType}, threadId=${email.emailThreadId}`);
                        });
                    });
                } catch (dbError) {
                    console.error('Error checking database:', dbError);
                }
                return null;
            }

            console.log(`✅ Found order ${order._id} for thread ${threadId}`);

            // Check if this reply has already been processed
            const existingReply = order.emailCommunications.find(email =>
                email.emailType === 'vendor_reply' &&
                email.messageId === parsedEmail.messageId
            );

            if (existingReply) {
                console.log('⚠️ Email already processed (duplicate messageId)');
                return null;
            }

            console.log('Processing attachments...');
            // Process attachments
            const attachments = [];
            if (parsedEmail.attachments && parsedEmail.attachments.length > 0) {
                console.log(`Found ${parsedEmail.attachments.length} attachments`);
                for (const attachment of parsedEmail.attachments) {
                    const attachmentPath = await this.saveAttachment(attachment, threadId);
                    if (attachmentPath) {
                        attachments.push(attachmentPath);
                        console.log(`✅ Saved attachment: ${attachmentPath}`);
                    }
                }
            } else {
                console.log('No attachments found');
            }

            console.log('Creating email communication record...');
            // Add email communication to order using atomic update
            const message = (parsedEmail.text || parsedEmail.html || parsedEmail.subject || 'Vendor reply received').trim();
            const emailComm = {
                emailType: 'vendor_reply',
                message: message,
                subject: (parsedEmail.subject || '').trim(),
                fromEmail: (parsedEmail.from?.text || parsedEmail.from?.value?.[0]?.address || 'unknown').trim(),
                toEmail: (process.env.IMAP_USER || 'system').trim(),
                emailThreadId: threadId,
                messageId: parsedEmail.messageId,
                attachments: attachments
            };

            console.log('Email comm to add:', JSON.stringify(emailComm, null, 2));

            // Use findOneAndUpdate for atomic operation with duplicate check
            const updatedOrder = await Sales.findOneAndUpdate(
                {
                    _id: order._id,
                    'emailCommunications': { $not: { $elemMatch: { emailType: 'vendor_reply', messageId: parsedEmail.messageId } } }
                },
                {
                    $push: { emailCommunications: emailComm },
                    $set: { orderStatus: 'approvalpending' }
                },
                { new: true }
            );

            if (updatedOrder) {
                console.log(`✅ SUCCESSFULLY processed vendor reply for order ${order._id}`);

                // Determine who to notify based on order creator's role
                // Use original 'order' object since it's already populated with createdBy
                const creatorRole = order.createdBy?.role || 'admin';
                const creatorName = order.createdBy?.firstName || 'Admin';

                // Emit notification about vendor reply
                if (attachments.length > 0) {
                    await emitNotification(creatorRole, "📎 Vendor Attachment Received", `Vendor has sent ${attachments.length} attachment(s) for order "${updatedOrder.designName}". Please review.`, {
                        type: "success",
                        orderId: updatedOrder._id,
                        orderName: updatedOrder.designName,
                        attachmentCount: attachments.length,
                        action: "viewAttachments"
                    });

                    // Also notify graphic if attachments are received
                    if (creatorRole !== 'graphic') {
                        await emitNotification("graphic", "📎 Vendor Attachment for Review", `Attachments received for order "${updatedOrder.designName}" from vendor.`, {
                            type: "info",
                            orderId: updatedOrder._id,
                            orderName: updatedOrder.designName,
                            attachmentCount: attachments.length,
                        });
                    }
                } else {
                    await emitNotification(creatorRole, "📧 Vendor Reply Received", `Vendor has replied for order "${updatedOrder.designName}". Please review.`, {
                        type: "info",
                        orderId: updatedOrder._id,
                        orderName: updatedOrder.designName,
                        action: "viewEmail"
                    });
                }

                console.log('=== EMAIL PROCESSING COMPLETE ===');
                return emailComm;
            } else {
                console.log('⚠️ Email already processed or update failed');
                return null;
            }

        } catch (error) {
            console.error('❌ Error processing email:', error);
            return null;
        }
    }

    extractThreadId(parsedEmail) {
        console.log('=== EXTRACTING THREAD ID ===');
        console.log('Subject:', parsedEmail.subject);
        console.log('In-Reply-To:', parsedEmail.inReplyTo);

        // PRIORITY 1: Extract from In-Reply-To header (most reliable for replies)
        if (parsedEmail.inReplyTo) {
            console.log('Checking In-Reply-To header...');
            const inReplyMatch = parsedEmail.inReplyTo.match(/<(order-[^-]+-\d+)/);
            if (inReplyMatch) {
                console.log(`✅ Thread ID found in In-Reply-To: ${inReplyMatch[1]}`);
                return inReplyMatch[1];
            }
        }

        // PRIORITY 2: Extract from subject line
        if (parsedEmail.subject) {
            // Try to extract [Thread ID: order-xxx-yyy]
            const bracketMatch = parsedEmail.subject.match(/\[Thread ID: (order-[^\]]+)\]/);
            if (bracketMatch) {
                console.log(`✅ Thread ID found in subject brackets: ${bracketMatch[1]}`);
                return bracketMatch[1];
            }

            // Try to extract Thread ID: order-xxx-yyy (without brackets)
            const textMatch = parsedEmail.subject.match(/Thread ID: (order-[^\s\]]+)/);
            if (textMatch) {
                console.log(`✅ Thread ID found in subject text: ${textMatch[1]}`);
                return textMatch[1];
            }

            // Try direct order-*-* pattern
            const orderMatch = parsedEmail.subject.match(/(order-[^-]+-\d+)/);
            if (orderMatch) {
                console.log(`✅ Thread ID found in subject pattern: ${orderMatch[1]}`);
                return orderMatch[1];
            }
        }

        // PRIORITY 3: Extract from email body
        const bodyContent = parsedEmail.text || parsedEmail.html || '';
        if (bodyContent.length > 0) {
            // Look for Thread ID in body
            const bodyMatch = bodyContent.match(/Thread ID: (order-[^\s<\)\]\n]+)/);
            if (bodyMatch) {
                console.log(`✅ Thread ID found in body: ${bodyMatch[1]}`);
                return bodyMatch[1];
            }
        }

        // PRIORITY 4: Extract from References header (array format)
        if (parsedEmail.references && Array.isArray(parsedEmail.references)) {
            for (const ref of parsedEmail.references) {
                const refMatch = ref.match(/(order-[^-]+-\d+)/);
                if (refMatch) {
                    console.log(`✅ Thread ID found in References: ${refMatch[1]}`);
                    return refMatch[1];
                }
            }
        }

        // PRIORITY 5: Try to extract from Message-ID itself if it's from system
        if (parsedEmail.messageId) {
            const msgMatch = parsedEmail.messageId.match(/(order-[^-]+-\d+)/);
            if (msgMatch) {
                console.log(`✅ Thread ID found in Message-ID: ${msgMatch[1]}`);
                return msgMatch[1];
            }
        }

        console.log('❌ No thread ID found in any field');
        return null;
    }

    async saveAttachment(attachment, threadId) {
        try {
            const uploadsDir = path.join(process.cwd(), 'uploads', 'email_attachments');
            await fs.mkdir(uploadsDir, { recursive: true });

            const filename = `${threadId}_${Date.now()}_${attachment.filename || 'attachment'}`;
            const filePath = path.join(uploadsDir, filename);

            await fs.writeFile(filePath, attachment.content);

            return `email_attachments/${filename}`;
        } catch (error) {
            console.error('Error saving attachment:', error);
            return null;
        }
    }

    async startMonitoring(intervalMinutes = 1) {
        console.log(`Starting email monitoring every ${intervalMinutes} minute(s)`);

        const monitor = async () => {
            try {
                if (!this.isConnected) {
                    await this.connect();
                }

                await this.processInbox();
            } catch (error) {
                console.error('Error in email monitoring:', error);
                this.isConnected = false;
            }
        };

        // Initial check
        await monitor();

        // Set up periodic checking
        setInterval(monitor, intervalMinutes * 60 * 1000);
    }

    // Manual trigger for testing
    async checkEmailsNow() {
        console.log('=== MANUAL EMAIL CHECK TRIGGERED ===');
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            const results = await this.processInbox();
            console.log(`Manual check completed. Processed ${results.length} emails.`);
            return results;
        } catch (error) {
            console.error('Error in manual email check:', error);
            return [];
        }
    }
}

export default EmailReceiver;
import nodemailer from 'nodemailer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Utility function to generate a consistent messageId for an order
const generateMessageId = (orderId, timestamp) => {
    // Generate a consistent messageId based on orderId and timestamp
    // This ensures it's unique and can be consistently referenced
    return `order-${orderId}-${timestamp}@cardproject.local`;
};

// Create transporter
const createTransporter = () => {
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: process.env.SMTP_PORT || 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });
};

// Send system email to vendor
export const sendOrderEmailToVendor = async (order, vendor, isReply = false, emailCommunication = null, isApproved = null, reason = '', extraAttachments = [], graphicData = null) => {
    try {
        const transporter = createTransporter();

        // Generate unique thread ID for email conversation
        const threadId = `order-${order._id}-${Date.now()}`;

        // For reply, use existing threadId
        const actualThreadId = isReply ? emailCommunication.emailThreadId : threadId;

        // Generate consistent messageId - this will be used for email threading
        // For initial email, we use the threadId to create messageId
        // For replies, we'll use the stored messageId from original email
        const consistentMessageId = generateMessageId(order._id, isReply ? emailCommunication.emailThreadId.split('-')[1] : Date.now());

        // Prepare attachments
        const attachments = [];

        // Add card photo if exists (only for initial email)
        if (!isReply && order.cardPhoto) {
            const cardPhotoPath = path.join(process.cwd(), 'uploads', order.cardPhoto);
            if (fs.existsSync(cardPhotoPath)) {
                attachments.push({
                    filename: `card_photo_${order.designName}.jpg`,
                    path: cardPhotoPath
                });
            }
        }

        // Add uploadZip if exists (only for initial email)
        if (!isReply && order.uploadZip) {
            const zipPath = path.join(process.cwd(), 'uploads', order.uploadZip);
            if (fs.existsSync(zipPath)) {
                attachments.push({
                    filename: `design_files_${order.designName}.zip`,
                    path: zipPath
                });
            }
        }

        // Add uploadExcel if exists (only for initial email)
        if (!isReply && order.uploadExcel) {
            if (Array.isArray(order.uploadExcel)) {
                order.uploadExcel.forEach((excel, index) => {
                    const excelPath = path.join(process.cwd(), 'uploads', excel.filename || excel);
                    if (fs.existsSync(excelPath)) {
                        attachments.push({
                            filename: excel.originalName || `excel_file_${index + 1}.xlsx`,
                            path: excelPath
                        });
                    }
                });
            } else {
                const excelPath = path.join(process.cwd(), 'uploads', order.uploadExcel);
                if (fs.existsSync(excelPath)) {
                    attachments.push({
                        filename: `data_file_${order.designName}.xlsx`,
                        path: excelPath
                    });
                }
            }
        }

        // Add any additional attachments (only for initial email)
        if (!isReply && order.attachments && Array.isArray(order.attachments)) {
            order.attachments.forEach((attachment, index) => {
                const attachmentPath = path.join(process.cwd(), 'uploads', attachment);
                if (fs.existsSync(attachmentPath)) {
                    attachments.push({
                        filename: `attachment_${index + 1}_${path.basename(attachment)}`,
                        path: attachmentPath
                    });
                }
            });
        }

        // Add CDR file from Graphic model if available (only for initial email)
        if (!isReply && graphicData && graphicData.cdrs && graphicData.cdrs.length > 0) {
            const latestCdr = graphicData.cdrs[graphicData.cdrs.length - 1];
            if (latestCdr.uploadCdr) {
                const cdrPath = path.join(process.cwd(), 'uploads', latestCdr.uploadCdr);
                if (fs.existsSync(cdrPath)) {
                    attachments.push({
                        filename: `cdr_file_${order.designName}.cdr`,
                        path: cdrPath
                    });
                }
            }
            
            // Add drive link as text in email body if available (will be added to htmlContent below)
        }

        // Add PO file if exists (only for initial email)
        if (!isReply && order.uploadPO) {
            const poPath = path.join(process.cwd(), 'uploads', order.uploadPO);
            if (fs.existsSync(poPath)) {
                attachments.push({
                    filename: `po_${order.designName}.pdf`,
                    path: poPath
                });
            }
        }

        // Include any extra attachments provided for replies
        if (Array.isArray(extraAttachments) && extraAttachments.length > 0) {
            extraAttachments.forEach((att, idx) => {
                const attachmentPath = path.join(process.cwd(), 'uploads', att);
                if (fs.existsSync(attachmentPath)) {
                    attachments.push({ filename: `reply_attachment_${idx + 1}_${path.basename(att)}`, path: attachmentPath });
                }
            });
        }

        // Subject and content based on type
        let subject, htmlContent, headers;

        if (isReply) {
            // Find original system email subject from order's emailCommunications
            const originalCommFromOrder = order.emailCommunications?.find(c => c.emailType === 'system');

            // Clean up the subject - remove Thread ID if it exists from old emails
            const cleanSubject = (subj) => {
                if (!subj) return 'Card Order Request';
                // Remove [Thread ID: ...] from the subject
                return subj.replace(/\s*\[Thread ID: [^\]]+\]/g, '');
            };

            const baseSubject = originalCommFromOrder ? cleanSubject(originalCommFromOrder.subject) : 'Card Order Request';

            // For approval/rejection emails, don't add "Re:" - keep same subject
            // For other replies (like CDR reupload), add "Re:"
            const isApprovalOrRejection = isApproved !== null; // isApproved is either true or false, null means it's not approval/rejection
            subject = isApprovalOrRejection ? baseSubject : `Re: ${baseSubject}`;

            // Get the original email's actual messageId for proper threading
            // Use both the passed parameter and the one from order to ensure we have the right one
            let originalMessageId = emailCommunication?.messageId || originalCommFromOrder?.messageId;

            // If still no messageId, try to reconstruct it from threadId
            if (!originalMessageId && emailCommunication?.emailThreadId) {
                // emailThreadId format: order-<id>-<timestamp>
                // messageId format: order-<id>-<timestamp>@cardproject.local
                originalMessageId = `${emailCommunication.emailThreadId}@cardproject.local`;
            }

            if (!originalMessageId && originalCommFromOrder?.emailThreadId) {
                originalMessageId = `${originalCommFromOrder.emailThreadId}@cardproject.local`;

            }

            // Short reply for CDR reupload flows: only include the reason and drive link (if any)
            const isShortCdrReupload = typeof reason === 'string' && reason.toLowerCase().includes('cdr reupload');


            // If no originalMessageId found, log WARNING
            if (!originalMessageId) {
                console.warn(`[EMAIL THREADING WARNING] No messageId found for order ${order._id}! Email threading may fail.`);
                console.warn(`emailCommunication object:`, emailCommunication);
                console.warn(`originalCommFromOrder object:`, originalCommFromOrder);
            }

            if (isShortCdrReupload) {
                // try get drive link from graphicData if provided
                const driveLinkForReply = graphicData && graphicData.cdrs && graphicData.cdrs.length > 0
                    ? graphicData.cdrs[graphicData.cdrs.length - 1].driveLink
                    : null;

                htmlContent = `
                    <div>
                        <p style="margin:0; font-weight: bold;">✦ ${reason} ✦</p>
                        ${driveLinkForReply ? `<p style="margin-top:8px;"><a href="${driveLinkForReply}" style="color:#0066cc; text-decoration:none;">${driveLinkForReply}</a></p>` : ''}
                    </div>
                `;
            } else {
                htmlContent = `
                    <div>
                        <p>Dear Vendor,</p>

                        ${isApproved ?
                        '<p> Artwork approved. please proceed </p>' :
                        `<p>Unfortunately, Your artwork is not Approved</p>
                             <div>
                                <p style="margin: 0; font-weight: bold;"> ${reason} </p>
                             </div>
                             `
                    }
                        <p>Best regards,<br>Card Project Team</p>

                        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
                    </div>
                `;
            }

            // Build references from all communications (all messageIds in the thread)
            const references = order.emailCommunications
                .filter(c => c.messageId)
                .map(c => `<${c.messageId}>`)
                .join(' ');

            // CRITICAL: Use the actual messageId from the original email, NOT the threadId
            const inReplyToValue = originalMessageId ? `<${originalMessageId}>` : null;

            // Build complete references chain - include original and all other messages
            let referencesValue = '';
            if (originalMessageId) {
                referencesValue = originalMessageId.startsWith('<') ? originalMessageId : `<${originalMessageId}>`;
            }
            if (references && references !== referencesValue) {
                referencesValue = referencesValue ? `${referencesValue} ${references}` : references;
            }

            headers = {
                'Message-ID': `<${actualThreadId}-reply-${Date.now()}@cardproject.local>`,
                'In-Reply-To': inReplyToValue || undefined,
                'References': referencesValue || undefined
            };

            // Remove undefined headers
            Object.keys(headers).forEach(key => headers[key] === undefined && delete headers[key]);
        } else {
            subject = `Card Order Request - ${order.designName} (${order.quantity} cards)`;

            // Get card type display - use customCardType if Others is selected
            const cardTypeDisplay = order.cardType === 'Others' && order.customCardType
                ? order.customCardType.toUpperCase()
                : order.cardType?.toUpperCase();

            // Check if we have drive link from CDR
            const driveLink = graphicData && graphicData.cdrs && graphicData.cdrs.length > 0
                ? graphicData.cdrs[graphicData.cdrs.length - 1].driveLink
                : null;

            htmlContent = `
<div>

  <p style="margin: 0 0 10px 0;">Dear ${vendor.vendorName},</p>
  <p>We would like to place an order for printing PVC cards as per the details mentioned below:</p>

  <div style="border-radius: 4px;">
    <p style="font-weight: bold; margin: 4px 0;">DESIGN NAME: ${order.designName?.toUpperCase()}</p>
    <p style="font-weight: bold; margin: 4px 0;">CARD TYPE: ${cardTypeDisplay}</p>
    <p style="font-weight: bold; margin: 4px 0;">DATA TYPE: ${order.dataType?.toUpperCase()}</p>
    <p style="font-weight: bold; margin: 4px 0;">QUANTITY: ${String(order.quantity).toUpperCase()}</p>
    <p style="font-weight: bold; margin: 4px 0;">FINISHING: ${order.finishing?.toUpperCase()}</p>
  </div>

  ${order.notes ? `<div>
    <p>${order.notes}</p>
  </div>` : ''}

  ${driveLink ? `<div style="margin: 10px 0; padding: 10px; background-color: #f5f5f5; border-left: 4px solid #0066cc;">
    <p style="margin: 0 0 5px 0; font-weight: bold;">CDR File Link:</p>
    <p style="margin: 0;"><a href="${driveLink}" style="color: #0066cc; text-decoration: none;">${driveLink}</a></p>
  </div>` : ''}

  <p style="margin: 10px 0 0 0;">Thanks and Regards</p>
  <p style="margin: 2px 0;">${order.from}</p>
  <p style="margin: 2px 0;">+91 7625985645</p>
  <p style="margin: 2px 0;">E-14 Third Floor, Sector-3, Near HCL Technology</p>
  <p style="margin: 2px 0;">Noida-201301</p>

</div>
`;



            headers = {
                'Message-ID': `<${consistentMessageId}>`,
                'References': `<${consistentMessageId}>`
            };
        }

        // Build CC list: permanent CC + vendor-specific optional CC
        const ccList = [];
        if (process.env.PERMANENT_CC_EMAIL) ccList.push(process.env.PERMANENT_CC_EMAIL);
        // vendor.ccEmails may be an array (new) or ccEmail may be legacy single string
        if (vendor && Array.isArray(vendor.ccEmails) && vendor.ccEmails.length) ccList.push(...vendor.ccEmails);
        else if (vendor && vendor.ccEmail) ccList.push(vendor.ccEmail);

        const mailOptions = {
            from: process.env.SMTP_USER,
            to: vendor.email,
            subject: subject,
            html: htmlContent,
            attachments: attachments,
            headers: headers
        };

        if (ccList.length > 0) {
            mailOptions.cc = ccList.join(', ');
            console.log(`📧 CCs applied: ${mailOptions.cc}`);
        }

        const info = await transporter.sendMail(mailOptions);
        console.log(`${isReply ? 'Reply' : 'Email'} sent successfully to vendor ${vendor.vendorName} (${vendor.email}) for order ${order._id}, Message-ID: ${info.messageId}`);

        // Log the response for debugging
        if (isReply) {
            console.log(`[EMAIL THREADING] Reply Email Info:`, {
                messageId: info.messageId,
                orderId: order._id,
                vendorEmail: vendor.email,
                headers: {
                    messageId: mailOptions.headers['Message-ID'],
                    inReplyTo: mailOptions.headers['In-Reply-To'],
                    references: mailOptions.headers['References']
                }
            });
        } else {
            console.log(`[EMAIL THREADING] Initial Email Info:`, {
                messageId: info.messageId,
                orderId: order._id,
                vendorEmail: vendor.email,
                headers: {
                    messageId: mailOptions.headers['Message-ID'],
                    references: mailOptions.headers['References']
                }
            });
        }

        return {
            success: true,
            messageId: consistentMessageId,  // Return our consistent messageId for threading
            threadId: actualThreadId
        };
    } catch (error) {
        console.error('Error sending email:', error);
        return {
            success: false,
            error: error.message
        };
    }
};

// Export createTransporter function
export { createTransporter };
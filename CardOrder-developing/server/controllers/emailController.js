import Sales from '../models/sales.js';
import Vendor from '../models/vendorReg.js';
import Graphic from '../models/graphic.js';
import User from '../models/user.js';
import { sendOrderEmailToVendor, createTransporter } from '../utils/emailService.js';
import { emitNotification } from '../utils/socket.js';
import path from 'path';
import fs from 'fs/promises';
import nodemailer from 'nodemailer';

// Send system email to vendor for order
export const sendOrderEmail = async (request, reply) => {
    try {
        const { orderId } = request.params;
        const userId = request.user.id;

        // Find order and populate vendor
        const order = await Sales.findById(orderId).populate('vendor');
        if (!order) {
            return reply.code(404).send({ success: false, message: 'Order not found' });
        }

        if (!order.vendor) {
            return reply.code(400).send({ success: false, message: 'Order has no assigned vendor' });
        }

        // Fetch Graphic data to get CDR file/link
        let graphicData = null;
        try {
            graphicData = await Graphic.findOne({ sales: orderId });
        } catch (err) {
            console.warn('Failed to fetch graphic data for CDR:', err.message);
        }

        // Send email
        const emailResult = await sendOrderEmailToVendor(order, order.vendor, false, null, null, '', [], graphicData);
        if (!emailResult.success) {
            return reply.code(500).send({ success: false, message: 'Failed to send email', error: emailResult.error });
        }

        // Add email communication to order
        const emailComm = {
            emailType: 'system',
            subject: `Card Order Request - ${order.designName} (${order.quantity} cards) [Thread ID: ${emailResult.threadId}]`,
            message: `System generated order email sent to vendor`,
            fromEmail: process.env.SMTP_USER,
            toEmail: order.vendor.email,
            emailThreadId: emailResult.threadId,
            messageId: emailResult.messageId,
            approvalStatus: 'approved', // System emails are auto-approved
            attachments: []
        };

        order.emailCommunications = order.emailCommunications || [];
        order.emailCommunications.push(emailComm);
        await order.save();

        // Update order status
        order.orderStatus = 'mailsent';
        await order.save();

        reply.send({
            success: true,
            message: 'Email sent successfully to vendor',
            data: {
                emailId: emailComm._id,
                threadId: emailResult.threadId,
                messageId: emailResult.messageId
            }
        });

    } catch (error) {
        console.error('Error sending order email:', error);
        reply.code(500).send({ success: false, message: 'Internal server error' });
    }
};

// Get email communications for an order
export const getOrderEmails = async (request, reply) => {
    try {
        const { orderId } = request.params;

        const order = await Sales.findById(orderId).populate('emailCommunications.approvedBy', 'firstName lastName');
        if (!order) {
            return reply.code(404).send({ success: false, message: 'Order not found' });
        }

        // Add timestamps to email communications if they don't have them
        const emails = (order.emailCommunications || []).map((email, index) => ({
            ...email.toObject(),
            _id: email._id || `email_${index}`,
            createdAt: email.createdAt || order.createdAt,
            updatedAt: email.updatedAt || order.updatedAt
        }));

        reply.send({
            success: true,
            data: emails
        });

    } catch (error) {
        console.error('Error fetching order emails:', error);
        reply.code(500).send({ success: false, message: 'Internal server error' });
    }
};

// Download attachment
export const downloadAttachment = async (request, reply) => {
    try {
        const { orderId, emailIndex, attachmentIndex } = request.params;

        const order = await Sales.findById(orderId);
        if (!order) {
            return reply.code(404).send({ success: false, message: 'Order not found' });
        }

        if (!order.emailCommunications || !order.emailCommunications[emailIndex]) {
            return reply.code(404).send({ success: false, message: 'Email communication not found' });
        }

        const email = order.emailCommunications[emailIndex];
        if (!email.attachments || email.attachments.length <= attachmentIndex) {
            return reply.code(404).send({ success: false, message: 'Attachment not found' });
        }

        const attachment = email.attachments[attachmentIndex];
        const filePath = path.join(process.cwd(), 'uploads', attachment.path);

        // Check if file exists
        try {
            await fs.access(filePath);
        } catch (error) {
            return reply.code(404).send({ success: false, message: 'File not found on server' });
        }

        // Set appropriate headers
        reply.header('Content-Type', attachment.mimeType);
        reply.header('Content-Disposition', `attachment; filename="${attachment.originalName}"`);

        // Stream the file
        const fileStream = require('fs').createReadStream(filePath);
        reply.send(fileStream);

    } catch (error) {
        console.error('Error downloading attachment:', error);
        reply.code(500).send({ success: false, message: 'Internal server error' });
    }
};

// Get all email communications with pagination
export const getAllEmails = async (request, reply) => {
    try {
        const { page = 1, limit = 10, status, approvalStatus, vendorId, orderId } = request.query;

        const query = {};
        if (status) query.status = status;
        if (approvalStatus) query.approvalStatus = approvalStatus;
        if (vendorId) query.vendorId = vendorId;
        if (orderId) query.orderId = orderId;

        const skip = (page - 1) * limit;

        const emails = await EmailCommunication.find(query)
            .populate('orderId', 'designName quantity orderStatus')
            .populate('vendorId', 'vendorName email')
            .populate('approvedBy', 'firstName lastName')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        const total = await EmailCommunication.countDocuments(query);

        reply.send({
            success: true,
            data: emails,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error('Error fetching emails:', error);
        reply.code(500).send({ success: false, message: 'Internal server error' });
    }
};

// Reply to vendor from order creator (approval page)
export const replyToVendor = async (request, reply) => {
    try {
        const { orderId } = request.params;
        const { message = '', attachments = [], action } = request.body || {};
        const reuploadFlag = request.body?.reupload || request.body?.reuploadCdr || false;
        const userId = request.user?.id;

        const order = await Sales.findById(orderId).populate('vendor');
        if (!order) return reply.code(404).send({ success: false, message: 'Order not found' });
        if (!order.vendor) return reply.code(400).send({ success: false, message: 'Order has no assigned vendor' });

        // find original system communication (thread root)
        const originalComm = (order.emailCommunications || []).find(c => c.emailType === 'system') || (order.emailCommunications || [])[0] || null;


        const isApproved = String(action).toLowerCase() === 'approve';

        // Send threaded email to vendor using existing email service
        const emailResult = await sendOrderEmailToVendor(order, order.vendor, true, originalComm, isApproved, message, attachments);
        if (!emailResult.success) {
            return reply.code(500).send({ success: false, message: 'Failed to send reply email', error: emailResult.error });
        }

        // Resolve sender info
        let fromEmail = process.env.SMTP_USER;
        if (userId) {
            const user = await User.findById(userId).select('email firstName lastName');
            if (user && user.email) fromEmail = user.email;
        }

        const emailComm = {
            emailType: 'admin_reply',
            subject: originalComm ? `Re: ${originalComm.subject || 'Card Order Request'}` : `Re: Card Order Request`,
            message: message || (isApproved ? 'Approved' : 'Sent reply'),
            fromEmail,
            toEmail: order.vendor.email,
            emailThreadId: emailResult.threadId,
            messageId: emailResult.messageId,
            attachments: Array.isArray(attachments) ? attachments : [],
            approvalStatus: isApproved ? 'approved' : (String(action).toLowerCase() === 'reject' ? 'rejected' : 'pending')
        };

        order.emailCommunications = order.emailCommunications || [];
        order.emailCommunications.push(emailComm);

        // Update order status based on action
        if (isApproved) {
            order.orderStatus = 'approvalDone';
        } else if (String(action).toLowerCase() === 'reject') {
            order.orderStatus = 'notApproved';
        } else {
            // keep as approval pending if just a comment
            order.orderStatus = order.orderStatus || 'approvalpending';
        }

        // If reupload requested by approver, mark sale for reupload and attach files to Graphic
        try {
            const reupload = (typeof reuploadFlag === 'string') ? (reuploadFlag === 'yes' || reuploadFlag === 'true') : Boolean(reuploadFlag);
            if (reupload) {
                order.reuploadCDR = true;
                order.orderStatus = 'notApproved';

                // Attach provided filenames to Graphic.cdrs so graphic team sees them
                if (Array.isArray(attachments) && attachments.length) {
                    let graphic = await Graphic.findOne({ sales: order._id });
                    if (!graphic) {
                        graphic = await Graphic.create({ sales: order._id, cdrs: [] });
                    }
                    for (const f of attachments) {
                        graphic.cdrs.push({ uploadCdr: f });
                    }
                    await graphic.save();
                }

                // Notify graphic team to upload/review CDR
                try {
                    await emitNotification("graphic", "🔁 Reupload Requested", `Please upload CDR for order \"${order.designName}\" (reupload requested).`, {
                        type: "warning",
                        orderId: order._id,
                        orderName: order.designName,
                        action: "uploadCDR"
                    });
                } catch (e) {
                    console.warn('Failed to emit reupload notification from replyToVendor:', e.message);
                }
            }
        } catch (e) {
            console.warn('Error handling reupload flag in replyToVendor:', e.message);
        }

        await order.save();

        // Send notifications based on action
        if (isApproved) {
            // Notify graphic that order is approved
            await emitNotification("graphic", "✔️ Order Approved", `Order "${order.designName}" has been approved by admin. Proceeding with production.`, {
                type: "success",
                orderId: order._id,
                orderName: order.designName,
                action: "startProduction"
            });
            // Also notify accountant
            await emitNotification("account", "✔️ Order Approved", `Order "${order.designName}" has been approved. Waiting for next steps.`, {
                type: "success",
                orderId: order._id,
                orderName: order.designName
            });
        } else if (String(action).toLowerCase() === 'reject') {
            // Notify vendor that CDR needs revision
            await emitNotification("vendor", "❌ Feedback on CDR", `Your CDR for order "${order.designName}" requires revision. Please check the feedback and resubmit.`, {
                type: "warning",
                orderId: order._id,
                orderName: order.designName,
                action: "resubmitCDR",
                details: message || "CDR requires revision"
            });
        }

        reply.send({ success: true, message: 'Reply sent and saved to order', data: { threadId: emailResult.threadId, messageId: emailResult.messageId } });

    } catch (error) {
        console.error('Error replying to vendor:', error);
        reply.code(500).send({ success: false, message: 'Internal server error' });
    }
};

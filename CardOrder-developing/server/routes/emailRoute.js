import { sendOrderEmail, getOrderEmails, downloadAttachment, getAllEmails, replyToVendor } from '../controllers/emailController.js';
import { isAuth } from '../middlewares/isAuth.js';

const emailRoutes = async (fastify, options) => {
    // Send system email to vendor for order
    fastify.post('/orders/:orderId/send-email', {
        preHandler: isAuth,
        handler: sendOrderEmail
    });

    // Get email communications for an order
    fastify.get('/orders/:orderId/emails', {
        preHandler: isAuth,
        handler: getOrderEmails
    });

    // Download attachment from email
    fastify.get('/orders/:orderId/emails/:emailIndex/attachments/:attachmentIndex/download', {
        preHandler: isAuth,
        handler: downloadAttachment
    });

    // Get all email communications with pagination
    fastify.get('/emails', {
        preHandler: isAuth,
        handler: getAllEmails
    });

    // Reply to vendor from approval page (order creator)
    fastify.post('/orders/:orderId/reply', {
        preHandler: isAuth,
        handler: replyToVendor
    });

    // Compatibility: simple reply path used by frontend
    fastify.post('/reply/:orderId', {
        preHandler: isAuth,
        handler: replyToVendor
    });
};

export default emailRoutes;
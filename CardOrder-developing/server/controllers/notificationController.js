import Notification from "../models/notification.js";

// Get all notifications for current user
export const getUserNotifications = async (request, reply) => {
    try {
        const userId = request.user.id;
        if (!userId) {
            return reply.code(401).send({ success: false, message: "Unauthorized" });
        }

        // Get all notifications for user, sorted by newest first
        const notifications = await Notification.find({ userId })
            .populate("orderId", "designName _id")
            .sort({ createdAt: -1 })
            .limit(100); // Limit to 100 most recent

        // Count unread
        const unreadCount = await Notification.countDocuments({ userId, read: false });

        return reply.code(200).send({
            success: true,
            data: notifications,
            unreadCount
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Get unread notifications only
export const getUnreadNotifications = async (request, reply) => {
    try {
        const userId = request.user.id;
        if (!userId) {
            return reply.code(401).send({ success: false, message: "Unauthorized" });
        }

        const notifications = await Notification.find({ userId, read: false })
            .populate("orderId", "designName _id")
            .sort({ createdAt: -1 });

        return reply.code(200).send({
            success: true,
            data: notifications,
            count: notifications.length
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Mark notification as read
export const markNotificationAsRead = async (request, reply) => {
    try {
        const { notificationId } = request.params;
        const userId = request.user.id;

        const notification = await Notification.findById(notificationId);
        if (!notification) {
            return reply.code(404).send({ success: false, message: "Notification not found" });
        }

        // Check if user owns this notification
        if (notification.userId.toString() !== userId.toString()) {
            return reply.code(403).send({ success: false, message: "Access denied" });
        }

        notification.read = true;
        notification.readAt = new Date();
        await notification.save();

        return reply.code(200).send({
            success: true,
            message: "Notification marked as read",
            data: notification
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Mark all notifications as read
export const markAllNotificationsAsRead = async (request, reply) => {
    try {
        const userId = request.user.id;
        if (!userId) {
            return reply.code(401).send({ success: false, message: "Unauthorized" });
        }

        await Notification.updateMany(
            { userId, read: false },
            {
                $set: {
                    read: true,
                    readAt: new Date()
                }
            }
        );

        return reply.code(200).send({
            success: true,
            message: "All notifications marked as read"
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Delete a notification
export const deleteNotification = async (request, reply) => {
    try {
        const { notificationId } = request.params;
        const userId = request.user.id;

        const notification = await Notification.findById(notificationId);
        if (!notification) {
            return reply.code(404).send({ success: false, message: "Notification not found" });
        }

        // Check if user owns this notification
        if (notification.userId.toString() !== userId.toString()) {
            return reply.code(403).send({ success: false, message: "Access denied" });
        }

        await Notification.deleteOne({ _id: notificationId });

        return reply.code(200).send({
            success: true,
            message: "Notification deleted"
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Delete all notifications for user
export const deleteAllNotifications = async (request, reply) => {
    try {
        const userId = request.user.id;
        if (!userId) {
            return reply.code(401).send({ success: false, message: "Unauthorized" });
        }

        await Notification.deleteMany({ userId });

        return reply.code(200).send({
            success: true,
            message: "All notifications deleted"
        });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

// Save notification to database (used by socket.io)
export const saveNotificationToDb = async (userId, title, message, data = {}) => {
    try {
        const notification = new Notification({
            userId,
            title,
            message,
            type: data.type || "info",
            orderId: data.orderId,
            orderName: data.orderName,
            action: data.action,
            details: data.details,
            attachmentCount: data.attachmentCount || 0
        });

        await notification.save();
        return notification;
    } catch (error) {
        console.error("Error saving notification to DB:", error);
        return null;
    }
};

// Save to multiple users
export const saveNotificationToMultipleUsers = async (userIds, title, message, data = {}) => {
    try {
        const notifications = userIds.map(userId => ({
            userId,
            title,
            message,
            type: data.type || "info",
            orderId: data.orderId,
            orderName: data.orderName,
            action: data.action,
            details: data.details,
            attachmentCount: data.attachmentCount || 0
        }));

        await Notification.insertMany(notifications);
        return notifications;
    } catch (error) {
        console.error("Error saving notifications to DB:", error);
        return [];
    }
};

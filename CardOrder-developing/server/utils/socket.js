import { Server } from "socket.io";
import User from "../models/user.js";
import Notification from "../models/notification.js";

let io = null;
const userSockets = {}; // Map to store user -> socket IDs
const userRoles = {}; // Map to store user -> role

export const initializeSocket = (fastify) => {
    if (io) return io;

    const clientOrigin = process.env.CLIENT_URL || "http://localhost:3000";

    io = new Server(fastify.server, {
        cors: {
            origin: clientOrigin,
            credentials: true,
            methods: ["GET", "POST"],
        },
        transports: ["websocket", "polling"],
    });

    io.on("connection", (socket) => {
        console.log(`User connected: ${socket.id}`);

        
        // User joins with their userId and role
        socket.on("user:join", (data) => {
            const { userId, role } = data;
            userSockets[userId] = socket.id;
            userRoles[userId] = role;

            // Join role-based room for broadcasting notifications
            socket.join(`role:${role}`);
            socket.join(`user:${userId}`);

            console.log(`User ${userId} (${role}) joined room role:${role}`);
        });

        // Handle disconnection
        socket.on("disconnect", () => {
            // Find and remove user from tracking
            for (const [userId, socketId] of Object.entries(userSockets)) {
                if (socketId === socket.id) {
                    delete userSockets[userId];
                    delete userRoles[userId];
                    console.log(`User ${userId} disconnected`);
                    break;
                }
            }
        });

        // Handle ping for health check
        socket.on("ping", () => {
            socket.emit("pong");
        });
    });

    return io;
};

export const getIO = () => {
    if (!io) {
        throw new Error("Socket.io not initialized");
    }
    return io;
};

export const getUserSocket = (userId) => {
    return userSockets[userId];
};

export const emitNotification = async (recipientRole, title, message, data = {}) => {
    if (!io) return;

    // Emit real-time notification
    io.to(`role:${recipientRole}`).emit("notification", {
        title,
        message,
        timestamp: new Date(),
        type: "notification",
        ...data,
    });

    // Save to database for all users with this role
    try {
        const users = await User.find({ role: recipientRole }).select("_id");
        const notifications = users.map(user => ({
            userId: user._id,
            title,
            message,
            type: data.type || "info",
            orderId: data.orderId,
            orderName: data.orderName,
            action: data.action,
            details: data.details,
            attachmentCount: data.attachmentCount || 0
        }));

        if (notifications.length > 0) {
            await Notification.insertMany(notifications);
        }
    } catch (error) {
        console.error("Error saving notification to DB:", error);
    }
};

export const emitNotificationToUser = async (userId, title, message, data = {}) => {
    if (!io) return;
    io.to(`user:${userId}`).emit("notification", {
        title,
        message,
        timestamp: new Date(),
        type: "notification",
        ...data,
    });

    // Save to database
    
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
    } catch (error) {
        console.error("Error saving notification to DB:", error);
    }
};

export const emitNotificationToMultipleUsers = async (userIds, title, message, data = {}) => {
    if (!io) return;
    userIds.forEach((userId) => {
        io.to(`user:${userId}`).emit("notification", {
            title,
            message,
            timestamp: new Date(),
            type: "notification",
            ...data,
        });
    });

    // Save to database for all users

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

        if (notifications.length > 0) {
            await Notification.insertMany(notifications);
        }
    } catch (error) {
        console.error("Error saving notifications to DB:", error);
    }
};

export const broadcastNotification = (title, message, data = {}) => {
    if (!io) return;
    io.emit("notification", {
        title,
        message,
        timestamp: new Date(),
        type: "notification",
        ...data,
    });
};

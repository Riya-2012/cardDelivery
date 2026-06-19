import {
    getUserNotifications,
    getUnreadNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    deleteAllNotifications
} from "../controllers/notificationController.js";
import { isAuth } from "../middlewares/isAuth.js";

export default async function notificationRoute(fastify) {
    // Get all notifications for user
    fastify.get("/notifications",
        { preHandler: isAuth },
        getUserNotifications
    );

    // Get unread notifications only
    fastify.get("/notifications/unread",
        { preHandler: isAuth },
        getUnreadNotifications
    );

    // Mark notification as read
    fastify.patch("/notifications/:notificationId/read",
        { preHandler: isAuth },
        markNotificationAsRead
    );

    // Mark all notifications as read
    fastify.patch("/notifications/read/all",
        { preHandler: isAuth },
        markAllNotificationsAsRead
    );

    // Delete notification
    fastify.delete("/notifications/:notificationId",
        { preHandler: isAuth },
        deleteNotification
    );

    // Delete all notifications
    fastify.delete("/notifications",
        { preHandler: isAuth },
        deleteAllNotifications
    );
}

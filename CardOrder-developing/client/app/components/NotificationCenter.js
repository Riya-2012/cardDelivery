"use client";
import { useSocket } from "@/context/SocketContext";
import { useNotifications } from "@/hooks/useNotifications";
import { X, Bell, CheckCircle, AlertCircle, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { requestNotificationPermission, sendSystemNotification } from "@/lib/notificationUtils";

export function NotificationCenter() {
    const { notifications, removeNotification } = useSocket();
    const { fetchNotifications } = useNotifications();
    const [displayedNotifications, setDisplayedNotifications] = useState([]);
// In the useEffect in NotificationCenter
useEffect(() => {
    if (notifications.length > 0) {
        console.log("Latest notif:", JSON.stringify(notifications[0], null, 2));
    }
}, [notifications]);
    // 🔔 Request Notification Permission on Mount
    useEffect(() => {
        const initializeNotifications = async () => {
            try {
                await requestNotificationPermission();
            } catch (error) {
                // Silently fail if permission request fails
                console.error("Notification permission request failed:", error);
            }
        };

        initializeNotifications();
    }, []);

    // useEffect(() => {
       
    //     if (notifications.length > 0) {
    //         fetchNotifications();

          
    //         const latestNotif = notifications[0];
    //         sendSystemNotification(latestNotif.title, {
    //             body: latestNotif.message || "New notification received",
    //             tag: `card-project-${latestNotif.orderId || latestNotif.id}`,
    //             data: {
    //                 orderId: latestNotif.orderId,
    //                 action: latestNotif.action
    //             }
    //         });
    //     }
    // }, [notifications, fetchNotifications]);


    // Effect 1: only send system notification when new notification arrives
useEffect(() => {
    if (notifications.length > 0) {
        const latestNotif = notifications[0];
        sendSystemNotification(latestNotif.title, {
            body: latestNotif.message || "New notification received",
            tag: `card-project-${latestNotif.orderId || latestNotif.id}`,
            data: {
                orderId: latestNotif.orderId,
                action: latestNotif.action
            }
        });
    }
}, [notifications]); // ← only notifications, not fetchNotifications

// Effect 2: refetch DB notifications separately
useEffect(() => {
    if (notifications.length > 0) {
        fetchNotifications();
    }
}, [notifications.length]); // ← length only, avoids deep comparison loop
    useEffect(() => {
        setDisplayedNotifications(notifications.slice(0, 5)); // Show max 5 notifications
    }, [notifications]);

    return (
        <div className="fixed top-4 right-4 z-50 max-w-md space-y-2 pointer-events-none">
            {displayedNotifications.map((notification) => (
                <NotificationItem
                    key={notification.id}
                    notification={notification}
                    onRemove={() => removeNotification(notification.id)}
                />
            ))}
        </div>
    );
}

function NotificationItem({ notification, onRemove }) {
    const [isVisible, setIsVisible] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setIsVisible(false);
            setTimeout(() => onRemove(), 300); // Wait for animation
        }, 5000);

        return () => clearTimeout(timer);
    }, [onRemove]);

    const getIcon = () => {
        switch (notification.type) {
            case "success":
                return <CheckCircle className="w-5 h-5 text-green-500" />;
            case "error":
                return <AlertCircle className="w-5 h-5 text-red-500" />;
            case "warning":
                return <AlertCircle className="w-5 h-5 text-yellow-500" />;
            default:
                return <Bell className="w-5 h-5 text-blue-500" />;
        }
    };

    const getBackgroundColor = () => {
        switch (notification.type) {
            case "success":
                return "bg-green-50 border-green-200";
            case "error":
                return "bg-red-50 border-red-200";
            case "warning":
                return "bg-yellow-50 border-yellow-200";
            default:
                return "bg-blue-50 border-blue-200";
        }
    };

    return (
        <div
            className={`pointer-events-auto transform transition-all duration-300 ${isVisible
                    ? "translate-x-0 opacity-100"
                    : "translate-x-full opacity-0"
                }`}
        >
            <div
                className={`${getBackgroundColor()} border rounded-lg shadow-lg p-4 flex items-start gap-3`}
            >
                <div className="flex-shrink-0 mt-0.5">{getIcon()}</div>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm">
                        {notification.title}
                    </p>
                    <p className="text-gray-700 text-sm mt-1">
                        {notification.message}
                    </p>
                    {notification.details && (
                        <p className="text-gray-600 text-xs mt-2">
                            {notification.details}
                        </p>
                    )}
                </div>
                <button
                    onClick={() => {
                        setIsVisible(false);
                        setTimeout(() => onRemove(), 300);
                    }}
                    className="flex-shrink-0 text-gray-400 hover:text-gray-600"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

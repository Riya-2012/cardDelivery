"use client";
import { useNotifications } from "@/hooks/useNotifications";
import { useState } from "react";
import { X, Bell, Check, Trash2, CheckCheck } from "lucide-react";

export function NotificationPanel({ isOpen, onClose }) {
    const {
        notifications,
        unreadCount,
        loading,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        deleteAllNotifications
    } = useNotifications();

    const [filter, setFilter] = useState("all"); // all, unread, read

    const filteredNotifications = notifications.filter((notif) => {
        if (filter === "unread") return !notif.read;
        if (filter === "read") return notif.read;
        return true;
    });

    const getNotificationIcon = (type) => {
        switch (type) {
            case "success":
                return "✅";
            case "error":
                return "❌";
            case "warning":
                return "⚠️";
            default:
                return "ℹ️";
        }
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return "just now";
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return date.toLocaleDateString();
    };

    return (
        <>
            {/* Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm"
                    onClick={onClose}
                />
            )}

            {/* Slide Panel */}
            <div
                className={`fixed right-0 top-0 h-full w-115 bg-white shadow-2xl z-50 transform transition-transform duration-300 ${isOpen ? "translate-x-0" : "translate-x-full"
                    }`}
            >
                {/* Header */}
                <div className="border-b p-4 flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-bold">Notifications</h2>
                        {unreadCount > 0 && (
                            <p className="text-sm text-gray-600">
                                {unreadCount} unread
                            </p>
                        )}
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-gray-100 rounded-lg"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Filter Tabs */}
                <div className="border-b p-3 flex gap-2">
                    <button
                        onClick={() => setFilter("all")}
                        className={`px-3 py-1 text-sm rounded-full ${filter === "all"
                            ? "bg-blue-500 text-white"
                            : "bg-gray-100 text-gray-700"
                            }`}
                    >
                        All
                    </button>
                    <button
                        onClick={() => setFilter("unread")}
                        className={`px-3 py-1 text-sm rounded-full ${filter === "unread"
                            ? "bg-blue-500 text-white"
                            : "bg-gray-100 text-gray-700"
                            }`}
                    >
                        Unread ({unreadCount})
                    </button>
                    <button
                        onClick={() => setFilter("read")}
                        className={`px-3 py-1 text-sm rounded-full ${filter === "read"
                            ? "bg-blue-500 text-white"
                            : "bg-gray-100 text-gray-700"
                            }`}
                    >
                        Read
                    </button>
                </div>

                {/* Actions */}
                {notifications.length > 0 && (
                    <div className="border-b p-3 flex gap-2 text-sm">
                        {unreadCount > 0 && (
                            <button
                                onClick={markAllAsRead}
                                className="flex items-center gap-1 px-3 py-1 bg-green-50 text-green-700 rounded hover:bg-green-100"
                            >
                                <CheckCheck className="w-4 h-4" />
                                Mark all as read
                            </button>
                        )}
                        {notifications.length > 0 && (
                            <button
                                onClick={deleteAllNotifications}
                                className="flex items-center gap-1 px-3 py-1 bg-red-50 text-red-700 rounded hover:bg-red-100"
                            >
                                <Trash2 className="w-4 h-4" />
                                Clear all
                            </button>
                        )}
                    </div>
                )}

                {/* Notifications List */}
                <div className="overflow-y-auto h-[calc(100vh-180px)]">
                    {loading && (
                        <div className="p-4 text-center text-gray-500">
                            Loading...
                        </div>
                    )}

                    {!loading && filteredNotifications.length === 0 && (
                        <div className="p-4 text-center text-gray-500">
                            {filter === "unread"
                                ? "No unread notifications 🎉"
                                : "No notifications"}
                        </div>
                    )}

                    {!loading &&
                        filteredNotifications.map((notification) => (
                            <div
                                key={notification._id}
                                className={`border-b p-4 hover:bg-gray-50 transition ${!notification.read ? "bg-blue-50" : ""
                                    }`}
                            >
                                {/* Notification Header */}
                                <div className="flex items-start gap-3">
                                    <span className="text-xl mt-1">
                                        {getNotificationIcon(notification.type)}
                                    </span>

                                    <div className="flex-1 min-w-0">
                                        {/* Title */}
                                        <h3 className="font-semibold text-gray-900 text-sm">
                                            {notification.title}
                                        </h3>

                                        {/* Message */}
                                        <p className="text-gray-700 text-sm mt-1 whitespace-pre-wrap break-words">
                                            {notification.message}
                                        </p>

                                        {/* Order Info */}
                                        {notification.orderName && (
                                            <p className="text-gray-600 text-xs mt-2">
                                                Order: {notification.orderName}
                                            </p>
                                        )}

                                        {/* Details */}
                                        {notification.details && (
                                            <p className="text-gray-600 text-xs mt-1">
                                                {notification.details}
                                            </p>
                                        )}

                                        {/* Attachment Count */}
                                        {notification.attachmentCount > 0 && (
                                            <p className="text-gray-600 text-xs mt-1">
                                                📎 {notification.attachmentCount} attachment(s)
                                            </p>
                                        )}

                                        {/* Date */}
                                        <p className="text-gray-500 text-xs mt-2">
                                            {formatDate(notification.createdAt)}
                                        </p>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex items-center gap-2">
                                        {!notification.read && (
                                            <button
                                                onClick={() =>
                                                    markAsRead(notification._id)
                                                }
                                                className="p-1.5 hover:bg-blue-100 rounded text-blue-600"
                                                title="Mark as read"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() =>
                                                deleteNotification(notification._id)
                                            }
                                            className="p-1.5 hover:bg-red-100 rounded text-red-600"
                                            title="Delete"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                </div>
            </div>
        </>
    );
}

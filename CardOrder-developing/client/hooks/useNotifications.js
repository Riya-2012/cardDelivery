"use client";
import { useState, useEffect, useCallback } from "react";
import axiosInstance from "@/lib/axiosConfig";

export function useNotifications() {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Fetch all notifications
    const fetchNotifications = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await axiosInstance.get("/api/notifications");
            if (response.data.success) {
                setNotifications(response.data.data);
                setUnreadCount(response.data.unreadCount || 0);
            }
        } catch (err) {
            console.error("Error fetching notifications:", err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch only unread notifications
    const fetchUnreadNotifications = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await axiosInstance.get("/api/notifications/unread");
            if (response.data.success) {
                setNotifications(response.data.data);
                setUnreadCount(response.data.count || 0);
            }
        } catch (err) {
            console.error("Error fetching unread notifications:", err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    // Mark notification as read
    const markAsRead = useCallback(async (notificationId) => {
        try {
            await axiosInstance.patch(`/api/notifications/${notificationId}/read`);

            // Update local state
            setNotifications((prev) =>
                prev.map((n) =>
                    n._id === notificationId ? { ...n, read: true } : n
                )
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
        } catch (err) {
            console.error("Error marking notification as read:", err);
        }
    }, []);

    // Mark all as read
    const markAllAsRead = useCallback(async () => {
        try {
            await axiosInstance.patch("/api/notifications/read/all");

            // Update local state
            setNotifications((prev) =>
                prev.map((n) => ({ ...n, read: true }))
            );
            setUnreadCount(0);
        } catch (err) {
            console.error("Error marking all as read:", err);
        }
    }, []);

    // Delete notification
    const deleteNotification = useCallback(async (notificationId) => {
        try {
            await axiosInstance.delete(`/api/notifications/${notificationId}`);

            // Update local state
            setNotifications((prev) =>
                prev.filter((n) => n._id !== notificationId)
            );
        } catch (err) {
            console.error("Error deleting notification:", err);
        }
    }, []);

    // Delete all notifications
    const deleteAllNotifications = useCallback(async () => {
        try {
            await axiosInstance.delete("/api/notifications");
            setNotifications([]);
            setUnreadCount(0);
        } catch (err) {
            console.error("Error deleting all notifications:", err);
        }
    }, []);

    // Fetch on mount
    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    return {
        notifications,
        unreadCount,
        loading,
        error,
        fetchNotifications,
        fetchUnreadNotifications,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        deleteAllNotifications
    };
}

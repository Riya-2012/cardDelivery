import { useState, useEffect, useCallback } from "react";
import {
    isNotificationSupported,
    areNotificationsEnabled,
    requestNotificationPermission,
    getNotificationPermissionStatus,
    sendSystemNotification
} from "@/lib/notificationUtils";

export function useSystemNotifications() {
    
    const [isSupported, setIsSupported] = useState(false);
    const [isEnabled, setIsEnabled] = useState(false);
    const [permissionStatus, setPermissionStatus] = useState("default");
    const [loading, setLoading] = useState(true);

    // Check browser support on mount
    useEffect(() => {
        const supported = isNotificationSupported();
        setIsSupported(supported);

        if (supported) {
            setIsEnabled(areNotificationsEnabled());
            setPermissionStatus(getNotificationPermissionStatus());
        }

        setLoading(false);
    }, []);

    // Request permission
    const requestPermission = useCallback(async () => {
        if (!isSupported) {
            return false;
        }

        setLoading(true);
        try {
            const result = await requestNotificationPermission();
            const granted = result === "granted";
            setIsEnabled(granted);
            setPermissionStatus(result);
            return granted;
        } catch (error) {
            return false;
        } finally {
            setLoading(false);
        }
    }, [isSupported]);

    // Send notification with utility function
    const sendNotification = useCallback((title, options = {}) => {
        if (!isEnabled) {
            return null;
        }

        return sendSystemNotification(title, options);
    }, [isEnabled]);

    return {
        isSupported,
        isEnabled,
        permissionStatus,
        loading,
        requestPermission,
        sendNotification
    };
}

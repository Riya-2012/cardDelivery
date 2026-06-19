/**
 * System Notification Utilities
 * Handles browser system/OS level notifications using Notification API
 */

/**
 * Check if browser supports notifications
 * @returns {boolean}
 */
export function isNotificationSupported() {
    return "Notification" in window;
}

/**
 * Check if notifications are enabled (permission granted)
 * @returns {boolean}
 */
export function areNotificationsEnabled() {
    return isNotificationSupported() && Notification.permission === "granted";
}

/**
 * Request notification permission from user
 * @returns {Promise<string>} "granted" | "denied" | "default"
 */
export async function requestNotificationPermission() {
    if (!isNotificationSupported()) {
        console.warn("Notifications not supported in this browser");
        return "denied";
    }

    if (Notification.permission === "granted") {
        return "granted"; // Already granted
    }

    if (Notification.permission === "denied") {
        return "denied"; // User already denied, can't ask again
    }

    // permission === "default" - ask user
    try {
        const permission = await Notification.requestPermission();
        return permission;
    } catch (error) {
        console.error("Error requesting notification permission:", error);
        return "denied";
    }
}

/**
 * Send system notification
 * @param {string} title - Notification title
 * @param {object} options - Notification options
 * @param {string} options.body - Notification message
 * @param {string} options.icon - Icon path
 * @param {string} options.badge - Badge image path
 * @param {string} options.tag - Notification tag (same tag = replace)
 * @param {boolean} options.requireInteraction - Keep notification until user interacts
 * @param {array} options.actions - Action buttons
 * @returns {object} Notification object
 */
export function sendSystemNotification(title, options = {}) {
    console.log("📣 sendSystemNotification called with:", title, options);
    console.log("📣 areNotificationsEnabled():", areNotificationsEnabled());
    console.log("📣 Notification.permission:", Notification.permission);
    if (!areNotificationsEnabled()) {
        console.warn("[notificationUtils] Notifications not enabled. Permission denied or not supported.");
        return null;
    }

    try {
        const notification = new Notification(title, {
            icon: "/images/logo.png",
            badge: "/images/badge.png",
            requireInteraction: true,
            ...options
        });

        // Handle notification interactions
        notification.addEventListener("click", () => {
            try { window.focus(); } catch (e) { }
            try { notification.close(); } catch (e) { }
        });

        return notification;
    } catch (error) {
        console.error("Error sending system notification:", error);
        return null;
    }
}

/**
 * Get notification permission status
 * @returns {string} "granted" | "denied" | "default" | "not-supported"
 */
export function getNotificationPermissionStatus() {
    if (!isNotificationSupported()) {
        return "not-supported";
    }
    return Notification.permission;
}

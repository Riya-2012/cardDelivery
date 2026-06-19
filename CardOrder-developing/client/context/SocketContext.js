"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext();

export function SocketProvider({ children, user, serverUrl }) {
    const socketRef = useRef(null);
    const [isConnected, setIsConnected] = useState(false);
    const [notifications, setNotifications] = useState([]);

    useEffect(() => {
        // Initialize socket connection only if user is available
        if (!user || !user.id) return;

        // Create socket connection
        if (!socketRef.current) {
            socketRef.current = io(serverUrl, {
                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 5000,
                reconnectionAttempts: 5,
            });

            // Connection event
            socketRef.current.on("connect", () => {
                console.log("Socket connected:", socketRef.current.id);
                setIsConnected(true);

                // Emit user info to server
                socketRef.current.emit("user:join", {
                    userId: user.id,
                    role: user.role,
                });
            });

            // Receive notifications
            socketRef.current.on("notification", (notification) => {
                console.log("Notification received:", notification);
                setNotifications((prev) => [
                    {
                        ...notification,
                        id: notification.id || Date.now(),
                    },
                    ...prev,
                ]);
            });

            // Disconnect event
            socketRef.current.on("disconnect", () => {
                console.log("Socket disconnected");
                setIsConnected(false);
            });

            // Error event
            socketRef.current.on("error", (error) => {
                console.error("Socket error:", error);
            });
        }

        return () => {
            // Don't disconnect on unmount to preserve connection
            // This is important for single-page applications
        };
    }, [user, serverUrl]);

    const addNotification = (notification) => {
        setNotifications((prev) => [
            {
                ...notification,
                id: Date.now(),
            },
            ...prev,
        ]);
    };

    const removeNotification = (id) => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
    };

    const clearNotifications = () => {
        setNotifications([]);
    };

    const value = {
        socket: socketRef.current,
        isConnected,
        notifications,
        addNotification,
        removeNotification,
        clearNotifications,
    };

    return (
        <SocketContext.Provider value={value}>
            {children}
        </SocketContext.Provider>
    );
}

export function useSocket() {
    const context = useContext(SocketContext);
    if (!context) {
        throw new Error("useSocket must be used within SocketProvider");
    }
    return context;
}

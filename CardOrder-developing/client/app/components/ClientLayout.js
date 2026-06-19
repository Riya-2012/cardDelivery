"use client";
import { useEffect, useState } from "react";
import { SocketProvider } from "@/context/SocketContext";
import axiosInstance from "@/lib/axiosConfig";

export default function ClientLayout({ children }) {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const res = await axiosInstance.get("/api/auth/me");
                const userData = res.data.data;
                // Map _id to id for socket compatibility
                if (userData && userData._id) {
                    userData.id = userData._id;
                }
                setUser(userData);
            } catch (err) {
                console.log("Not authenticated or error fetching user");
                setUser(null);
            } finally {
                setIsLoading(false);
            }
        };

        fetchUser();
    }, []);

    // Extract server URL from API URL (remove /api path)
    const getServerUrl = () => {
        const baseUrl = axiosInstance.defaults.baseURL;
        // Remove /api or /api/ suffix if present
        return baseUrl?.replace(/\/api\/?$/, '') || 'http://localhost:5000';
    };

    return (
        <SocketProvider user={user} serverUrl={getServerUrl()} >
            {children}
        </SocketProvider>
    );
}

"use client";

import { useEffect, useState } from "react";
import axiosInstance from "@/lib/axiosConfig";
import { useRouter, usePathname } from "next/navigation";
import toast from "react-hot-toast";
import { NotificationPanel } from "@/app/components/NotificationPanel";
import { useNotifications } from "@/hooks/useNotifications";
import { useSystemNotifications } from "@/hooks/useSystemNotifications";
import {
    CreditCard, Clock, FileImage, CheckCircle, FileText, ClipboardList,
    Building2, Settings, Package, UserCheck, Menu, ChevronRight, Bell
} from 'lucide-react';

export default function DashboardLayout({ children }) {
    const [user, setUser] = useState(null);
    const router = useRouter();
    const pathname = usePathname(); // ✅ FIXED (reactive)

    const [collapsed, setCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showNotificationPanel, setShowNotificationPanel] = useState(false);

    const { unreadCount } = useNotifications();
    const { isEnabled: systemNotificationsEnabled } = useSystemNotifications();

    const isSidebarCollapsed = collapsed || isMobile;

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        if (typeof window !== "undefined") {
            handleResize();
            window.addEventListener("resize", handleResize);
        }

        return () => {
            if (typeof window !== "undefined") {
                window.removeEventListener("resize", handleResize);
            }
        };
    }, []);

    useEffect(() => {
        const getMe = async () => {
            try {
                const res = await axiosInstance.get("/api/auth/me");
                setUser(res.data.data);
            } catch (err) {
                router.push("/");
            }
        };
        getMe();
    }, []);

    useEffect(() => {
        const closeOnOutsideClick = (e) => {
            if (!e.target.closest(".profile-menu")) {
                setShowProfileMenu(false);
            }
        };
        document.addEventListener("click", closeOnOutsideClick);
        return () => document.removeEventListener("click", closeOnOutsideClick);
    }, []);


    const handleLogout = async () => {
        try {
            await axiosInstance.post("/api/auth/logout");
            toast.success("Logged out");
            router.push("/");
        } catch (err) {
            toast.error("Logout failed");
        }
    };

    const initials = (name) => {
        if (!name) return "U";
        return name
            .split(" ")
            .map((s) => s[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
    };

    /* ---------------- ROLE LOGIC ---------------- */
    const role = user?.role?.toLowerCase() || "";
    const isAdmin = role === "admin";

    // Admin should only see the Users section in the sidebar (no sales/graphic)
    const showCardOrder = ["sale", "customer"].includes(role);
    const showAccountant = role === "account";
    const showGraphic = role === "graphic";

    const goTo = (path) => router.push(path);

    const isActive = (path) => pathname === path;
    const isStartsWith = (path) => pathname.startsWith(path);

    return (
        <div className="min-h-screen bg-[var(--main-gradient)] flex">
            {/* ================= SIDEBAR ================= */}
            <aside
                className={`${isSidebarCollapsed     ? "w-16 md:w-20 p-2 md:p-4"
 : "w-62 p-6"
                    } bg-white shadow flex flex-col justify-between transition-all duration-300 min-h-screen`}
            >

                <div>
                    {/* -------- User Info -------- */}
                    <div className="relative mb-6 profile-menu">
                        {/* PROFILE CLICK AREA */}
                        <div
                            onClick={() => setShowProfileMenu(!showProfileMenu)}
                            className="flex items-center gap-3 cursor-pointer rounded-lg hover:bg-gray-100"
                        >
                            <div className="w-12 h-12 rounded-full button-gradient flex items-center justify-center text-lg font-semibold text-indigo-800">
                                {user ? initials(user.name || user.username || user.email) : "U"}
                            </div>

                            {!isSidebarCollapsed && (
                                <div className="leading-tight">
                                    <div className="text-sm font-semibold">
                                        {user?.name || user?.username || "User"}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        {user?.role || "role"}
                                    </div>
                                </div>
                            )}
                        </div>

                        {!isSidebarCollapsed && showProfileMenu && (
                            <div className="absolute left-0 top-full mt-2 w-56 bg-white shadow-xl rounded-xl border z-50">
                                <button
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        router.push("/dashboard/change-password");
                                    }}
                                    className="w-full text-left px-4 py-3 text-sm hover:bg-gray-100"
                                >
                                    🔑 Change Password
                                </button>

                                <button
                                    onClick={handleLogout}
                                    className="w-full text-left px-4 py-3 text-sm text-red-600 hover:bg-red-50 rounded-b-xl"
                                >
                                    🚪 Logout
                                </button>
                            </div>
                        )}
                    </div>


                    {/* -------- Navigation -------- */}
                    <nav className="space-y-2">
                        {showCardOrder && (
                            <div className="pt-4">
                                {!isSidebarCollapsed && (
                                    <div className="text-xs font-semibold text-gray-500 mb-2 uppercase">
                                        Sales exicutive
                                    </div>
                                )}
                                <button
                                    onClick={() => goTo("/dashboard/sales/orders")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                  ${isActive("/dashboard/sales/orders")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <CreditCard size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Card Order"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/sales/approvals")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                  ${isActive("/dashboard/sales/approvals")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Clock size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Approval Pending"}
                                </button>
                            </div>
                        )}

                        {/* -------- Graphic Designer Section -------- */}
                        {showGraphic && (
                            <div className="pt-4">
                                {!isSidebarCollapsed && (
                                    <div className="text-xs font-semibold text-gray-500 mb-2 uppercase">
                                        Graphic Designer
                                    </div>
                                )}

                                <button
                                    onClick={() => goTo("/dashboard/graphic/pendingcdr")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                      ${isActive("/dashboard/graphic/pendingcdr")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <FileImage size={16} className="inline mr-2" /> {!isSidebarCollapsed && "CDR Pending List"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/graphic/submittedcdr")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                      ${isActive("/dashboard/graphic/submittedcdr")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <CheckCircle size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Submitted CDR"}
                                </button>
                            </div>
                        )}
                        {/* -------- Accountant Section -------- */}
                        {showAccountant && (
                            <div className="pt-4">
                                {!isSidebarCollapsed && (
                                    <div className="text-xs font-semibold text-gray-500 mb-2 uppercase">
                                        Accountant
                                    </div>
                                )}

                                <button
                                    onClick={() => goTo("/dashboard/accountant/pendingPos")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                      ${isActive("/dashboard/accountant/pendingPos")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <FileText size={16} className="inline mr-2" /> {!isSidebarCollapsed && "PO Pending List"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/accountant/submittedPos")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                      ${isActive("/dashboard/accountant/submittedPos")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <CheckCircle size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Submitted PO"}
                                </button>
                            </div>
                        )}

                        {isAdmin && (
                            <div className="pt-4">
                                {!isSidebarCollapsed && (
                                    <div className="text-xs font-semibold text-gray-500 mb-2 uppercase">
                                        Admin
                                    </div>
                                )}

                                <button
                                    onClick={() => goTo("/dashboard/admin/orderList")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/orderList")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <ClipboardList size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Orders List"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/admin/vendorList")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/vendorList")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Building2 size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Vendors"}
                                </button>
                                <button
                                    onClick={() => goTo("/dashboard/admin/adminOrders")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/adminOrders")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Settings size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Admin Orders"}
                                </button>
                                <button
                                    onClick={() => goTo("/dashboard/admin/pendingApprovals")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/pendingApprovals")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Clock size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Approval Pending"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/admin/approvedOrders")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/approvedOrders")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Package size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Approved Orders"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/admin/cardDelivered")}
                                    className={`w-full text-left px-3 py-2 rounded mt-2 transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/cardDelivered")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <Package size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Card Delivered"}
                                </button>

                                <button
                                    onClick={() => goTo("/dashboard/admin/users")}
                                    className={`w-full text-left px-3 py-2 rounded transition flex items-center justify-start
                                      ${isStartsWith("/dashboard/admin/users")
                                            ? "button-gradient text-white"
                                            : "text-gray-700 hover:bg-gray-100"
                                        }`}
                                >
                                    <UserCheck size={16} className="inline mr-2" /> {!isSidebarCollapsed && "Users"}
                                </button>
                            </div>
                        )}
                    </nav>
                </div>

                {/* -------- Logout -------- */}
                {/* <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 text-gray-700 font-semibold hover:text-red-600 transition"
                >
                    Logout
                </button> */}
            </aside>

            {/* ================= MAIN CONTENT ================= */}
           <main className="flex-1 py-2 px-3 md:px-8 relative transition-all duration-300 overflow-hidden min-w-0">
                <div className="flex items-center justify-between mb-4">
                    <button
                        onClick={() => setCollapsed(!collapsed)}
                        className="text-white rounded transition"
                    >
                        {collapsed ? <ChevronRight size={22} /> : <Menu size={22} />}
                    </button>

                    {/* Notification Bell */}
                    <div className="flex items-center gap-2">
                        {/* System Notification Status Indicator */}
                        <div className="relative group">
                            <div className={`w-2 h-2 rounded-full ${systemNotificationsEnabled ? 'bg-green-500' : 'bg-gray-400'}`} />
                            <div className="absolute right-0 top-6 bg-gray-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                {systemNotificationsEnabled ? '🔔 System Notifications ON' : '🔕 System Notifications OFF'}
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setShowNotificationPanel(!showNotificationPanel)}
                                className="relative p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                                title="Notifications"
                            >
                                <Bell size={22} />
                                {unreadCount > 0 && (
                                    <span className="absolute top-0 right-0 flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                                        {unreadCount > 9 ? "9+" : unreadCount}
                                    </span>
                                )}
                            </button>


                        </div>
                    </div>
                </div>

              <div className="w-full overflow-x-auto">
        {children}
    </div>

            </main>

            {/* Notification Panel */}
            <NotificationPanel
                isOpen={showNotificationPanel}
                onClose={() => setShowNotificationPanel(false)}
            />

        </div>
    );
}

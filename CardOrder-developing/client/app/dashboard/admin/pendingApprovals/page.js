"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "../../../../lib/axiosConfig";
import Search from '../../components/search';
import Pagination from '../../components/pagination';
import { Download, Upload, PackageCheck, Eye } from "lucide-react";
import toast from 'react-hot-toast';
import { getImageUrl } from '@/lib/imageUrl';
import JSZip from 'jszip';


export default function ApprovalPendingPage() {
    const router = useRouter();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // pagination & search
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    const [searchTerm, setSearchTerm] = useState("");

    // Not Approve modal state & handlers
    const [showModal, setShowModal] = useState(false);
    const [modalSaleId, setModalSaleId] = useState(null);
    const [modalMessage, setModalMessage] = useState("");
    const [modalFiles, setModalFiles] = useState([]);
    const [modalReupload, setModalReupload] = useState("no");
    const [modalLoading, setModalLoading] = useState(false);
    const [modalError, setModalError] = useState("");

    const openNotApprove = (id) => {
        setModalSaleId(id);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setModalSaleId(null);
        setModalMessage("");
        setModalFiles([]);
        setModalReupload("no");
        setModalError("");
        setModalLoading(false);
    };

    const handleFileChange = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) setModalFiles((prev) => [...prev, ...files]);
    };

    const removeModalFile = (index) => {
        setModalFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmitModal = async () => {
        try {
            setModalLoading(true);

            // If files are provided, upload them in a single request to /api/upload
            let uploadedFiles = [];
            if (modalFiles && modalFiles.length > 0) {
                const upForm = new FormData();
                modalFiles.forEach((f) => upForm.append('file', f));
                const upRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/upload`, {
                    method: 'POST',
                    body: upForm,
                    credentials: 'include'
                });
                const upPayload = await upRes.json();
                if (!upRes.ok) throw new Error(upPayload?.message || 'Failed to upload files');
                uploadedFiles = (upPayload.files || []).map(f => f.filename);
            }

            // Close modal immediately and send email in background
            toast.success('Order updated and email is being sent...');
            setShowModal(false);
            window.dispatchEvent(new CustomEvent("sales-updated", { detail: { id: modalSaleId } }));

            // Send email reply asynchronously in the background (don't wait for it)
            const emailPayload = {
                message: modalMessage,
                attachments: uploadedFiles,
                reuploadCdr: modalReupload === 'yes' || modalReupload === true,
                action: 'reject'
            };
            axios.post(`/api/email/reply/${modalSaleId}`, emailPayload)
                .then((res) => {
                    if (res.data?.success) {
                        console.log('Email sent successfully');
                    }
                })
                .catch((err) => {
                    console.error('Email sending failed:', err);
                });
        } catch (err) {
            const msg = err?.message || (err?.response?.data?.message) || "Failed to submit";
            setModalError(msg);
            toast.error(msg);
        } finally {
            setModalLoading(false);
        }
    };

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        axios
            .get("/api/sales")
            .then((res) => {
                if (!mounted) return;
                // show only orders created by admin users
                setItems((res.data?.data || []).filter(s => s.creatorRole === 'admin'));
            })
            .catch((err) => setError(err?.message || "Failed to load"))
            .finally(() => setLoading(false));

        return () => (mounted = false);
    }, []);

    const [graphicsMap, setGraphicsMap] = useState({});

    useEffect(() => {
        let mounted = true;
        axios.get('/api/graphic')
            .then((res) => {
                if (!mounted) return;
                const list = res.data?.data || [];
                const map = {};
                for (const g of list) {
                    const saleId = g.sales?._id || g.sales;
                    if (saleId) map[saleId] = g;
                }
                setGraphicsMap(map);
            })
            .catch(() => { });

        const handler = () => {
            axios.get('/api/graphic')
                .then((res) => {
                    const list = res.data?.data || [];
                    const map = {};
                    for (const g of list) {
                        const saleId = g.sales?._id || g.sales;
                        if (saleId) map[saleId] = g;
                    }
                    setGraphicsMap(map);
                })
                .catch(() => { });
        };

        window.addEventListener('sales-updated', handler);
        return () => { mounted = false; window.removeEventListener('sales-updated', handler); };
    }, []);

    // listen for sales updates and update list (keep admin-created filter)
    useEffect(() => {
        const handler = async (e) => {
            try {
                const id = e?.detail?.id;
                if (!id) {
                    const res = await axios.get('/api/sales');
                    setItems((res.data?.data || []).filter(s => s.creatorRole === 'admin'));
                    return;
                }
                const res = await axios.get(`/api/sales/${id}`);
                if (res.data?.success) {
                    const updated = res.data.data;
                    // keep admin-created orders with mailsent, notApproved, or reuploadedcdr in the pending list
                    if (updated.creatorRole === 'admin' && (updated.orderStatus === 'mailsent' || updated.orderStatus === 'approvalpending' || updated.orderStatus === 'notApproved' || updated.orderStatus === 'reuploadedcdr')) {
                        setItems((prev) => (prev.some(x => x._id === updated._id) ? prev.map(x => x._id === updated._id ? updated : x) : [...prev, updated]));
                    } else {
                        setItems((prev) => prev.filter(x => x._id !== updated._id));
                    }
                } else {
                    setItems((prev) => prev.filter(x => x._id !== id));
                }
            } catch (err) {
                // ignore
            }
        };
        window.addEventListener('sales-updated', handler);
        return () => window.removeEventListener('sales-updated', handler);
    }, []);

    // show only sales where CDR was submitted
    const handleApprove = async (id) => {
        try {
            setLoading(true);
            await axios.put(`/api/sales/${id}`, { orderStatus: "approvalDone" });

            // Send approval email to vendor
            try {
                await axios.post(`/api/email/reply/${id}`, {
                    message: "Congratulations! Your order has been approved. We will proceed with the production.",
                    action: 'approve'
                });
                toast.success("Order approved and email sent to vendor");
            } catch (emailErr) {
                console.error('Failed to send approval email:', emailErr);
                toast.success("Order approved (email sending failed)");
            }

            setItems((prev) => prev.filter((s) => s._id !== id));
            // notify other parts of the app
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("sales-updated", { detail: { id } }));
            }
        } catch (err) {
            setError(err?.message || "Failed to approve");
            toast.error(err?.message || "Failed to approve");
        } finally {
            setLoading(false);
        }
    };

    // show only sales where order status is 'mailsent', 'notApproved' or 'reuploadedcdr' (stay in pending until approved)
    const pending = items.filter((s) => s.orderStatus === "mailsent" || s.orderStatus === "approvalpending" || s.orderStatus === "notApproved" || s.orderStatus === "reuploadedcdr");

    // pagination & search
    const filteredPending = pending.filter(s => JSON.stringify(s).toLowerCase().includes(searchTerm.toLowerCase()));
    const totalPages = Math.max(1, Math.ceil(filteredPending.length / itemsPerPage));
    const displayedPending = filteredPending.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    return (
        <div className="w-full  rounded-xl shadow-xl overflow-hidden">

            {/* Header */}
          <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3 px-3 md:px-6 py-4">

    <h2 className="text-white text-lg font-semibold text-center md:text-left">
        Approval Pending List
    </h2>

    <div className="w-full md:w-[280px]">
        <Search
            value={searchTerm}
            onChange={(v) => {
                setSearchTerm(v);
                setCurrentPage(1);
            }}
            className="w-full px-3 py-2 rounded-lg text-sm outline-none"
        />
    </div>

</div>

            {/* Table */}
            <div className="overflow-x-auto bg-white w-full">
             <table className="min-w-[900px] w-full text-sm">
                    <thead className="button-gradient-reverse">
                        <tr>
                       <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">
    Design Name
</th>
                            <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">Attached File</th>
                            <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">Card Type</th>
                            <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">Quantity</th>
                            <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">Status</th>
                            <th className="px-3 md:px-6 py-3 text-center whitespace-nowrap">Action</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan={6} className="text-center">Loading...</td>
                            </tr>
                        ) : error ? (
                            <tr>
                                <td colSpan={6} className="text-center text-red-600">{error}</td>
                            </tr>
                        ) : pending.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center p-16">
                                    <div className="flex flex-col items-center gap-3 text-gray-500">
                                        <PackageCheck size={48} className="text-indigo-500" />
                                        <span className="text-lg font-medium">
                                            No approval pending orders
                                        </span>
                                    </div>
                                </td>
                            </tr>

                        ) : (
                            displayedPending.map((s) => (
                                <tr key={s._id} className="border-b hover:bg-gray-50 text-center">
                                    <td className="px-6 py-3 text-center align-middle">
                                        {s.designName}
                                    </td>

                                    <td className="px-6 py-3 text-center align-middle">
                                        {(() => {
                                            const vendorReplies = s.emailCommunications?.filter(email => email.emailType === 'vendor_reply') || [];
                                            const hasReply = vendorReplies.length > 0;
                                            return hasReply ? (
                                                <button
                                                    onClick={async () => {
                                                        try {
                                                            const latestReply = vendorReplies[vendorReplies.length - 1];
                                                            if (!latestReply) {
                                                                toast.error('No reply found');
                                                                return;
                                                            }

                                                            const zip = new JSZip();

                                                            // Extract URLs from message
                                                            const extractUrls = (msg) => {
                                                                if (!msg) return [];
                                                                const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
                                                                const matches = msg.match(urlRegex);
                                                                return matches ? matches : [];
                                                            };

                                                            // Clean message - only actual text typed by vendor
                                                            const cleanMessage = (msg) => {
                                                                if (!msg) return '';

                                                                // Remove email forward/reply header and everything after it
                                                                let cleaned = msg.split(/On\s+.+?wrote:/i)[0];

                                                                // Remove quoted text lines (starting with >)
                                                                cleaned = cleaned.split('\n').filter(line => !line.trim().startsWith('>')).join('\n');

                                                                // Remove URLs/links
                                                                cleaned = cleaned.replace(/https?:\/\/[^\s]+/gi, '').replace(/www\.[^\s]+/gi, '');

                                                                // Trim extra whitespace and newlines
                                                                cleaned = cleaned.split('\n').map(line => line.trim()).filter(line => line).join('\n').trim();

                                                                return cleaned;
                                                            };

                                                            // Add message.txt only if vendor typed actual text
                                                            const cleanedMsg = cleanMessage(latestReply.message);
                                                            if (cleanedMsg && cleanedMsg.trim()) {
                                                                zip.file('message.txt', cleanedMsg);
                                                            }

                                                            // Collect all links and file attachments
                                                            const urlsFromMessage = extractUrls(latestReply.message || '');
                                                            const fileLinks = [];

                                                            // Add URLs from message to links
                                                            fileLinks.push(...urlsFromMessage);

                                                            // Download images, PDFs, CDR and other files, collect only unfetchable as links
                                                            const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
                                                            const downloadableExtensions = ['.pdf', '.cdr', '.txt', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip', '.rar'];

                                                            if (latestReply.attachments && latestReply.attachments.length > 0) {
                                                                for (const filename of latestReply.attachments) {
                                                                    const isImage = imageExtensions.some(ext => filename.toLowerCase().endsWith(ext));
                                                                    const isDownloadable = downloadableExtensions.some(ext => filename.toLowerCase().endsWith(ext));
                                                                    const fileUrl = getImageUrl(filename);

                                                                    if (isImage || isDownloadable) {
                                                                        try {
                                                                            const response = await fetch(fileUrl);
                                                                            const blob = await response.blob();
                                                                            zip.file(filename, blob);
                                                                        } catch (error) {
                                                                            console.error(`Failed to fetch file: ${filename}`, error);
                                                                            fileLinks.push(`${filename} - ${fileUrl}`);
                                                                        }
                                                                    } else {
                                                                        // Other file types - add as links
                                                                        fileLinks.push(`${filename} - ${fileUrl}`);
                                                                    }
                                                                }
                                                            }

                                                            // Add links.txt if there are any links
                                                            if (fileLinks.length > 0) {
                                                                zip.file('links.txt', fileLinks.join('\n'));
                                                            }

                                                            const zipBlob = await zip.generateAsync({ type: 'blob' });
                                                            const url = URL.createObjectURL(zipBlob);
                                                            const a = document.createElement('a');
                                                            a.download = `vendor_reply.zip`;
                                                            a.href = url;
                                                            document.body.appendChild(a);
                                                            a.click();
                                                            document.body.removeChild(a);
                                                            URL.revokeObjectURL(url);
                                                            toast.success('Vendor reply downloaded successfully');
                                                        } catch (error) {
                                                            console.error('Error downloading reply:', error);
                                                            toast.error('Failed to download reply');
                                                        }
                                                    }}
                                                    className="inline-flex justify-center text-blue-600 hover:text-blue-800"
                                                    title="Download Vendor Replies with Messages, Files & Timestamp"
                                                >
                                                    <Download size={18} />
                                                </button>
                                            ) : (
                                                <span className="text-gray-500">No Reply</span>
                                            );
                                        })()}
                                    </td>

                                    <td className="px-6 py-3 text-center align-middle">
                                        {s.cardType}
                                    </td>

                                    <td className="px-6 py-3 text-center align-middle">
                                        {s.quantity}
                                    </td>

                                    <td className="px-6 py-3 text-center align-middle text-red-600 font-medium">
                                        Approval Pending
                                    </td>

                                    <td className="px-6 py-3 text-center align-middle">
                                        <div className="flex justify-center gap-2">
                                            <button
                                                onClick={() => {
                                                    if (window.confirm("Are you sure you want to approve?")) {
                                                        handleApprove(s._id);
                                                    }
                                                }}
                                                disabled={loading}
                                                className="button-gradient text-white px-3 py-1 rounded-md text-xs disabled:opacity-50"
                                            >
                                                Approve
                                            </button>

                                            <button
                                                onClick={() => openNotApprove(s._id)}
                                                className="button-gradient-reverse text-white px-3 py-1 rounded-md text-xs"
                                            >
                                                Not Approve
                                            </button>
                                        </div>
                                    </td>
                                </tr>

                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    <div className="absolute inset-0 bg-black opacity-40" onClick={closeModal} />
                    <div className="bg-white rounded-xl shadow-xl z-10 w-full max-w-md p-6 relative">
                        <button className="absolute top-3 right-3 text-gray-500" onClick={closeModal}>✕</button>
                        <h3 className="text-lg font-semibold mb-4">Send Email Reply</h3>

                        <label className="block text-sm font-medium text-gray-700">Message</label>
                        <textarea value={modalMessage} onChange={(e) => setModalMessage(e.target.value)} className="w-full border rounded mt-1 p-2 h-24" />

                        <label className="block text-sm font-medium text-gray-700 mt-4">Upload Attachment</label>
                        <div className="flex items-center gap-4 mt-1">
                            <input id="modal-file" type="file" onChange={handleFileChange} className="hidden" multiple />
                            <div className="flex-1 border rounded px-3 py-2 text-sm">
                                {modalFiles && modalFiles.length > 0 ? (
                                    <div className="flex flex-col gap-1">
                                        {modalFiles.map((f, idx) => (
                                            <div key={idx} className="flex items-center justify-between">
                                                <span className="truncate">{f.name}</span>
                                                <button className="ml-2 text-sm text-red-500" onClick={() => removeModalFile(idx)}>✕</button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <span className="text-gray-400">No file selected</span>
                                )}
                            </div>
                            <label htmlFor="modal-file" className="cursor-pointer text-blue-500"><Upload size={26} /></label>
                        </div>

                        <div className="mt-4">
                            <div className="text-sm font-medium">Reupload of CDR</div>
                            <div className="flex gap-4 items-center mt-2">
                                <label className="flex items-center gap-2"><input type="radio" name="reupload" value="yes" checked={modalReupload === 'yes'} onChange={() => setModalReupload('yes')} /> Yes</label>
                                <label className="flex items-center gap-2"><input type="radio" name="reupload" value="no" checked={modalReupload === 'no'} onChange={() => setModalReupload('no')} /> No</label>
                            </div>
                        </div>

                        {modalError && <div className="text-red-600 mt-3">{modalError}</div>}

                        <div className="flex justify-end mt-6">
                            <button
                                onClick={handleSubmitModal}
                                disabled={modalLoading || (!modalMessage.trim() && modalFiles.length === 0)}
                                className="bg-blue-600 text-white px-4 py-2 rounded disabled:bg-gray-400 disabled:cursor-not-allowed"
                            >
                                {modalLoading ? 'Submitting...' : 'Submit'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pagination */}
            <div className="flex justify-end gap-2 p-4">
                <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => setCurrentPage(p)} />
            </div>
        </div>
    );
}

/* ---------- Reusable ---------- */

const th = ({ children }) => (
    <th className="px-4 py-2 text-left font-medium">{children}</th>
);

const td = ({ children, className = "" }) => (
    <td className={`px-4 py-2 ${className}`}>{children}</td>
);

/* PageBtn removed — use shared Pagination component */

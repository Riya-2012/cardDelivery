"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Copy, PackageCheck, Upload, X, Download } from 'lucide-react';
import Search from '../../components/search';
import Pagination from '../../components/pagination';
import axios from "@/lib/axiosConfig";
import toast from "react-hot-toast";
import { getImageUrl } from '@/lib/imageUrl';

export default function ApprovedOrders() {
    const router = useRouter();
    const [sales, setSales] = useState([]);
    const [loading, setLoading] = useState(true);
    // modal state for card preview
    const [showModal, setShowModal] = useState(false);
    const [modalOrder, setModalOrder] = useState(null);
    // modal state for card dispatch
    const [showDispatchModal, setShowDispatchModal] = useState(false);
    const [dispatchOrder, setDispatchOrder] = useState(null);
    const [uploadedFiles, setUploadedFiles] = useState([]);
    const [uploading, setUploading] = useState(false);

    // pagination & search
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    const [searchTerm, setSearchTerm] = useState("");

    const fetchData = async () => {
        try {
            setLoading(true);

            const res = await axios.get('/api/sales');

            if (res.data?.success) {
                const approvedStatuses = ["approvalDone", "cardReady", "cardDispatched", "cardDelivered", "recieved"];
                const deliveredSales = (res.data.data || []).filter(item =>
                    approvedStatuses.includes(item.orderStatus) ||
                    approvedStatuses.includes(item.status) ||
                    (item.uiStatus === "Approval Done")
                );
                setSales(deliveredSales);
            }
        } catch (err) {
            toast.error('Failed to load sales');
        } finally {
            setLoading(false);
        }
    };


    useEffect(() => {
        fetchData();

        const onUpdate = () => fetchData();
        window.addEventListener('sales-updated', onUpdate);
        return () => window.removeEventListener('sales-updated', onUpdate);
    }, []);

    const openCardPreview = (order) => {
        setModalOrder(order);
        setShowModal(true);
        document.body.style.overflow = 'hidden';
    };

    const closeModal = () => {
        setShowModal(false);
        setModalOrder(null);
        document.body.style.overflow = '';
    };

    // helper to download a file URL with a filename
    const downloadFile = (url, filename) => {
        try {
            const a = document.createElement('a');
            a.href = url;
            a.download = filename || '';
            document.body.appendChild(a);
            a.click();
            a.remove();
        } catch (e) {
            console.error('downloadFile error', e);
            // fallback: open in new tab
            window.open(url, '_blank');
        }
    };

    const handleStatusChange = async (orderId, newStatus) => {
        const statusDisplayNames = {
            "cardDispatched": "Card Dispatch",
            "cardReady": "Card Ready",
            "cardDelivered": "Card Delivered",
            "recieved": "Card Received",
            "approvalDone": "Approved"
        };

        if (newStatus === "cardDispatched") {
            // Open dispatch modal for file upload
            const order = sales.find(s => s._id === orderId);
            setDispatchOrder(order);
            setShowDispatchModal(true);
            setUploadedFiles([]);
            document.body.style.overflow = 'hidden';
        } else {
            // Show confirmation dialog for other statuses
            const displayName = statusDisplayNames[newStatus] || newStatus;
            const isConfirmed = window.confirm(`Are you sure you want to change status to ${displayName}?`);
            if (!isConfirmed) return;

            try {
                const res = await axios.put(`/api/sales/${orderId}`, {
                    orderStatus: newStatus,
                    uiStatus: displayName
                });
                if (res.data?.success) {
                    toast.success('Status updated');
                    fetchData();
                } else {
                    toast.error('Failed to update status');
                }
            } catch (err) {
                toast.error(err.response?.data?.message || 'Error updating status');
            }
        }
    };

    const closeDispatchModal = () => {
        setShowDispatchModal(false);
        setDispatchOrder(null);
        setUploadedFiles([]);
        document.body.style.overflow = '';
    };

    const handleFileSelect = (files) => {
        console.log('Files selected:', files);
        if (!files || files.length === 0) {
            console.log('No files selected');
            return;
        }

        const fileList = Array.from(files);
        console.log('File list:', fileList);

        const validFile = fileList.find(file => {
            const isPDF = file.type === 'application/pdf';
            const isImage = file.type.startsWith('image/');
            console.log(`File: ${file.name}, Type: ${file.type}, isPDF: ${isPDF}, isImage: ${isImage}`);
            if (!isPDF && !isImage) {
                toast.error(`${file.name} is not valid. Only PDF and images allowed.`);
                return false;
            }
            return true;
        });

        if (validFile) {
            console.log('Valid file selected:', validFile.name);
            // Only allow one file at a time
            setUploadedFiles([validFile]);
            toast.success(`File selected: ${validFile.name}`);
        } else {
            console.log('No valid file found');
        }
    };

    const handleFileDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const files = e.dataTransfer.files;
        handleFileSelect(files);
    };

    const handleDispatchSubmit = async () => {
        if (uploadedFiles.length === 0) {
            toast.error('Please upload at least one file');
            return;
        }

        setUploading(true);
        try {
            const formData = new FormData();
            // Only upload the first file
            formData.append('files', uploadedFiles[0]);

            // Upload dispatch file
            const uploadRes = await axios.post('/api/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (uploadRes.data?.success && uploadRes.data.files && uploadRes.data.files.length > 0) {
                // Extract the filename from the response
                const dispatchFileData = uploadRes.data.files[0].filename;

                // Update order status to Card Dispatch with the file
                const statusRes = await axios.put(`/api/sales/${dispatchOrder._id}`, {
                    orderStatus: "cardDispatched",
                    uiStatus: "Card Dispatch",
                    dispatchFile: dispatchFileData
                });

                if (statusRes.data?.success) {
                    toast.success('Card dispatch file uploaded successfully');
                    fetchData();
                    closeDispatchModal();
                } else {
                    toast.error(statusRes.data?.message || 'Failed to update order status');
                    console.error('Status update failed:', statusRes.data);
                }
            } else {
                toast.error('Upload failed - no files in response');
                console.error('Upload response:', uploadRes.data);
            }
        } catch (err) {
            console.error('Dispatch submit error:', err);
            toast.error(err.response?.data?.message || err.message || 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    const removeFile = (index) => {
        setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const getStatusValue = (order) => {
        // Map database status values back to dropdown value
        const statusMap = {
            "approvalDone": "approvalDone",
            "cardReady": "cardReady",
            "cardDispatched": "cardDispatched",
            "cardDelivered": "cardDelivered",
            "recieved": "recieved",
            // Also handle uiStatus display names
            "Approval Done": "approvalDone",
            "Card Ready": "cardReady",
            "Card Dispatch": "cardDispatched",
            "Card Dispatched": "cardDispatched",
            "Card Delivered": "cardDelivered",
            "Card Received": "recieved"
        };

        // Try orderStatus first, then uiStatus
        const statusValue = order.orderStatus || order.uiStatus || "approvalDone";
        return statusMap[statusValue] || statusValue || "approvalDone";
    };

    const isOptionDisabled = (order, optionValue) => {
        const currentStatus = getStatusValue(order);

        // Define the workflow progression
        const workflow = {
            "approvalDone": ["cardReady"], // From Approved, only Card Ready is allowed
            "cardReady": ["cardDispatched"], // From Card Ready, only Card Dispatched is allowed
            "cardDispatched": ["cardDelivered", "recieved"], // From Card Dispatched, both delivery options are allowed
            "recieved": ["cardDelivered"], // From Card Delivered, only Card Received is allowed
            "cardDelivered": [] // From Card Received, no further changes
        };

        const allowedNextSteps = workflow[currentStatus] || [];
        const isCurrentStatus = currentStatus === optionValue;
        const isNextAllowedStep = allowedNextSteps.includes(optionValue);

        // Option is disabled if:
        // 1. It's before the current status (going backwards is not allowed)
        // 2. It's not the next allowed step
        // 3. It's the current status (stay on current)
        return !isNextAllowedStep && !isCurrentStatus;
    };

    // client-side search & pagination (keep server data as-is)
    const filteredSales = sales.filter(s => JSON.stringify(s).toLowerCase().includes(searchTerm.toLowerCase()));
    const totalPages = Math.max(1, Math.ceil(filteredSales.length / itemsPerPage));
    const displayedSales = filteredSales.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    return (
        <div className="w-full max-w-6xl rounded-xl shadow-xl overflow-hidden">
            <div className="flex justify-between items-center px-6 py-4">
                <h2 className="text-white text-lg font-semibold">Card Delivered List</h2>
                <div className="flex items-center gap-3">
                    <Search value={searchTerm} onChange={(v) => { setSearchTerm(v); setCurrentPage(1); }} className="pl-8 pr-3 py-1.5 rounded-lg text-sm outline-none" />
                </div>
            </div>

            <div className="overflow-x-auto bg-white">
                <table className="w-full text-sm">
                    <thead className="button-gradient-reverse text-white px-3 py-4 text-center">
                        <tr>
                            <th className="px-3 py-3 text-center">Design Name</th>
                            <th className="px-3 py-3 text-center">Data type</th>
                            <th className="px-3 py-3 text-center">Card Photo</th>
                            <th className="px-3 py-3 text-center">Full Name</th>
                            <th className="px-3 py-3 text-center">Quantity</th>
                            <th className="px-3 py-3 text-center">Actions</th>
                            <th className="px-3 py-3 text-center">Download</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={7} className="text-center">Loading...</td></tr>
                        ) : filteredSales.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center p-16">
                                    <div className="flex flex-col items-center gap-3 text-gray-500">
                                        <PackageCheck size={48} className="text-indigo-500" />
                                        <span className="text-lg font-medium">
                                            No Orders Found
                                        </span>
                                    </div>
                                </td>
                            </tr>

                        ) : displayedSales.map((s) => (
                            <tr key={s._id} className="border-b hover:bg-gray-50 text-center">
                                <td className="px-6 py-3">{s.designName}</td>
                                <td className="capitalize">{s.dataType}</td>
                                <td>
                                    <button onClick={() => openCardPreview(s)} aria-label="Preview card" className="mx-auto text-indigo-600 hover:scale-110 transition-transform border rounded-md p-[2px]">
                                        <Eye size={18} className="mx-auto cursor-pointer" />
                                    </button>
                                </td>
                                <td>{s.fullName || (s.createdBy ? `${s.createdBy.firstName} ${s.createdBy.lastName}` : (s.mobile ? `Customer (${s.mobile})` : 'System'))}</td>
                                <td>{s.quantity}</td>
                                <td>
                                    <select
                                        value={getStatusValue(s)}
                                        onChange={(e) => handleStatusChange(s._id, e.target.value)}
                                        className="px-3 py-1 text-xs font-semibold border outline-none"
                                    >
                                        <option value="approvalDone" disabled={isOptionDisabled(s, "approvalDone")}>Approved</option>
                                        <option value="cardReady" disabled={isOptionDisabled(s, "cardReady")}>Card Ready</option>
                                        <option value="cardDispatched" disabled={isOptionDisabled(s, "cardDispatched")}>Card Dispatched</option>
                                        <option value="recieved" disabled={isOptionDisabled(s, "recieved")}>Card Received</option>
                                        <option value="cardDelivered" disabled={isOptionDisabled(s, "cardDelivered")}>Card Delivered</option>
                                    </select>
                                </td>
                                <td>
                                    {s.dispatchFile ? (
                                        <button
                                            onClick={() => {
                                                const url = getImageUrl(s.dispatchFile);
                                                // derive filename from stored path
                                                let fname = '';
                                                try {
                                                    fname = String(s.dispatchFile).split('/').pop();
                                                } catch (e) { fname = 'file'; }
                                                downloadFile(url, fname);
                                            }}
                                            className="text-blue-600 hover:text-green-800 flex items-center gap-2 mx-auto"
                                            title="Download file"
                                        >
                                            <Download size={18} />
                                        </button>
                                    ) : (
                                        <span className="text-gray-400">No File</span>
                                    )}
                                </td>

                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            <div className="flex justify-end gap-2 p-4">
                <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => setCurrentPage(p)} />
            </div>


            {/* Card Preview Modal */}
            {showModal && modalOrder ? (
                <div onClick={closeModal} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div onClick={(e) => e.stopPropagation()} className="bg-white w-[580px] max-w-full rounded-lg shadow-xl max-h-[90vh] overflow-auto">
                        <div className="flex justify-between items-center p-4">
                            <h3 className="text-lg font-medium">Card Preview</h3>
                            <button onClick={closeModal} className="text-gray-600">✕</button>
                        </div>

                        <div className="px-6">
                            <div className="mb-4 flex flex-col items-center rounded">
                                <img src={modalOrder.cardPhoto ? (typeof modalOrder.cardPhoto === 'string' && !modalOrder.cardPhoto.startsWith('data:') ? getImageUrl(modalOrder.cardPhoto) : modalOrder.cardPhoto) : ''} alt="card preview" className="w-full h-44 object-fit rounded-lg" />
                                <p className="text-center mt-4 text-lg font-semibold">Design Name : <strong>{modalOrder.designName}</strong></p>
                            </div>

                            <div className="border rounded p-4 bg-gray-50">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <div className="text-sm text-gray-600">Data Type : <span className="font-medium">{modalOrder.dataType === 'variable' ? 'Variable' : 'Fixed'}</span></div>
                                        <div className="text-sm text-gray-600 mt-2">Card Type : <span className="font-medium capitalize">{modalOrder.cardType}</span></div>
                                        <div className="text-sm text-gray-600 mt-2">Finishing : <span className="font-medium capitalize">{modalOrder.finishing}</span></div>
                                        <div className="text-sm text-gray-600 mt-2">Pin Code : <span className="font-medium">{modalOrder.pinCode}</span></div>
                                    </div>

                                    <div>
                                        <div className="text-sm text-gray-600">Mobile No. : <span className="font-medium">{modalOrder.mobile}</span></div>
                                        <div className="text-sm text-gray-600 mt-2">Quantity : <span className="font-medium">{modalOrder.quantity}</span></div>
                                        <div className="text-sm text-gray-600 mt-2">Mode of Courier : <span className="font-medium capitalize">{modalOrder.modeOfCourier}</span></div>
                                    </div>

                                    <div className="col-span-2 mt-0 space-y-1">

                                        {/* To */}
                                        <div className="flex items-start justify-between">
                                            <div className="text-sm text-gray-600">
                                                To : <span className="font-medium">{modalOrder.to}</span>
                                            </div>
                                        </div>

                                        {/* From */}
                                        <div className="flex items-start justify-between">
                                            <div className="text-sm text-gray-600">
                                                From : <span className="font-medium">{modalOrder.from}</span>
                                            </div>
                                        </div>

                                        {/* Copy both */}
                                        <div className="flex items-center justify-between">
                                            <div className="text-sm text-gray-600 flex items-center gap-2">
                                                TO :
                                                <span className="font-medium">{modalOrder.to?.toUpperCase()}</span>

                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const text = `
${modalOrder.designName?.toUpperCase()} ADDRESS

COURIER: ${modalOrder.modeOfCourier?.toUpperCase()}

TO:
${modalOrder.to?.toUpperCase()}

FROM:
${modalOrder.from?.toUpperCase()}
        `.trim();

                                                        navigator.clipboard.writeText(text);
                                                        toast.success("COPIED");
                                                    }}
                                                    className="text-gray-500 hover:text-gray-700 ml-8"
                                                    aria-label="COPY ADDRESSES"
                                                >
                                                    <Copy size={16} />
                                                </button>
                                            </div>
                                        </div>


                                    </div>

                                </div>
                            </div>

                            <div className="mt-6 text-center">
                                {/* <button onClick={closeModal} className="px-6 py-2 rounded bg-blue-600 text-white">Close</button> */}
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}

            {/* Card Dispatch Modal */}
            {showDispatchModal && dispatchOrder ? (
                <div onClick={closeDispatchModal} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div onClick={(e) => e.stopPropagation()} className="bg-white w-[580px] max-w-full rounded-2xl shadow-2xl p-8">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-bold">Upload File</h2>
                            <button onClick={closeDispatchModal} className="text-gray-400 hover:text-gray-600">
                                <X size={24} />
                            </button>
                        </div>

                        {/* File Upload Area */}
                        <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={handleFileDrop}
                            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center mb-6 hover:border-blue-500 transition-colors"
                        >
                            <Upload className="mx-auto mb-3 text-gray-400" size={48} />
                            <p className="text-gray-700 font-medium text-lg mb-2">Choose a file or drag & drop it here</p>
                            <p className="text-sm text-gray-500 mb-4">PDF or Image (One file only)</p>
                            <input
                                id="file-input"
                                type="file"
                                accept=".pdf, image/*"
                                onChange={(e) => handleFileSelect(e.target.files)}
                                className="hidden"
                            />
                            <label htmlFor="file-input" className="inline-block">
                                <button type="button" onClick={() => document.getElementById('file-input').click()} className="px-6 py-2 border-2 border-gray-400 rounded-lg font-medium text-gray-700 hover:border-blue-500 hover:text-blue-500 transition-colors cursor-pointer">
                                    Browse File
                                </button>
                            </label>
                        </div>

                        {/* Uploaded Files List */}
                        {uploadedFiles.length > 0 && (
                            <div className="space-y-3 mb-6 max-h-48 overflow-y-auto">
                                {uploadedFiles.map((file, index) => (
                                    <div key={index} className="flex items-center justify-between bg-gray-50 p-4 rounded-lg">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-blue-100 rounded flex items-center justify-center">
                                                <Upload size={20} className="text-blue-600" />
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-sm font-medium text-gray-800">{file.name}</p>
                                                <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(2)} KB</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => removeFile(index)}
                                            className="text-gray-400 hover:text-red-500"
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Submit Button */}
                        <div className="flex gap-3">
                            <button
                                onClick={closeDispatchModal}
                                className="flex-1 px-4 py-3 border-2 border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDispatchSubmit}
                                disabled={uploading || uploadedFiles.length === 0}
                                className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                            >
                                {uploading ? 'Uploading...' : 'Submit'}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

// small helpers to match other list pages
const th = ({ children }) => (
    <th className="px-6 py-3 text-left">{children}</th>
);

const td = ({ children, className, colSpan }) => (
    <td className={`px-6 py-3 ${className || ""}`} colSpan={colSpan}>{children}</td>
);
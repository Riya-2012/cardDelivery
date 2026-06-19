import path from "path";
import fs from "fs/promises";
import { pipeline } from "stream/promises";
import { createWriteStream } from "fs";
import Sales from "../models/sales.js";
import Graphic from "../models/graphic.js";
import User from "../models/user.js";
import { getIO, emitNotification, emitNotificationToUser } from "../utils/socket.js";

const isLocalFile = (file) => {
    if (!file) return false;
    return !/^https?:\/\//i.test(file);
};

const deleteLocalFile = async (filePath) => {
    try {
        if (!filePath) return;

        // If filePath is an array of file descriptors
        if (Array.isArray(filePath)) {
            for (const item of filePath) {
                const fname = (item?.filename || item?.name || String(item || "")).toString();
                const folder = item?.folder || 'uploads';
                if (!fname) continue;
                if (!isLocalFile(fname)) continue;
                const abs = path.isAbsolute(fname) ? fname : path.join(process.cwd(), folder, fname);
                await fs.unlink(abs).catch(() => { });
            }
            return;
        }

        // If filePath is a JSON string (array of file objects), parse and delete each referenced filename
        if (typeof filePath === 'string') {
            try {
                const parsed = JSON.parse(filePath);
                if (Array.isArray(parsed)) {
                    for (const item of parsed) {
                        const fname = item?.filename || item?.name || String(item || "");
                        const folder = item?.folder || 'uploads';
                        if (!fname) continue;
                        if (!isLocalFile(fname)) continue;
                        const abs = path.isAbsolute(fname) ? fname : path.join(process.cwd(), folder, fname);
                        await fs.unlink(abs).catch(() => { });
                    }
                    return;
                }
            } catch (e) {
                // not JSON - continue to treat filePath as single filename
            }
        }

        if (!isLocalFile(filePath)) return;
        const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), 'uploads', filePath);
        await fs.unlink(abs);
    } catch (err) {
        // ignore errors (file might not exist)
    }
};

const getUIStatusLabel = (orderStatus) => {
    const statusMap = {
        "ordergenerated": "Order Generated",
        "cdrsubmitted": "CDR Received",
        "mailsent": "Mail Sent",
        "approvalpending": "Approval Pending",
        "approvalDone": "Approval Done",
        "notApproved": "Not Approved",
        "reuploadedcdr": "Reuploaded CDR",
        "poPending": "PO Pending",
        "cardReady": "Card Ready",
        "cardDispatched": "Card Dispatched",
        "cardDelivered": "Card Delivered",
        // "submitted": "Submitted",
        "recieved": "Card Received"
    };
    return statusMap[orderStatus] || orderStatus;
};

export const createSalesGeneric = async (data) => {
    const sale = await Sales.create(data);
    return sale;
};

export const createSale = async (request, reply) => {
    try {
        const payload = request.body;

        // Normalize uploads: accept old `uploadFile` legacy, `uploadFiles`, or new `uploadExcel`/`uploadZip`
        if (payload.uploadFile) {
            // legacy support: string that may be JSON (array) or single filename
            if (typeof payload.uploadFile === 'string') {
                try {
                    const parsed = JSON.parse(payload.uploadFile);
                    if (Array.isArray(parsed)) {
                        payload.uploadExcel = parsed.map(p => ({ originalName: p.name || p.originalName || p.filename || '', filename: p.filename || p.name || '', folder: p.folder || 'uploads' }));
                        delete payload.uploadFile;
                    } else {
                        // single filename string
                        payload.uploadZip = payload.uploadFile;
                        delete payload.uploadFile;
                    }
                } catch (e) {
                    // not JSON - single filename
                    payload.uploadZip = payload.uploadFile;
                    delete payload.uploadFile;
                }
            }
        } else if (Array.isArray(payload.uploadFiles) && payload.uploadFiles.length) {
            // older clients might send `uploadFiles` array - map to uploadExcel
            payload.uploadExcel = payload.uploadFiles.map(p => ({ originalName: p.originalName || p.name || p.filename || '', filename: p.filename || p.name || '', folder: p.folder || 'uploads' }));
            delete payload.uploadFiles;
        } else if (payload.uploadZip) {
            // ensure uploadZip is a string
            payload.uploadZip = String(payload.uploadZip);
        }

        // Normalize uploadExcel entries to objects { originalName, filename }
        if (Array.isArray(payload.uploadExcel)) {
            payload.uploadExcel = payload.uploadExcel.map(item => {
                if (!item) return item;
                if (typeof item === 'string') return { originalName: String(item).split('/').pop(), filename: item };
                if (typeof item === 'object') return { originalName: item.originalName || item.name || item.filename || '', filename: item.filename || item.name || '' };
                return item;
            });
            // If only one excel file, store as single filename (string) like uploadZip
            if (payload.uploadExcel.length === 1) {
                payload.uploadExcel = payload.uploadExcel[0].filename || payload.uploadExcel[0];
            }
        }

        // Basic validation
        const requiresVariableFile = payload.dataType === 'variable';
        const hasVariableUpload = (payload.uploadZip) || (payload.uploadExcel && payload.uploadExcel.length) || false;
        if (!payload.designName || !payload.cardPhoto || (requiresVariableFile && !hasVariableUpload)) {
            return reply.code(400).send({ success: false, message: "designName, cardPhoto and uploadZip/uploadExcel (for variable data type) are required" });
        }

        // Attach creator (either sale or customer who is creating the order)
        if (request.user && request.user.id) {
            payload.createdBy = request.user.id;
        }

        const sale = await createSalesGeneric(payload);

        // Emit notification to graphic role to upload CDR
        await emitNotification("graphic", "📋 New Order Created", `Order "${payload.designName}" has been created. Please upload CDR (Design Ready) file.`, {
            type: "info",
            orderId: sale._id,
            orderName: payload.designName,
            action: "uploadCDR"
        });

        return reply.code(201).send({ success: true, message: "Sale created successfully", data: sale });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const getAllSales = async (request, reply) => {
    try {
        const user = request.user;
        if (!user) return reply.code(401).send({ success: false, message: "Unauthorized" });

        // optional server-side filtering: ?status=poPending or ?status=submitted etc.
        const status = request.query && request.query.status ? request.query.status : null;
        let sales;
        if (user.role === "admin" || user.role === "graphic" || user.role === "account") {
            // admin, graphic and accountant can see all sales (optionally filter by status)
            const q = {};
            if (status) q.orderStatus = status;
            sales = await Sales.find(q).populate('createdBy', 'firstName lastName role mobile').populate('vendor', 'vendorName').populate('vendorPricing');
        } else if (user.role === "sale") {
            const q = { createdBy: user.id };
            if (status) q.orderStatus = status;
            sales = await Sales.find(q).populate('createdBy', 'firstName lastName role mobile').populate('vendor', 'vendorName').populate('vendorPricing');
        } else if (user.role === "customer") {
            // customers see orders created for their mobile
            const q = { mobile: user.mobile };
            if (status) q.orderStatus = status;
            sales = await Sales.find(q).populate('vendor', 'vendorName').populate('vendorPricing');
        } else {
            return reply.code(403).send({ success: false, message: "Access denied" });
        }

        // attach a convenient fullName and creatorRole for each sale
        const salesWithNames = await Promise.all(sales.map(async (s) => {
            const saleObj = s.toObject ? s.toObject() : s;
            if (saleObj.createdBy && saleObj.createdBy.firstName) {
                saleObj.fullName = `${saleObj.createdBy.firstName} ${saleObj.createdBy.lastName}`;
                saleObj.creatorRole = saleObj.createdBy.role;
            } else if (saleObj.mobile) {
                // try find a user for this mobile (customer)
                const userForMobile = await User.findOne({ mobile: Number(saleObj.mobile) }).select('firstName lastName role');
                if (userForMobile) {
                    saleObj.fullName = `${userForMobile.firstName} ${userForMobile.lastName}`;
                    saleObj.creatorRole = userForMobile.role;
                } else {
                    saleObj.fullName = `Customer (${saleObj.mobile})`;
                    saleObj.creatorRole = 'customer';
                }
            } else {
                saleObj.fullName = 'System';
                saleObj.creatorRole = 'system';
            }

            if (saleObj.vendor && saleObj.vendor.vendorName) {
                saleObj.vendorName = saleObj.vendor.vendorName;
            }

            // Add UI status label
            saleObj.uiStatus = getUIStatusLabel(saleObj.orderStatus);

            return saleObj;
        }));

        return reply.code(200).send({ success: true, count: salesWithNames.length, data: salesWithNames });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const getSale = async (request, reply) => {
    try {
        const { id } = request.params;
        const user = request.user;
        if (!user) return reply.code(401).send({ success: false, message: "Unauthorized" });

        const saleRaw = await Sales.findById(id).populate('createdBy', 'firstName lastName role mobile').populate('vendor', 'vendorName').populate('vendorPricing');
        if (!saleRaw) return reply.code(404).send({ success: false, message: "Sale not found" });

        const sale = saleRaw.toObject ? saleRaw.toObject() : saleRaw;

        // Permission check: admin, graphic and accountant can access everything
        // sale users can access their own sales; customers can access sales with their mobile
        if (user.role !== "admin" && user.role !== "graphic" && user.role !== "account") {
            if (user.role === "sale") {
                if (!sale.createdBy || sale.createdBy._id.toString() !== user.id.toString()) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else if (user.role === "customer") {
                if (String(sale.mobile) !== String(user.mobile)) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else {
                return reply.code(403).send({ success: false, message: "Access denied" });
            }
        }

        // attach fullName and creatorRole
        if (sale.createdBy && sale.createdBy.firstName) {
            sale.fullName = `${sale.createdBy.firstName} ${sale.createdBy.lastName}`;
            sale.creatorRole = sale.createdBy.role;
        } else if (sale.mobile) {
            const userForMobile = await User.findOne({ mobile: Number(sale.mobile) }).select('firstName lastName role');
            if (userForMobile) {
                sale.fullName = `${userForMobile.firstName} ${userForMobile.lastName}`;
                sale.creatorRole = userForMobile.role;
            } else {
                sale.fullName = `Customer (${sale.mobile})`;
                sale.creatorRole = 'customer';
            }
        } else {
            sale.fullName = 'System';
            sale.creatorRole = 'system';
        }

        // Add UI status label
        sale.uiStatus = getUIStatusLabel(sale.orderStatus);

        return reply.code(200).send({ success: true, data: sale });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const updateSale = async (request, reply) => {
    try {
        const { id } = request.params;
        const payload = request.body;

        // Normalize uploadExcel entries to objects { originalName, filename } for updates
        if (Array.isArray(payload.uploadExcel)) {
            payload.uploadExcel = payload.uploadExcel.map(item => {
                if (!item) return item;
                if (typeof item === 'string') return { originalName: String(item).split('/').pop(), filename: item };
                if (typeof item === 'object') return { originalName: item.originalName || item.name || item.filename || '', filename: item.filename || item.name || '' };
                return item;
            });
            // If only one excel file, store as single filename string
            if (payload.uploadExcel.length === 1) {
                payload.uploadExcel = payload.uploadExcel[0].filename || payload.uploadExcel[0];
            }
        }

        const sale = await Sales.findById(id);
        if (!sale) return reply.code(404).send({ success: false, message: "Sale not found" });

        // Ownership check: admin and accountant can update any order
        if (request.user.role !== "admin" && request.user.role !== "account") {
            const user = request.user;
            if (user.role === "sale") {
                if (!sale.createdBy || sale.createdBy.toString() !== user.id) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else if (user.role === "customer") {
                if (sale.mobile !== user.mobile) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else {
                return reply.code(403).send({ success: false, message: "Access denied" });
            }

            // For non-admin users: disable edit after approval is done
            if (sale.orderStatus === "approvalDone") {
                return reply.code(403).send({
                    success: false,
                    message: "approval already Done. Order cannot be edited."
                });
            }
        }
        // Admin and accountant can edit even after approval

        // Handle file replacements: if payload provides new paths for uploadZip/uploadExcel/cardPhoto/uploadPO,
        // and they differ from existing, delete old local files
        const fileFields = ["uploadZip", "uploadExcel", "cardPhoto", "uploadPO"];
        for (const f of fileFields) {
            if (payload[f] && sale[f]) {
                // If new payload contains a different value, delete the existing files
                let changed = false;
                try {
                    if (Array.isArray(sale[f]) || Array.isArray(payload[f])) {
                        // Simplistic change detection: if lengths differ or JSON unequal
                        changed = JSON.stringify(sale[f]) !== JSON.stringify(payload[f]);
                    } else {
                        changed = String(sale[f]) !== String(payload[f]);
                    }
                } catch (e) {
                    changed = true;
                }

                if (changed) await deleteLocalFile(sale[f]);
            }
        }

        Object.assign(sale, payload);
        await sale.save();

        // Emit notifications based on status changes
        const previousStatus = request.body.previousStatus; // Optional: client can send previous status
        const newStatus = payload.orderStatus;

        if (newStatus && !previousStatus || newStatus !== previousStatus) {
            // When CDR is submitted (status = 'cdrsubmitted'), notify admin to select vendor
            if (newStatus === 'cdrsubmitted') {
                await emitNotification("admin", "✅ CDR Submitted", `CDR for order "${sale.designName}" has been submitted. Please review and select a vendor.`, {
                    type: "success",
                    orderId: sale._id,
                    orderName: sale.designName,
                    action: "selectVendor"
                });
            }
            // When vendor is selected and status = 'mailsent', notify vendor (email is already sent)
            else if (newStatus === 'mailsent') {
                await emitNotification("admin", "📧 Vendor Email Sent", `Order "${sale.designName}" email has been sent to the selected vendor.`, {
                    type: "info",
                    orderId: sale._id,
                    orderName: sale.designName,
                });
            }
            // When approval is done, notify accountant to upload PO
            else if (newStatus === 'approvalDone') {
                await emitNotification("account", "✔️ Approval Completed", `Order "${sale.designName}" has been approved. Please upload Purchase Order (PO).`, {
                    type: "success",
                    orderId: sale._id,
                    orderName: sale.designName,
                    action: "uploadPO"
                });
            }
            // When PO is required/pending: notify accountant to upload PO
            else if (newStatus === 'poPending') {
                await emitNotification("account", "📄 PO Required", `Purchase Order (PO) is required for order "${sale.designName}". Please upload PO.`, {
                    type: "info",
                    orderId: sale._id,
                    orderName: sale.designName,
                    action: "uploadPO"
                });
            }
        }

        // If status changed to "mailsent", send email to vendor asynchronously
        // to avoid blocking the HTTP response and make UI operations faster.
        if (payload.orderStatus === 'mailsent' && sale.vendor) {
            (async () => {
                try {
                    // Import email service dynamically to avoid circular imports
                    const { sendOrderEmailToVendor } = await import('../utils/emailService.js');

                    // Ensure vendor is populated for the email
                    await sale.populate('vendor');

                    // Fetch Graphic data to get CDR file/link
                    let graphicData = null;
                    try {
                        graphicData = await Graphic.findOne({ sales: sale._id });
                    } catch (err) {
                        console.warn('Failed to fetch graphic data for CDR:', err.message);
                    }

                    // Send email in background
                    const emailResult = await sendOrderEmailToVendor(sale, sale.vendor, false, null, null, '', [], graphicData);
                    if (emailResult.success) {
                        // Add email communication record (reload sale to avoid concurrency issues)
                        const emailComm = {
                            emailType: 'system',
                            message: `System generated order email sent to vendor`,
                            subject: `Card Order Request - ${sale.designName} (${sale.quantity} cards)`,
                            fromEmail: process.env.SMTP_USER,
                            toEmail: sale.vendor.email,
                            emailThreadId: emailResult.threadId,
                            messageId: emailResult.messageId || `${emailResult.threadId}@gmail.com`,
                            attachments: []
                        };


                        try {
                            const s = await Sales.findById(sale._id);
                            s.emailCommunications = s.emailCommunications || [];
                            s.emailCommunications.push(emailComm);
                            await s.save();

                        } catch (e) {
                            console.error('Failed to persist email communication record:', e);
                        }

                        console.log(`Email sent successfully to vendor ${sale.vendor.vendorName} for order ${sale._id}`);
                    } else {
                        console.error('Failed to send email:', emailResult.error);
                    }
                } catch (emailError) {
                    console.error('Error sending email after status update (background):', emailError);
                }
            })();
        }

        const updatedSale = await Sales.findById(sale._id).populate('createdBy', 'firstName lastName role mobile').populate('vendor', 'vendorName').populate('vendorPricing');
        return reply.code(200).send({ success: true, message: "Sale updated", data: updatedSale });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const repeatSale = async (request, reply) => {
    try {
        const { id } = request.params;
        const user = request.user;
        const sale = await Sales.findById(id);
        if (!sale) return reply.code(404).send({ success: false, message: "Sale not found" });

        if (!user) return reply.code(401).send({ success: false, message: "Unauthorized" });

        // permission check: non-admin must be owner or same customer mobile
        if (user.role !== "admin") {
            if (user.role === "sale") {
                if (!sale.createdBy || sale.createdBy.toString() !== user.id) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else if (user.role === "customer") {
                if (sale.mobile !== user.mobile) {
                    return reply.code(403).send({ success: false, message: "Access denied" });
                }
            } else {
                return reply.code(403).send({ success: false, message: "Access denied" });
            }
        }

        const rootId = sale.originalSale ? sale.originalSale : sale._id;

        // create a full copy and set originalSale to rootId
        const data = sale.toObject();
        delete data._id;
        delete data.__v;
        delete data.createdAt;
        delete data.updatedAt;
        data.originalSale = rootId;
        if (user && user.id) data.createdBy = user.id;
        // Reset order status for repeated order
        data.orderStatus = "ordergenerated";
        // Clear variable files for repeated order
        data.uploadZip = undefined;
        data.uploadExcel = [];
        data.uploadFile = undefined;

        const newSale = await createSalesGeneric(data);

        // Ensure there's a placeholder Graphic document so the order shows up in the graphic pending list
        try {
            const existingGraphic = await Graphic.findOne({ sales: newSale._id });
            if (!existingGraphic) {
                await Graphic.create({ sales: newSale._id, cdrs: [] });
            }
        } catch (err) {
            // don't fail the repeat operation if graphic creation fails
            console.warn("Failed to create placeholder graphic for repeated sale:", err.message);
        }

        return reply.code(201).send({ success: true, message: "Order repeated", data: newSale });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};


// Handle comments from the Not Approve modal. Accepts multipart/form-data or JSON body with optional file(s).
export const commentOnSale = async (request, reply) => {
    try {
        // debug logging to diagnose Unsupported Media Type (415) issues
        request.log?.info?.({ contentType: request.headers['content-type'], isMultipartAvailable: !!request.isMultipart, isMultipart: (request.isMultipart && request.isMultipart()) }, 'commentOnSale incoming');

        const { id } = request.params;
        const sale = await Sales.findById(id);
        if (!sale) return reply.code(404).send({ success: false, message: "Sale not found" });

        // permission check: only admin, owner sale, or customer of the order
        const user = request.user;
        if (!user) return reply.code(401).send({ success: false, message: "Unauthorized" });
        if (user.role !== "admin") {
            if (user.role === "sale") {
                if (!sale.createdBy || sale.createdBy.toString() !== user.id) return reply.code(403).send({ success: false, message: "Access denied" });
            } else if (user.role === "customer") {
                if (String(sale.mobile) !== String(user.mobile)) return reply.code(403).send({ success: false, message: "Access denied" });
            } else {
                return reply.code(403).send({ success: false, message: "Access denied" });
            }
        }

        let message = "";
        let reupload = false;
        const savedFiles = [];

        if (request.isMultipart && request.isMultipart()) {
            for await (const part of request.files()) {
                // field (no filename) or file
                if (!part.filename) {
                    const buf = await part.toBuffer();
                    const val = buf.toString();
                    if (part.fieldname === 'message') message = val;
                    if (part.fieldname === 'reuploadCdr') reupload = (val === 'yes' || val === 'true' || val === '1');
                    continue;
                }

                // save file to uploads/ directory
                const uploadsDir = path.join(process.cwd(), 'uploads');
                await fs.mkdir(uploadsDir, { recursive: true });
                const safe = `${Date.now()}-${part.filename.replace(/[^a-z0-9._-]/gi, "-")}`;
                const dest = path.join(uploadsDir, safe);
                await pipeline(part.file, createWriteStream(dest));
                savedFiles.push(safe);
            }
        } else {
            // fallback JSON body
            request.log?.info?.({ body: request.body }, 'commentOnSale fallback body');
            message = request.body?.message || "";
            const val = request.body?.reuploadCdr;
            reupload = (val === 'yes' || val === 'true' || val === true || val === true);

            // accept attachments provided as filenames in JSON
            if (Array.isArray(request.body?.attachments) && request.body.attachments.length) {
                // attachments are expected to be filenames already saved via /api/upload
                savedFiles.push(...request.body.attachments);
            }
        }

        // store message and attachments on sale
        if (message) sale.message = message;
        if (savedFiles.length) {
            sale.attachments = Array.isArray(sale.attachments) ? sale.attachments.concat(savedFiles) : savedFiles;
        }

        // debug log parsed values before saving
        request.log?.info?.({ saleId: sale._id?.toString(), message, reupload, savedFilesLength: savedFiles.length }, 'commentOnSale parsed values');

        // if reupload requested, mark flags and change order status and add to Graphic for download
        if (reupload) {
            sale.reuploadCDR = true;
            sale.orderStatus = "notApproved";

            if (savedFiles.length) {
                let graphic = await Graphic.findOne({ sales: sale._id });
                if (!graphic) {
                    graphic = await Graphic.create({ sales: sale._id, cdrs: [] });
                }
                for (const f of savedFiles) {
                    graphic.cdrs.push({ uploadCdr: f });
                }
                await graphic.save();
            }
        }

        await sale.save();

        // Notify graphic team to upload CDR when reupload is requested
        try {
            if (reupload) {
                await emitNotification("graphic", "🔁 Reupload Requested", `Please upload CDR for order \"${sale.designName}\".`, {
                    type: "warning",
                    orderId: sale._id,
                    orderName: sale.designName,
                    action: "uploadCDR"
                });
            }
        } catch (e) {
            request.log?.warn?.(`Failed to emit reupload notification to graphic: ${e.message}`);
        }

        // debug log after save
        request.log?.info?.({ saleId: sale._id?.toString(), orderStatus: sale.orderStatus, attachments: sale.attachments, reuploadCDR: sale.reuploadCDR }, 'commentOnSale saved values');

        return reply.code(200).send({ success: true, message: 'Comment saved', data: { savedFiles, reupload: !!reupload, orderStatus: sale.orderStatus, message: sale.message } });
    } catch (err) {
        request.log?.error?.(err);
        return reply.code(500).send({ success: false, message: err.message });
    }
};

export const deleteSale = async (request, reply) => {
    try {
        const { id } = request.params;
        const sale = await Sales.findById(id);
        if (!sale) return reply.code(404).send({ success: false, message: "Sale not found" });

        // delete any referenced local files
        await Promise.all([
            deleteLocalFile(sale.uploadZip),
            deleteLocalFile(sale.uploadExcel),
            deleteLocalFile(sale.cardPhoto),
            deleteLocalFile(sale.uploadPO),
        ]);

        // delete any graphics associated to this sale
        await Graphic.deleteMany({ sales: id });

        await sale.deleteOne();

        return reply.code(200).send({ success: true, message: "Sale and associated graphics deleted" });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

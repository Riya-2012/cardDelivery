import path from "path";
import fs from "fs/promises";
import Graphic from "../models/graphic.js";
import Sales from "../models/sales.js";
import { sendOrderEmailToVendor } from '../utils/emailService.js';
import { emitNotification, emitNotificationToUser } from "../utils/socket.js";

const isLocalFile = (file) => {
    if (!file) return false;
    return !/^https?:\/\//i.test(file);
};

const deleteLocalFile = async (filePath) => {
    try {
        if (!filePath) return;

        // If array of file descriptors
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

        // If JSON string (array)
        if (typeof filePath === 'string') {
            try {
                const parsed = JSON.parse(filePath);
                if (Array.isArray(parsed)) {
                    for (const item of parsed) {
                        const fname = (item?.filename || item?.name || String(item || "")).toString();
                        const folder = item?.folder || 'uploads';
                        if (!fname) continue;
                        if (!isLocalFile(fname)) continue;
                        const abs = path.isAbsolute(fname) ? fname : path.join(process.cwd(), folder, fname);
                        await fs.unlink(abs).catch(() => { });
                    }
                    return;
                }
            } catch (e) {
                // not JSON - fallthrough
            }
        }

        if (!isLocalFile(filePath)) return;
        const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), 'uploads', filePath);
        await fs.unlink(abs).catch(() => { });
    } catch (err) {
        // ignore
    }
};

export const createGraphic = async (request, reply) => {
    try {
        const { sales, uploadCdr, driveLink } = request.body;

        if (!sales || (!uploadCdr && !driveLink)) {
            return reply.code(400).send({ success: false, message: "sales (sale id) and at least one of uploadCdr or driveLink are required" });
        }

        // ensure sale exists
        const sale = await Sales.findById(sales);
        if (!sale) return reply.code(404).send({ success: false, message: "Associated sale not found" });

        // remember previous status to detect reupload flow
        const previousStatus = sale.orderStatus;

        // find existing graphic for this sale
        let graphic = await Graphic.findOne({ sales });
        if (graphic) {
            graphic.cdrs.push({ uploadCdr, driveLink: driveLink || null });
            await graphic.save();
        } else {
            graphic = await Graphic.create({ sales, cdrs: [{ uploadCdr, driveLink: driveLink || null }] });
        }

        // After CDR upload, update the sale status appropriately and send reply if this was a re-upload
        try {
            const saleCheck = await Sales.findById(sales);
            if (saleCheck) {
                if (saleCheck.orderStatus === 'notApproved') {
                    await Sales.findByIdAndUpdate(sales, { orderStatus: 'reuploadedcdr' });

                    // Emit notification about reupload
                    await emitNotification("admin", "🔄 CDR Reuploaded", `CDR for order "${saleCheck.designName}" has been reuploaded by graphic designer.`, {
                        type: "warning",
                        orderId: saleCheck._id,
                        orderName: saleCheck.designName,
                    });

                    // Notify the original order creator that CDR has been uploaded
                    try {
                        if (saleCheck.createdBy) {
                            await emitNotificationToUser(saleCheck.createdBy, "✅ CDR Uploaded", `CDR for your order \"${saleCheck.designName}\" has been uploaded.`, {
                                type: "success",
                                orderId: saleCheck._id,
                                orderName: saleCheck.designName,
                            });
                        }
                    } catch (e) {
                        console.warn('Failed to notify order creator about reupload:', e.message);
                    }

                    // send threaded reply email to vendor notifying about reupload
                    (async () => {
                        try {
                            await sale.populate('vendor');
                            const originalComm = (sale.emailCommunications || []).find(c => c.emailType === 'system') || (sale.emailCommunications || [])[0] || null;
                            const attachments = [];
                            if (uploadCdr) attachments.push(uploadCdr);
                            // send reply (isReply=true) — include graphic data so drive link and attachments are handled
                            await sendOrderEmailToVendor(sale, sale.vendor, true, originalComm, null, 'CDR reuploaded by Graphic Designer', attachments, await Graphic.findOne({ sales }));
                        } catch (e) {
                            console.warn('Failed to send reupload email:', e.message);
                        }
                    })();

                } else {
                    await Sales.findByIdAndUpdate(sales, { orderStatus: 'cdrsubmitted' });

                    // Emit notification to admin that CDR has been submitted
                    await emitNotification("admin", "✅ CDR Submitted", `CDR for order "${saleCheck.designName}" has been submitted. Please review and select a vendor.`, {
                        type: "success",
                        orderId: saleCheck._id,
                        orderName: saleCheck.designName,
                        action: "selectVendor"
                    });
                }
            }
        } catch (err) {
            // log but don't fail the graphic creation
            console.warn("Failed to update sale status after graphic creation:", err.message);
        }

        return reply.code(201).send({ success: true, message: "Graphic created/updated", data: graphic });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const getAllGraphics = async (request, reply) => {
    try {
        const { type } = request.query; // 'pending', 'submitted', or undefined for all

        let salesQuery = {};
        let uiStatusLabel = null;

        if (type === 'pending') {
            // Pending list: orders with status 'ordergenerated' or 'notApproved'
            salesQuery = { orderStatus: { $in: ["ordergenerated", "notApproved"] } };
            uiStatusLabel = "pending";
        } else if (type === 'submitted') {
            // Submitted list: include orders with explicit 'cdrsubmitted' status OR orders that have an associated graphic with at least one CDR
            const salesWithGraphics = await Graphic.distinct('sales', { 'cdrs.0': { $exists: true } });
            salesQuery = { $or: [{ orderStatus: "cdrsubmitted" }, { _id: { $in: salesWithGraphics } }] };
            uiStatusLabel = "submitted";
        }

        // Get sales based on query
        const sales = await Sales.find(salesQuery).populate('createdBy', 'firstName lastName role mobile').populate('vendor', 'vendorName');

        // For each sale, get associated graphic
        const list = await Promise.all(
            sales.map(async (sale) => {
                const graphic = await Graphic.findOne({ sales: sale._id });
                const saleObj = sale.toObject();

                // Add graphic data to sale
                saleObj.graphic = graphic;

                // Add UI status label
                if (uiStatusLabel === 'pending') {
                    saleObj.uiStatus = sale.orderStatus === "notApproved" ? "Re-Upload CDR" : "Upload Pending";
                } else if (uiStatusLabel === 'submitted') {
                    // Keep more specific label when available (e.g., 'reuploadedcdr')
                    saleObj.uiStatus = sale.orderStatus === 'reuploadedcdr' ? 'Reuploaded CDR' : 'Submitted';
                }

                return saleObj;
            })
        );

        return reply.code(200).send({ success: true, count: list.length, data: list });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const getGraphic = async (request, reply) => {
    try {
        const { id } = request.params;
        const graphic = await Graphic.findById(id).populate("sales");
        if (!graphic) return reply.code(404).send({ success: false, message: "Graphic not found" });
        return reply.code(200).send({ success: true, data: graphic });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const updateGraphic = async (request, reply) => {
    try {
        const { id } = request.params;
        const payload = request.body;

        const graphic = await Graphic.findById(id);
        if (!graphic) return reply.code(404).send({ success: false, message: "Graphic not found" });

        // fetch sale status before modifications to detect reupload
        let saleBefore = null;
        try {
            saleBefore = await Sales.findById(graphic.sales);
        } catch (e) {
            // ignore
        }

        // Replace a specific cdr subdoc if cdrId provided
        if (payload.cdrId && (payload.uploadCdr || payload.driveLink)) {
            const sub = graphic.cdrs.id(payload.cdrId);
            if (!sub) return reply.code(404).send({ success: false, message: "CDR not found" });
            // if replacing uploaded file, delete old local file
            if (payload.uploadCdr && sub.uploadCdr && sub.uploadCdr !== payload.uploadCdr) {
                await deleteLocalFile(sub.uploadCdr);
                sub.uploadCdr = payload.uploadCdr;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'driveLink')) {
                sub.driveLink = payload.driveLink || null;
            }
            sub.createdAt = new Date();
            await graphic.save();
        } else if (payload.uploadCdr || Object.prototype.hasOwnProperty.call(payload, 'driveLink')) {
            // append new cdr (and optional driveLink) if uploadCdr provided or driveLink provided
            graphic.cdrs.push({ uploadCdr: payload.uploadCdr, driveLink: payload.driveLink || null });
            await graphic.save();
        } else {
            // other fields update (none expected at the moment)
            Object.assign(graphic, payload);
            await graphic.save();
        }

        // After update, update the sale status appropriately and send threaded reply if this was a re-upload
        try {
            const saleCheck = await Sales.findById(graphic.sales);
            if (saleCheck) {
                if (saleCheck.orderStatus === 'notApproved') {
                    await Sales.findByIdAndUpdate(graphic.sales, { orderStatus: 'reuploadedcdr' });

                    // Notify the original order creator that CDR has been uploaded
                    try {
                        if (saleCheck.createdBy) {
                            await emitNotificationToUser(saleCheck.createdBy, "✅ CDR Uploaded", `CDR for your order \"${saleCheck.designName}\" has been uploaded.`, {
                                type: "success",
                                orderId: saleCheck._id,
                                orderName: saleCheck.designName,
                            });
                        }
                    } catch (e) {
                        console.warn('Failed to notify order creator about reupload (update):', e.message);
                    }

                    // send threaded reply email notifying vendor about reupload
                    (async () => {
                        try {
                            await saleCheck.populate('vendor');
                            const originalComm = (saleCheck.emailCommunications || []).find(c => c.emailType === 'system') || (saleCheck.emailCommunications || [])[0] || null;
                            const attachments = [];
                            if (payload.uploadCdr) attachments.push(payload.uploadCdr);
                            // If replacing subdoc, try to include the new filename
                            if (payload.cdrId && payload.uploadCdr) attachments.push(payload.uploadCdr);
                            // include latest graphic data
                            const freshGraphic = await Graphic.findById(graphic._id);
                            await sendOrderEmailToVendor(saleCheck, saleCheck.vendor, true, originalComm, null, 'CDR reuploaded by user', attachments, freshGraphic);
                        } catch (e) {
                            console.warn('Failed to send reupload email (update):', e.message);
                        }
                    })();

                } else {
                    await Sales.findByIdAndUpdate(graphic.sales, { orderStatus: 'cdrsubmitted' });
                }
            }
        } catch (err) {
            console.warn("Failed to update sale status after graphic update:", err.message);
        }

        return reply.code(200).send({ success: true, message: "Graphic updated", data: graphic });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

export const deleteGraphic = async (request, reply) => {
    try {
        const { id } = request.params;
        const graphic = await Graphic.findById(id);
        if (!graphic) return reply.code(404).send({ success: false, message: "Graphic not found" });

        // delete all referenced local files
        await Promise.all((graphic.cdrs || []).map(c => deleteLocalFile(c.uploadCdr)));

        await graphic.deleteOne();

        return reply.code(200).send({ success: true, message: "Graphic deleted" });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

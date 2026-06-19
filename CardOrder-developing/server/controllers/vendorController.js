import Vendor from "../models/vendorReg.js";
import VendorPrice from "../models/vendorPr.js";

/* =========================
   REGISTER VENDOR (ADMIN)
========================= */
export const registerVendor = async (request, reply) => {
    try {
        const { vendorName, dealingCompany, email, mobile, poSubmissionRequired, ccEmails, ccEmail } = request.body;

        if (!vendorName || !dealingCompany || !email || (mobile === undefined || mobile === null || mobile === "")) {
            return reply.code(400).send({ success: false, message: "vendorName, dealingCompany, email and mobile are required" });
        }

        // normalize mobile to Number for search
        const mobileNum = Number(mobile);

        // check existing by email or mobile
        const existing = await Vendor.findOne({ $or: [{ email }, { mobile: mobileNum }] });
        if (existing) {
            return reply.code(409).send({ success: false, message: "Vendor already exists with this email/mobile" });
        }

        // normalize ccEmails: accept either array (preferred) or single ccEmail for backwards compatibility
        const ccEmailsArr = Array.isArray(ccEmails)
            ? ccEmails.filter(Boolean)
            : (ccEmail ? [ccEmail] : []);

        const vendor = await Vendor.create({ vendorName, dealingCompany, email, mobile: mobileNum, poSubmissionRequired: !!poSubmissionRequired, ccEmails: ccEmailsArr.length ? ccEmailsArr : [] });

        return reply.code(201).send({ success: true, message: "Vendor registered", data: { id: vendor._id, vendorName: vendor.vendorName } });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   GET VENDORS (ADMIN)
   - supports ?search=&page=&limit=
========================= */
export const getVendors = async (request, reply) => {
    try {
        const { search = "", page = 1, limit = 10 } = request.query;
        const q = {};
        if (search) {
            q.$or = [
                { vendorName: { $regex: search, $options: "i" } },
                { dealingCompany: { $regex: search, $options: "i" } },
                { email: { $regex: search, $options: "i" } },
                { mobile: { $regex: search, $options: "i" } },
            ];
        }

        const skip = (Number(page) - 1) * Number(limit);
        const [count, vendors] = await Promise.all([
            Vendor.countDocuments(q),
            Vendor.find(q).skip(skip).limit(Number(limit)).sort({ createdAt: -1 }),
        ]);

        return reply.code(200).send({ success: true, count, page: Number(page), data: vendors });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   GET PRICING FOR A VENDOR (ADMIN)
========================= */
export const getVendorPricing = async (request, reply) => {
    try {
        const { id } = request.params;
        const vendor = await Vendor.findById(id);
        if (!vendor) return reply.code(404).send({ success: false, message: "Vendor not found" });

        const pricing = await VendorPrice.find({ vendor: id }).sort({ quantityFrom: 1 });
        return reply.code(200).send({ success: true, data: pricing });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   GET SINGLE VENDOR (ADMIN)
========================= */
export const getVendor = async (request, reply) => {
    try {
        const { id } = request.params;
        const vendor = await Vendor.findById(id);
        if (!vendor) return reply.code(404).send({ success: false, message: "Vendor not found" });

        return reply.code(200).send({ success: true, data: vendor });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   ADD PRICING FOR A VENDOR (ADMIN)
========================= */
export const addPricing = async (request, reply) => {
    try {
        const { id } = request.params; // vendor id
        const { cardType, dataType, quantityFrom, quantityTo, price, notes } = request.body;

        if (!cardType || !dataType || quantityFrom == null || quantityTo == null || price == null) {
            return reply.code(400).send({ success: false, message: "cardType, dataType, quantityFrom, quantityTo and price are required" });
        }

        if (Number(quantityFrom) > Number(quantityTo)) {
            return reply.code(400).send({ success: false, message: "quantityFrom cannot be greater than quantityTo" });
        }

        const vendor = await Vendor.findById(id);
        if (!vendor) return reply.code(404).send({ success: false, message: "Vendor not found" });

        const vp = await VendorPrice.create({ cardType, dataType, quantityFrom, quantityTo, price, vendor: id, notes });

        return reply.code(201).send({ success: true, message: "Pricing added", data: vp });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   UPDATE PRICING (ADMIN)
========================= */
export const updatePricing = async (request, reply) => {
    try {
        const { pricingId } = request.params;
        const updates = (({ cardType, dataType, quantityFrom, quantityTo, price, notes }) => ({ cardType, dataType, quantityFrom, quantityTo, price, notes }))(request.body);
        // remove undefined
        Object.keys(updates).forEach((k) => updates[k] === undefined && delete updates[k]);

        if (updates.quantityFrom && updates.quantityTo && Number(updates.quantityFrom) > Number(updates.quantityTo)) {
            return reply.code(400).send({ success: false, message: "quantityFrom cannot be greater than quantityTo" });
        }

        const pricing = await VendorPrice.findByIdAndUpdate(pricingId, updates, { new: true });
        if (!pricing) return reply.code(404).send({ success: false, message: "Pricing not found" });

        return reply.code(200).send({ success: true, message: "Pricing updated", data: pricing });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   DELETE PRICING (ADMIN)
========================= */
export const deletePricing = async (request, reply) => {
    try {
        const { pricingId } = request.params;
        const pricing = await VendorPrice.findById(pricingId);
        if (!pricing) return reply.code(404).send({ success: false, message: "Pricing not found" });
        await pricing.remove();
        return reply.code(200).send({ success: true, message: "Pricing deleted" });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};
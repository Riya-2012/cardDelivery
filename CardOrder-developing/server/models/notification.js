import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    type: {
        type: String,
        enum: ["success", "error", "warning", "info"],
        default: "info"
    },
    orderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Sales"
    },
    orderName: {
        type: String,
        trim: true
    },
    action: {
        type: String,
        trim: true
        // uploadCDR, selectVendor, uploadPO, viewAttachments, etc.
    },
    details: {
        type: String,
        trim: true
    },
    attachmentCount: {
        type: Number,
        default: 0
    },
    read: {
        type: Boolean,
        default: false
    },
    readAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    expiresAt: {
        type: Date,
        default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days default
    }
}, { timestamps: true });

// Auto-delete notification 30 days after creation
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Notification = mongoose.model("Notification", notificationSchema);
export default Notification;

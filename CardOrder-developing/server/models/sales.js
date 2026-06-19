import mongoose from "mongoose";

const salesSchema = new mongoose.Schema({

    designName: {
        type: String,
        required: true,
        trim: true,
        minlength: 3
    },
    dataType: {
        type: String,
        enum: ["Fixed", "Variable"],
        required: true
    },
    uploadZip: {
        type: String
        // filename of uploaded zip (if provided)
    },

    uploadExcel: {
        type: mongoose.Schema.Types.Mixed,
        // can be either a single filename string (when only one excel uploaded)
        // or an array of { originalName, filename, folder } objects (when multiple files)
    },

    cardPhoto: {
        type: String,
        required: true
    },
    cardType: {
        type: String,
        enum: ["PVC", "Maifair1k", "Proximity", "UHF", "NFC213", "NFC216", "Maifair4k", "Others"],
        required: true
    },
    customCardType: {
        type: String,
        trim: true
        // Used when cardType is "Others"
    },
    finishing: {
        type: String,
        enum: ["Matte", "Gloss"],
        required: true
    },
    quantity: {
        type: Number,
        required: true
    },
    modeOfCourier: {
        type: String,
        enum: ["Urgent", "BY Air", "BY Road", "By Train"],
        required: true
    },
    from: {
        type: String,
        enum: ["INFOSWARE PVT LTD", "THINKBOTIC TECHNOLOGY PVT LTD"],
        required: true
    },
    to: {
        type: String,
        required: true
    },
    pinCode: {
        type: Number,
        required: true
    },
    mobile: {
        type: Number,
        required: true
    },
    orderStatus: {
        type: String,
        enum: ["ordergenerated", "cdrsubmitted", "mailsent", "approvalpending", "approvalDone", "notApproved", "reuploadedcdr", "cardReady", "cardDispatched", "cardDelivered", "poPending", "submitted", "recieved"],
        default: "ordergenerated"
    },
    reuploadCDR: {
        type: Boolean,
        default: false
    },

    uploadPO: {
        type: String
        // optional - uploadPO will not be provided from Add form
    },

    // Email communications thread
    emailCommunications: [{
        fromEmail: {
            type: String,
            required: true
        },
        toEmail: {
            type: String,
            required: true
        },
        message: {
            type: String,
            required: true
        },
        subject: {
            type: String
        },
        attachments: {
            type: [String],
            default: []
        },
        emailThreadId: {
            type: String,
            index: true
        },
        messageId: {
            type: String
        },
        emailType: {
            type: String,
            enum: ["system", "vendor_reply", "admin_reply"],
            required: true
        },
        approvalStatus: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending"
        },
        approvedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        approvedAt: {
            type: Date
        },
        rejectionReason: {
            type: String
        }
    }],

    vendor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Vendor",
        index: true
    },
    vendorPricing: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "VendorPrice",
        index: true
    },
    inputPrice: {
        type: Number
    },
    notes: {
        type: String,
        trim: true
        // Notes added when selecting vendor/pricing
    },
    originalSale: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Sales",
        index: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        index: true
    },
    dispatchFile: {
        type: String
        // Single PDF or image file for card dispatch
    }
}, { timestamps: true });

const Sales = mongoose.model("Sales", salesSchema);
export default Sales;
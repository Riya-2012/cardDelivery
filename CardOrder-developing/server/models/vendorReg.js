import mongoose from 'mongoose';

const vendorSchema = new mongoose.Schema({

    vendorName: {
        type: String,
        required: true,
        trim: true,
        minlength: 3
    },
    dealingCompany: {
        type: String,
        enum: ["infosware", "thinkbotic"],
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, "Please use a valid email address"],
    },
    mobile: {
        type: Number,
        required: true,
        unique: true,
        match: [/^[6-9]\d{9}$/, "Please use a valid mobile number"],
    },
    poSubmissionRequired: {
        type: Boolean,
        default: false
    }

    ,
    ccEmail: {
        type: String,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, "Please use a valid email address"],
        default: null
    }

    ,
    ccEmails: {
        type: [String],
        validate: {
            validator: function (arr) {
                if (!arr) return true;
                if (!Array.isArray(arr)) return false;
                if (arr.length > 4) return false;
                const re = /^\S+@\S+\.\S+$/;
                return arr.every(e => re.test(e));
            },
            message: "ccEmails must be an array of valid emails (max 4)"
        },
        default: []
    }

}, { timestamps: true });

const Vendor = mongoose.model("Vendor", vendorSchema);
export default Vendor;
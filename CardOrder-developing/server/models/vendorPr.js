import mongoose from 'mongoose';

const vendorPriceSchema = new mongoose.Schema({

    cardType: {
        type: String,
        enum: ["pvc", "maifair1k", "proximity", "uhf", "nfc213", "nfc216", "maifair4k", "others"],
        required: true
    },
    dataType: {
        type: String,
        enum: ["fixed", "variable"],
        required: true
    },
    quantityFrom: {
        type: Number,
        required: true
    },
    quantityTo: {
        type: Number,
        required: true
    },
    price: {
        type: Number,
        required: true
    },
    notes: {
        type: String,
        required: false
    },
    vendor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Vendor",
        required: true
    }
}, { timestamps: true });

const VendorPrice = mongoose.model("VendorPrice", vendorPriceSchema);
export default VendorPrice;
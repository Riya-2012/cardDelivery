import mongoose from "mongoose";

const graphicSchema = new mongoose.Schema({

    sales: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Sales",
        required: true,
        unique: true
    },

    cdrs: [{
        uploadCdr: { type: String, required: false, default: null },
        driveLink: { type: String, default: null },
        createdAt: { type: Date, default: Date.now }
    }]

}, { timestamps: true });

const Graphic = mongoose.model("Graphic", graphicSchema);
export default Graphic;
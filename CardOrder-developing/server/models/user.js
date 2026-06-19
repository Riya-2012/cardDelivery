import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema({
    firstName: {
        type: String,
        required: true,
        trim: true,
        minlength: 3
    },
    lastName: {
        type: String,
        required: true,
        trim: true,
        minlength: 3
    },
    mobile: {
        type: Number,
        required: true,
        unique: true,
        match: [/^[6-9]\d{9}$/, "Please use a valid mobile number"],
    },
    username: {
        type: String,
        required: true,
        trim: true,
        minlength: 3
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, "Please use a valid email address"],
    },
    role: {
        type: String,
        enum: ["sale", "account", "graphic", "customer", "admin"],
        default: "customer"
    },
    password: {
        type: String,
        required: true,
        minlength: 6,
        select: false // password by default fetch nahi hoga
    }
});

userSchema.pre("save", async function (next) {
    if (!this.isModified("password")) return next();
    this.password = await bcrypt.hash(this.password, 10);
});

const User = mongoose.model("User", userSchema);
export default User;


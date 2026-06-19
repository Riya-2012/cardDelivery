import User from "../models/user.js";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/jwt.js";

export const register = async (req, reply) => {
    try {
        const { firstName, lastName, username, email, password, mobile } = req.body;

        // Validation
        if (!firstName || !lastName || !username || !email || !password || !mobile) {
            return reply.code(400).send({
                success: false,
                message: "firstName, lastName, username, email, password and mobile are required",
            });
        }

        // Check existing user
        const existingUser = await User.findOne({ $or: [{ email }, { username }, { mobile }] });
        if (existingUser) {
            return reply.code(409).send({
                success: false,
                message: "User already exists with this email/username/mobile",
            });
        }

        // Create user
        const user = await User.create({
            firstName,
            lastName,
            username,
            email,
            password, // auto-hash via pre-save
            role: "customer", // default role
            mobile,
        });

        return reply.code(201).send({
            success: true,
            message: "User registered successfully",
            data: {
                id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                username: user.username,
                email: user.email,
                mobile: user.mobile,
                role: user.role,
            },
        });
    } catch (error) {
        return reply.code(500).send({
            success: false,
            message: error.message,
        });
    }
};

export const login = async (req, reply) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");
    if (!user) return reply.code(401).send({ message: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return reply.code(401).send({ message: "Invalid credentials" });

    const token = generateToken(user);

    reply
        .setCookie("token", token, {
            httpOnly: true,
            sameSite: "none",
            secure: true,
            path: "/",
        })
        .send({
            success: true,
            message: "Login successful",
            data: {
                id: user._id,
                name: user.name,
                username: user.username,
                email: user.email,
                role: user.role,
            },
        });
};

export const logout = async (req, reply) => {
    reply.clearCookie("token", { path: "/" }).send({ message: "Logged out" });
};

export const getMe = async (req, reply) => {
    try {
        // isAuth middleware attaches user { id, role } to request
        const userId = req.user.id;
        const user = await User.findById(userId).select("-password");
        if (!user) return reply.code(404).send({ message: "User not found" });

        reply.send({ success: true, data: user });
    } catch (err) {
        reply.code(500).send({ success: false, message: err.message });
    }
};

export const changePassword = async (req, reply) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const userId = req.user.id;

        const user = await User.findById(userId).select("+password");
        if (!user) return reply.code(404).send({ message: "User not found" });

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) return reply.code(400).send({ message: "Current password is incorrect" });

        user.password = newPassword; // Let pre-save hook hash it
        await user.save();

        reply.send({ success: true, message: "Password changed successfully" });
    } catch (err) {
        reply.code(500).send({ success: false, message: err.message });
    }
};

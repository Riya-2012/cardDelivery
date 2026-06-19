import User from "../models/user.js";

/* =========================
   GET ALL USERS (ADMIN)
========================= */
export const getAllUsers = async (request, reply) => {
    try {
        const users = await User.find().select("-password");

        return reply.code(200).send({
            success: true,
            count: users.length,
            message: "All users fetched successfully",
            data: users,
        });
    } catch (error) {
        return reply.code(500).send({
            success: false,
            message: error.message,
        });
    }
};

/* =========================
   GET SINGLE USER (ADMIN)
========================= */
export const getUser = async (request, reply) => {
    try {
        const { id } = request.params;

        const user = await User.findById(id).select("-password");

        if (!user) {
            return reply.code(404).send({
                success: false,
                message: "User not found",
            });
        }

        return reply.code(200).send({
            success: true,
            message: "User fetched successfully",
            data: user,
        });
    } catch (error) {
        return reply.code(500).send({
            success: false,
            message: "Invalid user id or server error",
        });
    }
};

/* =========================
   REGISTER USER (ADMIN)
========================= */
export const registerUser = async (request, reply) => {
    try {
        const { firstName, lastName, username, email, password, role, mobile } = request.body;

        // validation
        if (!firstName || !lastName || !username || !email || !password || !mobile) {
            return reply.code(400).send({
                success: false,
                message: "firstName, lastName, username, email, password and mobile are required",
            });
        }

        // check existing user (by email, username or mobile)
        const existingUser = await User.findOne({ $or: [{ email }, { username }, { mobile }] });
        if (existingUser) {
            return reply.code(409).send({
                success: false,
                message: "User already exists with this email/username/mobile",
            });
        }

        // create user
        const user = await User.create({
            firstName,
            lastName,
            username,
            email,
            password, // 🔐 auto-hash (pre-save)
            role: role || "customer",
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

/* =========================
   UPDATE USER (ADMIN)
========================= */
export const updateUser = async (request, reply) => {
    try {
        const { id } = request.params;
        const updates = (({ firstName, lastName, username, email, mobile, role }) => ({ firstName, lastName, username, email, mobile, role }))(request.body);

        // remove undefined fields
        Object.keys(updates).forEach((k) => updates[k] === undefined && delete updates[k]);

        if (Object.keys(updates).length === 0) {
            return reply.code(400).send({ success: false, message: "No fields to update" });
        }

        // check uniqueness conflicts
        if (updates.email || updates.username || updates.mobile) {
            const conflict = await User.findOne({
                $or: [
                    updates.email ? { email: updates.email } : null,
                    updates.username ? { username: updates.username } : null,
                    updates.mobile ? { mobile: updates.mobile } : null,
                ].filter(Boolean),
                _id: { $ne: id },
            });
            
            if (conflict) {
                return reply.code(409).send({ success: false, message: "Email/username/mobile already in use" });
            }
        }

        const user = await User.findByIdAndUpdate(id, updates, { new: true }).select("-password");
        if (!user) {
            return reply.code(404).send({ success: false, message: "User not found" });
        }

        return reply.code(200).send({ success: true, message: "User updated", data: user });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

/* =========================
   DELETE USER (ADMIN)
========================= */
export const deleteUser = async (request, reply) => {
    try {
        const { id } = request.params;
        const requesterId = request.user?.id;

        if (!id) {
            return reply.code(400).send({ success: false, message: "User id required" });
        }

        if (requesterId && requesterId === id) {
            return reply.code(400).send({ success: false, message: "Cannot delete yourself" });
        }

        const user = await User.findById(id);
        if (!user) {
            return reply.code(404).send({ success: false, message: "User not found" });
        }

        // Prevent deleting last admin
        if (user.role === "admin") {
            const admins = await User.countDocuments({ role: "admin" });
            if (admins <= 1) {
                return reply.code(400).send({ success: false, message: "Cannot delete the last admin" });
            }
        }

        await user.remove();

        return reply.code(200).send({ success: true, message: "User deleted" });
    } catch (error) {
        return reply.code(500).send({ success: false, message: error.message });
    }
};

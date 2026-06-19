import { verifyToken } from "../utils/jwt.js";
import User from "../models/user.js";

export const isAuth = async (request, reply) => {
  try {
    // Try to get token from cookies first, then from Authorization header
    let token = request.cookies.token;

    if (!token) {
      // Check Authorization header (Bearer token)
      const authHeader = request.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7); // Remove "Bearer " prefix
      }
    }

    if (!token) {
      return reply.code(401).send({ message: "Unauthorized" });
    }

    const decoded = verifyToken(token);
    // enrich with user details (mobile, role) to allow owner-based checks
    const user = await User.findById(decoded.id).select("role mobile firstName lastName email");
    if (!user) return reply.code(401).send({ message: "Unauthorized" });

    request.user = { id: user._id.toString(), role: user.role, mobile: user.mobile };
  } catch (error) {
    return reply.code(401).send({ message: "Invalid or expired token" });
  }
};

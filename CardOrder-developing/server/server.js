import dotenv from "dotenv";
dotenv.config();

import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";

import connectDb from "./utils/db.js";
import userRoute from "./routes/userRoute.js";
import authRoute from "./routes/authRoute.js";
import graphicRoute from "./routes/graphicRoute.js";
import salesRoute from "./routes/salesRoute.js";
import vendorRoute from "./routes/vendorRoute.js";
import emailRoute from "./routes/emailRoute.js";
import notificationRoute from "./routes/notificationRoute.js";

import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";

import path from "path";
import { fileURLToPath } from "url";
import { initializeSocket } from "./utils/socket.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fastify = Fastify({ logger: true, bodyLimit: 50 * 1024 * 1024 }); // 50MB body limit to allow larger file payloads

// Initialize Socket.io
initializeSocket(fastify);

fastify.register(cors, {
    origin: "http://localhost:3000",
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    // allow common headers used in requests
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
});

fastify.register(cookie);

// Register multipart for file uploads (must be registered before any routes that accept multipart)
fastify.register(multipart);

// Health check endpoint
fastify.get("/", async (request, reply) => {
    return { message: "API is running successfully 🚀" };
});
// API endpoints for authentication and user management

fastify.register(authRoute, { prefix: "/api/auth" });
fastify.register(userRoute, { prefix: "/api" });

// API endpoints for graphics, sales and vendors
fastify.register(graphicRoute, { prefix: "/api/graphic" });
fastify.register(salesRoute, { prefix: "/api/sales" });
fastify.register(vendorRoute, { prefix: "/api" });
fastify.register(emailRoute, { prefix: "/api/email" });
fastify.register(notificationRoute, { prefix: "/api" });

// file upload endpoint - saves files to ./uploads and returns filenames
import uploadRoute from "./routes/uploadRoute.js";
fastify.register(uploadRoute, { prefix: "/api/upload" });

fastify.register(fastifyStatic, {
    root: path.join(__dirname, "uploads"),
    prefix: "/uploads/", // optional: default '/'
});

const start = async () => {
    try {
        console.log("MONGO URI:", process.env.MONGODB_URI);

        await connectDb();

        const PORT = process.env.PORT || 8000;
        await fastify.listen({ port: PORT, host: "0.0.0.0" });

        console.log(`Server running on http://localhost:${PORT}`);

        // Start email receiver worker asynchronously after server is listening
        if (process.env.IMAP_USER && process.env.IMAP_PASS) {
            setImmediate(async () => {
                try {
                    const EmailReceiver = (await import('./utils/emailReceiver.js')).default;
                    const emailReceiver = new EmailReceiver();
                    emailReceiver.startMonitoring(1); // Check every 1 minute
                    console.log('Email receiver worker started');
                } catch (err) {
                    console.error('Error starting email receiver:', err);
                }
            });
        } else {
            console.log('Email receiver not started - IMAP credentials not configured');
        }
    } catch (err) {
        fastify.log.error(err);
        process.exit(1);
    }
};

start();

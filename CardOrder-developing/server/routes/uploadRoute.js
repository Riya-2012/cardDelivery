import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";

export default async function uploadRoute(fastify) {
    fastify.post("/", async function (request, reply) {
        const contentType = request.headers && request.headers['content-type'] ? request.headers['content-type'] : '';
        request.log.info({ contentType }, 'Upload received');

        if (!request.isMultipart || !request.isMultipart()) {
            request.log.info({ headers: request.headers }, 'Upload headers (not multipart)');
            return reply.code(415).send({ success: false, message: `Expected multipart/form-data; received: ${contentType || 'none'}` });
        }

        const savedFiles = [];
        try {
            // ensure uploads folder exists
            const uploadsDir = path.join(process.cwd(), 'uploads');
            if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

            // request.files() returns an async iterator of file parts
            for await (const part of request.files()) {
                // sanitize filename somewhat
                const original = part.filename || "file";
                const safe = `${Date.now()}-${original.replace(/[^a-z0-9._-]/gi, "-")}`;
                const dest = path.join(uploadsDir, safe);
                await pipeline(part.file, fs.createWriteStream(dest));
                savedFiles.push({ fieldname: part.fieldname, filename: safe, originalName: original, folder: 'uploads' });
            }

            return reply.code(201).send({ success: true, files: savedFiles });
        } catch (err) {
            request.log.error(err);
            return reply.code(500).send({ success: false, message: "Failed to save uploaded files" });
        }
    });
}

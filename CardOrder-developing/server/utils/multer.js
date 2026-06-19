import multer from "multer";
import path from "path";

const storage = multer.diskStorage({
    destination: "uploads/",
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `${Date.now()}-${file.fieldname}${ext}`);
    }
});

export const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {

        const allowedExt = /jpeg|jpg|png|gif|pdf|xls|xlsx|cdr/;
        const extname = allowedExt.test(
            path.extname(file.originalname).toLowerCase()
        );

        const allowedMime = [
            "image/jpeg",
            "image/png",
            "image/gif",
            "application/pdf",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/cdr",
            "application/x-cdr"
        ];

        if (extname && allowedMime.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Invalid file type"));
        }
    },
    limits: {
        fileSize: 25 * 1024 * 1024 // 25MB
    }
});

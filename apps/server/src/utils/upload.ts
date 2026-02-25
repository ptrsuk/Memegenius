import multer from "multer";
import { join, dirname } from "path";
import { mkdirSync } from "fs";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ensure uploads directory exists
const uploadsPath = env.uploadsPath.startsWith("/") || env.uploadsPath.match(/^[A-Z]:/i)
  ? env.uploadsPath
  : join(process.cwd(), env.uploadsPath, "memes");

try {
  mkdirSync(uploadsPath, { recursive: true });
} catch (error) {
  // directory might already exist, that's fine
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsPath);
  },
  filename: (_req, file, cb) => {
    // generate unique filename: timestamp-random-originalname
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = file.originalname.split(".").pop();
    cb(null, `meme-${uniqueSuffix}.${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10mb max
  },
  fileFilter: (_req, file, cb) => {
    // only allow specific image types
    const allowed =
      file.mimetype === "image/png" ||
      file.mimetype === "image/jpeg" ||
      file.mimetype === "image/gif" ||
      file.mimetype === "image/webp";
    if (allowed) {
      cb(null, true);
    } else {
      cb(new Error("Only PNG, JPEG, GIF, or WEBP image files are allowed"));
    }
  },
});

export const getUploadsPath = () => uploadsPath;
export const getUploadsUrl = (filename: string) => `/uploads/memes/${filename}`;


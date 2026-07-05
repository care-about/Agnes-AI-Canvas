import { Router } from "express";
import multer from "multer";
import { randomUUID } from "crypto";
import { fileToBase64DataUri } from "../agnes";

const router = Router();

const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Invalid file type: ${file.mimetype}. Only PNG, JPG and WEBP are allowed.`
        )
      );
    }
  },
});

// POST /api/upload
router.post("/", upload.single("file"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded." });
    return;
  }

  const dataUri = fileToBase64DataUri(req.file.buffer, req.file.mimetype);
  const id = randomUUID();

  res.json({
    id,
    name: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    dataUri,
  });
});

export default router;

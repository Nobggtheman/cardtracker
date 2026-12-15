// Photo uploads shared by cards and boxes.
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { UPLOAD_DIR } from './paths.js';

// Handles the optional "photo" field in card and box forms: saves it to
// UPLOAD_DIR under a unique name (timestamp + random number + original extension).
export const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  // Silently drop anything that isn't an image.
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('image/')),
});

// Deletes an uploaded photo file. Does nothing if there's no filename or the file is already gone.
export async function removePhoto(filename) {
  if (filename) await fs.rm(path.join(UPLOAD_DIR, path.basename(filename)), { force: true });
}

// Adds the URL the browser can load a row's photo from.
export const withPhotoUrl = ({ photo_path, ...row }) => ({ ...row, photo_path, photo_url: photo_path ? `/uploads/${photo_path}` : null });

import multer from 'multer';
import { config } from '../config/defaults.js';

const storage = multer.memoryStorage();

export const chartUploadMiddleware = multer({
  storage,
  limits: { fileSize: config.uploadMaxSizeBytes, files: 80 },
  fileFilter: (_req, file, cb) => {
    const okMime = /^image\/(png|jpeg|jpg|webp)$/i.test(file.mimetype);
    const okExt = /\.(png|jpe?g|webp)$/i.test(file.originalname);
    if (okMime || okExt) {
      cb(null, true);
    } else {
      cb(new Error('Only chart images (.png, .jpg, .jpeg, .webp) are allowed'));
    }
  },
});

import multer from 'multer';
import { SYSTEM_CONFIG } from '../config/systemConfig.js';
import { validateUploadedFileType } from '../utils/validators.js';
import { AppError } from './errorHandler.js';

/**
 * Uses in-memory storage ONLY so files are never written to the backend's local disk.
 * Buffers are streamed straight to Supabase Storage.
 */
export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SYSTEM_CONFIG.STORAGE_QUOTA_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const check = validateUploadedFileType(file);
    if (!check.valid) {
      return cb(new AppError(400, check.message));
    }
    return cb(null, true);
  },
}).single('file');

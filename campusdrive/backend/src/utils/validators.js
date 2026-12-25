import path from 'node:path';
import crypto from 'node:crypto';
import { SYSTEM_CONFIG } from '../config/systemConfig.js';

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.trim()
    )
  );
}

export function sanitizeFileName(originalName) {
  const baseName = path.basename(String(originalName || '')).trim();
  // Remove control characters and path-like characters while keeping readable filename
  return baseName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

export function validateUploadedFileType(file) {
  if (!file) {
    return { valid: false, message: 'No file was provided.' };
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeType = (file.mimetype || '').toLowerCase();

  const allowedTypeInfo = SYSTEM_CONFIG.ALLOWED_FILE_TYPES[mimeType];
  const extAllowed = SYSTEM_CONFIG.ALLOWED_EXTENSIONS.includes(ext);

  if (!allowedTypeInfo || !extAllowed || !allowedTypeInfo.extensions.includes(ext)) {
    return {
      valid: false,
      message: `Unsupported file type. Allowed types are: ${SYSTEM_CONFIG.ALLOWED_TYPE_LABELS.join(', ')}.`,
    };
  }

  return { valid: true, ext, mimeType, label: allowedTypeInfo.label };
}

export function generateInviteCode() {
  // Easy-to-read uppercase 8-character invitation code
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function generateShareToken() {
  return crypto.randomBytes(24).toString('hex');
}

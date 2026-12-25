import { SYSTEM_CONFIG } from '../config/systemConfig.js';

export function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (value === 0) return '0 B';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(2)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

export function getFileTypeLabel(mimeType, fileName = '') {
  const info = SYSTEM_CONFIG.ALLOWED_FILE_TYPES[(mimeType || '').toLowerCase()];
  if (info) return info.label;

  const upperExt = fileName.split('.').pop()?.toUpperCase();
  if (upperExt === 'JPEG') return 'JPG';
  return upperExt || 'FILE';
}

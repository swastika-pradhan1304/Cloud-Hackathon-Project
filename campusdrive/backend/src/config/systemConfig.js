/**
 * Central System Configuration for CampusDrive.
 * All core limits, quotas, expiry rules, and file restrictions live here.
 */

export const SYSTEM_CONFIG = Object.freeze({
  // 15 MB per tenant (15 * 1024 * 1024 bytes)
  STORAGE_QUOTA_MB: 15,
  STORAGE_QUOTA_BYTES: 15 * 1024 * 1024,

  // Shareable download links expire automatically after 10 minutes
  SHARE_LINK_EXPIRY_MINUTES: 10,

  // Keep only the latest 3 versions of each file
  MAX_FILE_VERSIONS: 3,

  // Allowed file types: PDF, PNG, JPG, DOCX
  ALLOWED_FILE_TYPES: Object.freeze({
    'application/pdf': {
      label: 'PDF',
      extensions: ['.pdf'],
    },
    'image/png': {
      label: 'PNG',
      extensions: ['.png'],
    },
    'image/jpeg': {
      label: 'JPG',
      extensions: ['.jpg', '.jpeg'],
    },
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
      label: 'DOCX',
      extensions: ['.docx'],
    },
  }),

  ALLOWED_EXTENSIONS: Object.freeze(['.pdf', '.png', '.jpg', '.jpeg', '.docx']),
  ALLOWED_TYPE_LABELS: Object.freeze(['PDF', 'PNG', 'JPG', 'DOCX']),
});

export class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  // Handle Multer errors cleanly
  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: 'File exceeds the maximum allowed upload size of 15 MB.',
      });
    }
    return res.status(400).json({
      success: false,
      error: err.message || 'File upload failed.',
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'An internal server error occurred.'
      : err.message || 'An unexpected error occurred.';

  if (statusCode >= 500) {
    console.error('[CampusDrive API Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    error: message,
  });
}

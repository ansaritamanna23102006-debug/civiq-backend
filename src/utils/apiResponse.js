export class ApiError extends Error {
  constructor(statusCode, message, extras = {}) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = extras.details || null;
  }
}

export function sendSuccess(res, data = {}, message = "API is running", statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    timestamp: new Date().toISOString(),
  });
}

export function sendError(res, message = "Internal server error", statusCode = 500, extras = {}) {
  return res.status(statusCode).json({
    success: false,
    message,
    ...extras,
    timestamp: new Date().toISOString(),
  });
}

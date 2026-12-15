import env from "../config/env.js";
import { sendError } from "../utils/apiResponse.js";
import logger from "../utils/logger.js";

export default function errorMiddleware(err, req, res, _next) {
  const isProd = env.nodeEnv === "production";
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";
  const extras = {};

  if (err.message === "Origin not allowed by CORS") {
    statusCode = 403;
  } else if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON payload";
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";
    extras.details = Object.values(err.errors).map((item) => item.message);
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "Resource already exists";
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Invalid or expired authentication token";
  } else if (err.details) {
    extras.details = err.details;
  }

  if (statusCode >= 500 && isProd) {
    message = "Internal server error";
  }

  logger.error(message, {
    requestId: req.id || undefined,
    statusCode,
    path: req.originalUrl,
    ...(isProd ? {} : { stack: err.stack }),
  });

  return sendError(res, message, statusCode, extras);
}

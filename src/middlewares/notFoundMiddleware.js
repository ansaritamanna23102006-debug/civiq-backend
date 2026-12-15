import { sendError } from "../utils/apiResponse.js";

export default function notFoundMiddleware(req, res) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

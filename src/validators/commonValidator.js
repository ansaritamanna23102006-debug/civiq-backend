import { URL } from "node:url";
import mongoose from "mongoose";
import { ApiError } from "../utils/apiResponse.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSafeHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateObjectIdParam(paramName = "id") {
  return (req, _res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(new ApiError(400, `Invalid ${paramName}`));
    }
    return next();
  };
}

export function validateSlugParam(req, _res, next) {
  const { slug } = req.params;
  if (typeof slug !== "string" || slug.length > 220 || !SLUG_RE.test(slug.toLowerCase())) {
    return next(new ApiError(400, "Invalid slug parameter"));
  }
  req.params.slug = slug.toLowerCase();
  return next();
}

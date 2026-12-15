import { URL } from "node:url";
import mongoose from "mongoose";
import { NEWS_REGIONS, VERIFICATION_STATUSES } from "../models/News.js";
import { ApiError } from "../utils/apiResponse.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_SORT_BY = new Set(["publishedAt", "createdAt", "title"]);
const ALLOWED_SORT_ORDER = new Set(["asc", "desc"]);

const FORBIDDEN_NEWS_BODY_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedAt",
  "verificationStatus",
  "status",
  "publishedAt",
];

export function isSafeHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isSafeImageUrl(value) {
  if (value === undefined || value === "") return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("..")) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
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

export function validatePublicNewsQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (q.page !== undefined) {
    const page = Number(q.page);
    if (!Number.isInteger(page) || page < 1) errors.push("page must be a positive integer");
  }
  if (q.limit !== undefined) {
    const limit = Number(q.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      errors.push("limit must be an integer between 1 and 50");
    }
  }
  if (q.search !== undefined) {
    if (typeof q.search !== "string" || q.search.trim().length === 0 || q.search.trim().length > 100) {
      errors.push("search must be a non-empty string up to 100 characters");
    }
  }
  if (q.region !== undefined && !NEWS_REGIONS.includes(q.region)) {
    errors.push(`region must be one of: ${NEWS_REGIONS.join(", ")}`);
  }
  if (q.sortBy !== undefined && !ALLOWED_SORT_BY.has(q.sortBy)) {
    errors.push("sortBy must be one of: publishedAt, createdAt, title");
  }
  if (q.sortOrder !== undefined && !ALLOWED_SORT_ORDER.has(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }
  if (q.featured !== undefined && q.featured !== "true" && q.featured !== "false") {
    errors.push("featured must be true or false");
  }
  if (q.fromDate !== undefined && Number.isNaN(Date.parse(q.fromDate))) {
    errors.push("fromDate must be a valid date");
  }
  if (q.toDate !== undefined && Number.isNaN(Date.parse(q.toDate))) {
    errors.push("toDate must be a valid date");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

function validateNewsCommonFields(body, { isCreate }) {
  const errors = [];

  const forbidden = FORBIDDEN_NEWS_BODY_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase())) {
      errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
    }
  }
  if (isCreate || body.summary !== undefined) {
    if (typeof body.summary !== "string" || body.summary.trim().length === 0 || body.summary.trim().length > 600) {
      errors.push("summary must be between 1 and 600 characters");
    }
  }
  if (isCreate || body.content !== undefined) {
    if (typeof body.content !== "string" || body.content.trim().length === 0) {
      errors.push("content is required");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
      errors.push("category must be a valid NewsCategory ObjectId");
    }
  }
  if (body.region !== undefined && !NEWS_REGIONS.includes(body.region)) {
    errors.push(`region must be one of: ${NEWS_REGIONS.join(", ")}`);
  }
  if (body.featuredImage !== undefined && !isSafeImageUrl(body.featuredImage)) {
    errors.push("featuredImage must be a valid http(s) URL or relative path");
  }
  if (body.sourceUrl !== undefined && body.sourceUrl !== "" && !isSafeHttpUrl(body.sourceUrl)) {
    errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.originalPublishedAt !== undefined && body.originalPublishedAt !== null && Number.isNaN(Date.parse(body.originalPublishedAt))) {
    errors.push("originalPublishedAt must be a valid date");
  }
  if (body.additionalSources !== undefined) {
    if (!Array.isArray(body.additionalSources)) {
      errors.push("additionalSources must be an array");
    } else {
      for (const item of body.additionalSources) {
        if (!item || typeof item.sourceName !== "string" || !item.sourceName.trim() || !isSafeHttpUrl(item.sourceUrl)) {
          errors.push("Each additionalSource must include a valid sourceName and http(s) sourceUrl");
          break;
        }
      }
    }
  }
  for (const arrayField of ["tags", "keyTakeaways", "importantFacts", "relatedTopics"]) {
    if (body[arrayField] !== undefined) {
      if (!Array.isArray(body[arrayField]) || body[arrayField].some((v) => typeof v !== "string")) {
        errors.push(`${arrayField} must be an array of strings`);
      }
    }
  }

  return errors;
}

export function validateCreateNews(req, _res, next) {
  const errors = validateNewsCommonFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateNews(req, _res, next) {
  const body = req.body || {};
  const errors = validateNewsCommonFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) {
    errors.push("Update payload cannot be empty");
  }
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateVerifyNews(req, _res, next) {
  const { verificationStatus } = req.body || {};
  const allowed = Object.values(VERIFICATION_STATUSES);
  if (!allowed.includes(verificationStatus)) {
    return failValidation([`verificationStatus must be one of: ${allowed.join(", ")}`], next);
  }
  return next();
}

export function validateCreateCategory(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 80) {
    errors.push("Category name must be between 2 and 80 characters");
  }
  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase())) {
      errors.push("Category slug must contain lowercase alphanumeric characters and hyphens only");
    }
  }
  if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
    errors.push("isActive must be a boolean");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateCategory(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (Object.keys(body).length === 0) {
    errors.push("Update payload cannot be empty");
  }
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 80) {
      errors.push("Category name must be between 2 and 80 characters");
    }
  }
  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase())) {
      errors.push("Category slug must contain lowercase alphanumeric characters and hyphens only");
    }
  }
  if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
    errors.push("isActive must be a boolean");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

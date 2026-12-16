import { ApiError } from "../utils/apiResponse.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UNSAFE_QUERY_RE = /(https?:\/\/|<[^>]*>|javascript:|data:)/i;

const ALLOWED_MPLADS_HOUSES = new Set(["Lok Sabha", "Rajya Sabha"]);
const ALLOWED_MPLADS_SORTS = new Set(["utilization_desc", "expenditure_desc", "works_desc"]);
const ALLOWED_WORK_STATUSES = new Set(["completed", "sanctioned", "recommended"]);

function checkAllowedKeys(query, allowedKeys, errors) {
  for (const key of Object.keys(query)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unsupported query parameter: ${key}`);
    }
  }
}

function validateSafeString(value, fieldName, errors, { maxLen = 100 } = {}) {
  if (typeof value !== "string" || !value.trim()) {
    errors.push(`${fieldName} must be a non-empty string`);
    return;
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    errors.push(`${fieldName} must not exceed ${maxLen} characters`);
  }
  if (UNSAFE_QUERY_RE.test(trimmed)) {
    errors.push(`${fieldName} contains unsafe characters or external URLs`);
  }
}

function validateIntParam(value, fieldName, errors, { min = 0, max = 100000 } = {}) {
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
    errors.push(`${fieldName} must be an integer between ${min} and ${max}`);
    return;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    errors.push(`${fieldName} must be an integer between ${min} and ${max}`);
  }
}

export function validateExternalSlugParam(req, _res, next) {
  const { slug } = req.params;
  if (typeof slug !== "string" || slug.length > 220 || !SLUG_RE.test(slug.toLowerCase())) {
    return next(new ApiError(400, "Invalid profile slug parameter"));
  }
  req.params.slug = slug.toLowerCase();
  return next();
}

export function validateLokSabhaMpsQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];
  checkAllowedKeys(q, new Set(["state", "party", "search", "page", "limit"]), errors);

  if (q.state !== undefined) validateSafeString(q.state, "state", errors);
  if (q.party !== undefined) validateSafeString(q.party, "party", errors);
  if (q.search !== undefined) validateSafeString(q.search, "search", errors);
  if (q.page !== undefined) validateIntParam(q.page, "page", errors, { min: 1, max: 1000 });
  if (q.limit !== undefined) validateIntParam(q.limit, "limit", errors, { min: 1, max: 100 });

  if (errors.length > 0) return next(new ApiError(400, errors[0], { details: errors }));
  return next();
}

export function validateMaharashtraMlasQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];
  checkAllowedKeys(q, new Set(["party", "search", "page", "limit"]), errors);

  if (q.party !== undefined) validateSafeString(q.party, "party", errors);
  if (q.search !== undefined) validateSafeString(q.search, "search", errors);
  if (q.page !== undefined) validateIntParam(q.page, "page", errors, { min: 1, max: 1000 });
  if (q.limit !== undefined) validateIntParam(q.limit, "limit", errors, { min: 1, max: 100 });

  if (errors.length > 0) return next(new ApiError(400, errors[0], { details: errors }));
  return next();
}

export function validateMpladsMpsQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];
  checkAllowedKeys(q, new Set(["state", "house", "session", "search", "sort", "limit", "offset"]), errors);

  if (q.state !== undefined) validateSafeString(q.state, "state", errors);
  if (q.search !== undefined) validateSafeString(q.search, "search", errors);
  if (q.house !== undefined && (typeof q.house !== "string" || !ALLOWED_MPLADS_HOUSES.has(q.house.trim()))) {
    errors.push("house must be one of: Lok Sabha, Rajya Sabha");
  }
  if (q.session !== undefined) validateIntParam(q.session, "session", errors, { min: 1, max: 50 });
  if (q.sort !== undefined && (typeof q.sort !== "string" || !ALLOWED_MPLADS_SORTS.has(q.sort.trim()))) {
    errors.push("sort must be one of: utilization_desc, expenditure_desc, works_desc");
  }
  if (q.limit !== undefined) validateIntParam(q.limit, "limit", errors, { min: 1, max: 100 });
  if (q.offset !== undefined) validateIntParam(q.offset, "offset", errors, { min: 0, max: 100000 });

  if (errors.length > 0) return next(new ApiError(400, errors[0], { details: errors }));
  return next();
}

export function validateMpladsWorksQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];
  checkAllowedKeys(q, new Set(["status", "state", "category", "mp_name", "search", "limit", "offset"]), errors);

  if (q.status !== undefined && (typeof q.status !== "string" || !ALLOWED_WORK_STATUSES.has(q.status.trim()))) {
    errors.push("status must be one of: completed, sanctioned, recommended");
  }
  if (q.state !== undefined) validateSafeString(q.state, "state", errors);
  if (q.category !== undefined) validateSafeString(q.category, "category", errors);
  if (q.mp_name !== undefined) validateSafeString(q.mp_name, "mp_name", errors);
  if (q.search !== undefined) validateSafeString(q.search, "search", errors);
  if (q.limit !== undefined) validateIntParam(q.limit, "limit", errors, { min: 1, max: 100 });
  if (q.offset !== undefined) validateIntParam(q.offset, "offset", errors, { min: 0, max: 100000 });

  if (errors.length > 0) return next(new ApiError(400, errors[0], { details: errors }));
  return next();
}

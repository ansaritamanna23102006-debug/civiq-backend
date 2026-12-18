import mongoose from "mongoose";
import { DATA_SOURCE_TYPES } from "../models/DataSource.js";
import {
  GEOGRAPHY_LEVELS,
  INDICATOR_DATA_TYPES,
  OBSERVATION_VERIFICATION_STATUSES,
  PERIOD_TYPES,
} from "../models/Indicator.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  isSafeHttpUrl,
  validateObjectIdParam,
  validateSlugParam,
} from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const INDIAN_STATE_CODES = new Set([
  "AN", "AP", "AR", "AS", "BR", "CH", "CG", "DD", "DH", "DL", "DN",
  "GA", "GJ", "HP", "HR", "JH", "JK", "KA", "KL", "LA", "LD", "MH",
  "ML", "MN", "MP", "MZ", "NL", "OD", "PB", "PY", "RJ", "SK", "TN",
  "TR", "TS", "UK", "UP", "WB",
]);

const FORBIDDEN_INDICATOR_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
  "value",
  "previousValue",
  "changeValue",
  "changePercentage",
  "trend",
  "reportingYear",
  "periodType",
  "periodLabel",
  "periodStart",
  "periodEnd",
  "publishedAt",
];

const FORBIDDEN_OBSERVATION_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
];

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

export { validateObjectIdParam, validateSlugParam };

export function validateStateCodeParam(req, _res, next) {
  const code = String(req.params.stateCode || "").trim().toUpperCase();
  if (!INDIAN_STATE_CODES.has(code)) {
    return next(new ApiError(400, `Invalid Indian state or UT code: ${req.params.stateCode}`));
  }
  req.params.stateCode = code;
  return next();
}

export function validatePublicIndicatorQuery(req, _res, next) {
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
  if (q.geographyLevel !== undefined && !GEOGRAPHY_LEVELS.includes(q.geographyLevel)) {
    errors.push(`geographyLevel must be one of: ${GEOGRAPHY_LEVELS.join(", ")}`);
  }
  if (q.periodType !== undefined && !PERIOD_TYPES.includes(q.periodType)) {
    errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
  }
  if (q.periodLabel !== undefined && (typeof q.periodLabel !== "string" || !q.periodLabel.trim() || q.periodLabel.trim().length > 60)) {
    errors.push("periodLabel must be a non-empty string up to 60 characters");
  }
  if (q.dataType !== undefined && !INDICATOR_DATA_TYPES.includes(q.dataType)) {
    errors.push(`dataType must be one of: ${INDICATOR_DATA_TYPES.join(", ")}`);
  }
  if (q.year !== undefined) {
    const year = Number(q.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      errors.push("year must be an integer between 1900 and 2100");
    }
  }
  if (q.fromYear !== undefined) {
    const fromYear = Number(q.fromYear);
    if (!Number.isInteger(fromYear) || fromYear < 1900 || fromYear > 2100) {
      errors.push("fromYear must be an integer between 1900 and 2100");
    }
  }
  if (q.toYear !== undefined) {
    const toYear = Number(q.toYear);
    if (!Number.isInteger(toYear) || toYear < 1900 || toYear > 2100) {
      errors.push("toYear must be an integer between 1900 and 2100");
    }
  }
  if (q.state !== undefined && String(q.state).trim().length > 0) {
    const upper = String(q.state).trim().toUpperCase();
    if (upper.length === 2 && !INDIAN_STATE_CODES.has(upper)) {
      errors.push(`Invalid state code: ${q.state}`);
    }
  }
  if (q.sortBy !== undefined && !["name", "reportingYear", "updatedAt"].includes(q.sortBy)) {
    errors.push("sortBy must be one of: name, reportingYear, updatedAt");
  }
  if (q.sortOrder !== undefined && !["asc", "desc"].includes(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateStateCompareQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (!q.indicator || typeof q.indicator !== "string" || !q.indicator.trim()) {
    errors.push("indicator query parameter (slug or ObjectId) is required");
  }

  if (!q.states || typeof q.states !== "string" || !q.states.trim()) {
    errors.push("states query parameter (comma-separated state codes) is required");
  } else {
    const codes = q.states
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length < 2 || codes.length > 10) {
      errors.push("Provide between 2 and 10 valid state codes to compare");
    } else {
      const invalid = codes.filter((c) => !INDIAN_STATE_CODES.has(c));
      if (invalid.length > 0) {
        errors.push(`Invalid Indian state or UT code(s): ${invalid.join(", ")}`);
      }
    }
  }

  if (q.year !== undefined) {
    const year = Number(q.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      errors.push("year must be an integer between 1900 and 2100");
    }
  }
  if (q.periodType !== undefined && !PERIOD_TYPES.includes(q.periodType)) {
    errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
  }
  if (q.periodLabel !== undefined && (typeof q.periodLabel !== "string" || !q.periodLabel.trim() || q.periodLabel.trim().length > 60)) {
    errors.push("periodLabel must be a non-empty string up to 60 characters");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateCreateIndicator(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  const forbidden = FORBIDDEN_INDICATOR_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 160) {
    errors.push("name must be between 3 and 160 characters");
  }
  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase())) {
      errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
    }
  }
  if (typeof body.description !== "string" || body.description.trim().length === 0) {
    errors.push("description is required");
  }
  if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
    errors.push("category must be a valid IndicatorCategory ObjectId");
  }
  if (typeof body.unit !== "string" || body.unit.trim().length === 0 || body.unit.trim().length > 60) {
    errors.push("unit is required and must not exceed 60 characters");
  }
  if (!INDICATOR_DATA_TYPES.includes(body.dataType)) {
    errors.push(`dataType must be one of: ${INDICATOR_DATA_TYPES.join(", ")}`);
  }
  if (body.geographyLevel !== undefined && !GEOGRAPHY_LEVELS.includes(body.geographyLevel)) {
    errors.push(`geographyLevel must be one of: ${GEOGRAPHY_LEVELS.join(", ")}`);
  }
  if (body.sourceUrl !== undefined && body.sourceUrl !== "" && !isSafeHttpUrl(body.sourceUrl)) {
    errors.push("sourceUrl must be a valid http(s) URL");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateIndicator(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (Object.keys(body).length === 0) {
    errors.push("Update payload cannot be empty");
  }
  const forbidden = FORBIDDEN_INDICATOR_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }
  if (
    body.name !== undefined &&
    (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 160)
  ) {
    errors.push("name must be between 3 and 160 characters");
  }
  if (
    body.slug !== undefined &&
    (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))
  ) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (body.category !== undefined && !mongoose.Types.ObjectId.isValid(body.category)) {
    errors.push("category must be a valid IndicatorCategory ObjectId");
  }
  if (body.dataType !== undefined && !INDICATOR_DATA_TYPES.includes(body.dataType)) {
    errors.push(`dataType must be one of: ${INDICATOR_DATA_TYPES.join(", ")}`);
  }
  if (body.sourceUrl !== undefined && body.sourceUrl !== "" && !isSafeHttpUrl(body.sourceUrl)) {
    errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
    errors.push("isActive must be a boolean");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

function validateObservationFields(body, { isCreate }) {
  const errors = [];

  const forbidden = FORBIDDEN_OBSERVATION_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.value !== undefined) {
    if (typeof body.value !== "number" || !Number.isFinite(body.value)) {
      errors.push("value must be a finite number");
    }
  }
  if (body.previousValue !== undefined && body.previousValue !== null) {
    if (typeof body.previousValue !== "number" || !Number.isFinite(body.previousValue)) {
      errors.push("previousValue must be a finite number");
    }
  }
  if (body.changeValue !== undefined && body.changeValue !== null) {
    if (typeof body.changeValue !== "number" || !Number.isFinite(body.changeValue)) {
      errors.push("changeValue must be a finite number");
    }
  }
  if (body.changePercentage !== undefined && body.changePercentage !== null) {
    if (typeof body.changePercentage !== "number" || !Number.isFinite(body.changePercentage)) {
      errors.push("changePercentage must be a finite number");
    }
  }

  const geoLevel = body.geographyLevel;
  if (geoLevel !== undefined && !GEOGRAPHY_LEVELS.includes(geoLevel)) {
    errors.push(`geographyLevel must be one of: ${GEOGRAPHY_LEVELS.join(", ")}`);
  }
  if (geoLevel === "STATE" || geoLevel === "UNION_TERRITORY") {
    if (typeof body.state !== "string" || !body.state.trim()) {
      errors.push("state name is required for STATE or UNION_TERRITORY observations");
    }
    const upperCode = String(body.stateCode || "").trim().toUpperCase();
    if (!INDIAN_STATE_CODES.has(upperCode)) {
      errors.push("Valid Indian stateCode is required for STATE or UNION_TERRITORY observations");
    }
  } else if (geoLevel === "NATIONAL" && (body.state || body.stateCode)) {
    errors.push("NATIONAL observations must not specify state or stateCode");
  }

  if (isCreate || body.reportingYear !== undefined) {
    if (!Number.isInteger(body.reportingYear) || body.reportingYear < 1900 || body.reportingYear > 2100) {
      errors.push("reportingYear must be an integer between 1900 and 2100");
    }
  }
  if (isCreate || body.periodType !== undefined) {
    if (!PERIOD_TYPES.includes(body.periodType)) {
      errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.periodLabel !== undefined) {
    if (typeof body.periodLabel !== "string" || !body.periodLabel.trim() || body.periodLabel.trim().length > 60) {
      errors.push("periodLabel is required and must not exceed 60 characters");
    }
  }

  const hasStart = body.periodStart !== undefined;
  const hasEnd = body.periodEnd !== undefined;
  if (isCreate || hasStart) {
    if (Number.isNaN(Date.parse(body.periodStart))) errors.push("periodStart must be a valid date");
  }
  if (isCreate || hasEnd) {
    if (Number.isNaN(Date.parse(body.periodEnd))) errors.push("periodEnd must be a valid date");
  }
  if (hasStart && hasEnd) {
    const startMs = Date.parse(body.periodStart);
    const endMs = Date.parse(body.periodEnd);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs < startMs) {
      errors.push("periodEnd must be greater than or equal to periodStart");
    }
  }

  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim()) {
      errors.push("sourceName is required");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) {
      errors.push("sourceUrl must be a valid http(s) URL");
    }
  }
  if (body.dataSource !== undefined && body.dataSource !== null) {
    if (!mongoose.Types.ObjectId.isValid(body.dataSource)) {
      errors.push("dataSource must be a valid DataSource ObjectId");
    }
  }

  return errors;
}

export function validateCreateObservation(req, _res, next) {
  const errors = validateObservationFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateObservation(req, _res, next) {
  const body = req.body || {};
  const errors = validateObservationFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) {
    errors.push("Update payload cannot be empty");
  }
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateVerifyObservation(req, _res, next) {
  const { verificationStatus } = req.body || {};
  if (!OBSERVATION_VERIFICATION_STATUSES.includes(verificationStatus)) {
    return failValidation(
      [`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`],
      next
    );
  }
  return next();
}

export function validateFeatureIndicator(req, _res, next) {
  if (typeof req.body?.isFeatured !== "boolean") {
    return failValidation(["isFeatured must be a boolean"], next);
  }
  return next();
}

export function validateCreateDataSource(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push("name must be between 2 and 120 characters");
  }
  if (
    typeof body.organization !== "string" ||
    body.organization.trim().length < 2 ||
    body.organization.trim().length > 140
  ) {
    errors.push("organization must be between 2 and 140 characters");
  }
  if (!isSafeHttpUrl(body.website)) {
    errors.push("website must be a valid http(s) URL");
  }
  if (body.sourceType !== undefined && !DATA_SOURCE_TYPES.includes(body.sourceType)) {
    errors.push(`sourceType must be one of: ${DATA_SOURCE_TYPES.join(", ")}`);
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateDataSource(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (Object.keys(body).length === 0) {
    errors.push("Update payload cannot be empty");
  }
  if (body.website !== undefined && !isSafeHttpUrl(body.website)) {
    errors.push("website must be a valid http(s) URL");
  }
  if (body.sourceType !== undefined && !DATA_SOURCE_TYPES.includes(body.sourceType)) {
    errors.push(`sourceType must be one of: ${DATA_SOURCE_TYPES.join(", ")}`);
  }
  if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
    errors.push("isActive must be a boolean");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

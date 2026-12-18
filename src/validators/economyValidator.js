import mongoose from "mongoose";
import { BUSINESS_TYPES } from "../models/BusinessProfile.js";
import { ECONOMIC_REPORT_TYPES } from "../models/EconomicReport.js";
import { OBSERVATION_VERIFICATION_STATUSES, PERIOD_TYPES } from "../models/Indicator.js";
import { TRADE_CATEGORIES, TRADE_TYPES } from "../models/TradeRecord.js";
import { ApiError } from "../utils/apiResponse.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CURRENCY_RE = /^[A-Z]{3}$/;

const FORBIDDEN_ADMIN_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
];

const FORBIDDEN_REPORT_FIELDS = ["createdBy", "updatedBy", "status", "publishedAt"];

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

export { validateObjectIdParam, validateSlugParam };

export function validateEconomyListQuery(req, _res, next) {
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
    if (typeof q.search !== "string" || !q.search.trim() || q.search.trim().length > 100) {
      errors.push("search must be a non-empty string up to 100 characters");
    }
  }
  for (const yrField of ["year", "fromYear", "toYear"]) {
    if (q[yrField] !== undefined) {
      const y = Number(q[yrField]);
      if (!Number.isInteger(y) || y < 1900 || y > 2100) {
        errors.push(`${yrField} must be an integer between 1900 and 2100`);
      }
    }
  }
  if (q.periodType !== undefined && !PERIOD_TYPES.includes(q.periodType)) {
    errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
  }
  if (q.tradeType !== undefined && !TRADE_TYPES.includes(q.tradeType)) {
    errors.push(`tradeType must be one of: ${TRADE_TYPES.join(", ")}`);
  }
  if (q.tradeCategory !== undefined && !TRADE_CATEGORIES.includes(q.tradeCategory)) {
    errors.push(`tradeCategory must be one of: ${TRADE_CATEGORIES.join(", ")}`);
  }
  if (q.businessType !== undefined && !BUSINESS_TYPES.includes(q.businessType)) {
    errors.push(`businessType must be one of: ${BUSINESS_TYPES.join(", ")}`);
  }
  if (q.featured !== undefined && q.featured !== "true" && q.featured !== "false") {
    errors.push("featured must be true or false");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateCreateSector(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (FORBIDDEN_ADMIN_FIELDS.some((f) => Object.prototype.hasOwnProperty.call(body, f))) {
    errors.push("Cannot assign protected administrative fields");
  }
  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 100) {
    errors.push("name must be between 2 and 100 characters");
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 600) {
    errors.push("description is required and must not exceed 600 characters");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateSector(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (FORBIDDEN_ADMIN_FIELDS.some((f) => Object.prototype.hasOwnProperty.call(body, f))) {
    errors.push("Cannot assign protected administrative fields");
  }
  if (body.name !== undefined && (typeof body.name !== "string" || body.name.trim().length < 2)) {
    errors.push("name must be at least 2 characters");
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateStatusFlag(req, _res, next) {
  if (typeof req.body?.isActive !== "boolean") {
    return failValidation(["isActive must be a boolean"], next);
  }
  return next();
}

function validateBusinessFields(body, { isCreate }) {
  const errors = [];

  const forbidden = FORBIDDEN_ADMIN_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 140) {
      errors.push("name must be between 2 and 140 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 600) {
      errors.push("description is required and must not exceed 600 characters");
    }
  }
  if (isCreate || body.industrySector !== undefined) {
    if (typeof body.industrySector !== "string" || !mongoose.Types.ObjectId.isValid(body.industrySector)) {
      errors.push("industrySector must be a valid IndustrySector ObjectId");
    }
  }
  if (body.businessType !== undefined && !BUSINESS_TYPES.includes(body.businessType)) {
    errors.push(`businessType must be one of: ${BUSINESS_TYPES.join(", ")}`);
  }
  if (body.foundedYear !== undefined && body.foundedYear !== null) {
    const maxYr = new Date().getUTCFullYear() + 1;
    if (!Number.isInteger(body.foundedYear) || body.foundedYear < 1800 || body.foundedYear > maxYr) {
      errors.push(`foundedYear must be an integer between 1800 and ${maxYr}`);
    }
  }
  if (body.website !== undefined && body.website !== "" && !isSafeHttpUrl(body.website)) {
    errors.push("website must be a valid http(s) URL");
  }
  if (body.officialSourceUrl !== undefined && body.officialSourceUrl !== "" && !isSafeHttpUrl(body.officialSourceUrl)) {
    errors.push("officialSourceUrl must be a valid http(s) URL");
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

  return errors;
}

export function validateCreateBusiness(req, _res, next) {
  const errors = validateBusinessFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateBusiness(req, _res, next) {
  const body = req.body || {};
  const errors = validateBusinessFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

function validateTradeFields(body, { isCreate }) {
  const errors = [];

  const forbidden = FORBIDDEN_ADMIN_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.tradeType !== undefined) {
    if (!TRADE_TYPES.includes(body.tradeType)) {
      errors.push(`tradeType must be one of: ${TRADE_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.tradeCategory !== undefined) {
    if (!TRADE_CATEGORIES.includes(body.tradeCategory)) {
      errors.push(`tradeCategory must be one of: ${TRADE_CATEGORIES.join(", ")}`);
    }
  }
  if (isCreate || body.partnerCountry !== undefined) {
    if (typeof body.partnerCountry !== "string" || !body.partnerCountry.trim()) {
      errors.push("partnerCountry is required");
    }
  }
  if (isCreate || body.productCategory !== undefined) {
    if (typeof body.productCategory !== "string" || !body.productCategory.trim()) {
      errors.push("productCategory is required");
    }
  }
  if (isCreate || body.value !== undefined) {
    if (typeof body.value !== "number" || !Number.isFinite(body.value) || body.value < 0) {
      errors.push("value must be a non-negative finite number");
    }
  }
  if (isCreate || body.currency !== undefined) {
    if (typeof body.currency !== "string" || !CURRENCY_RE.test(body.currency.trim().toUpperCase())) {
      errors.push("currency must be a 3-letter ISO currency code (e.g., USD, INR)");
    }
  }
  if (isCreate || body.unit !== undefined) {
    if (typeof body.unit !== "string" || !body.unit.trim() || body.unit.trim().length > 60) {
      errors.push("unit is required and must not exceed 60 characters");
    }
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
    if (typeof body.periodLabel !== "string" || !body.periodLabel.trim()) {
      errors.push("periodLabel is required");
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
  if (hasStart && hasEnd && Date.parse(body.periodEnd) < Date.parse(body.periodStart)) {
    errors.push("periodEnd must be greater than or equal to periodStart");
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
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }

  return errors;
}

export function validateCreateTrade(req, _res, next) {
  const errors = validateTradeFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateTrade(req, _res, next) {
  const body = req.body || {};
  const errors = validateTradeFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

function validateReportFields(body, { isCreate }) {
  const errors = [];

  const forbidden = FORBIDDEN_REPORT_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.summary !== undefined) {
    if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.trim().length > 600) {
      errors.push("summary is required and must not exceed 600 characters");
    }
  }
  if (isCreate || body.content !== undefined) {
    if (typeof body.content !== "string" || !body.content.trim()) {
      errors.push("content is required");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
      errors.push("category must be a valid EconomyCategory ObjectId");
    }
  }
  if (body.reportType !== undefined && !ECONOMIC_REPORT_TYPES.includes(body.reportType)) {
    errors.push(`reportType must be one of: ${ECONOMIC_REPORT_TYPES.join(", ")}`);
  }
  if (body.relatedSectors !== undefined) {
    if (
      !Array.isArray(body.relatedSectors) ||
      body.relatedSectors.some((id) => typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id))
    ) {
      errors.push("relatedSectors must be an array of valid IndustrySector ObjectIds");
    }
  }
  if (body.relatedIndicators !== undefined) {
    if (
      !Array.isArray(body.relatedIndicators) ||
      body.relatedIndicators.some(
        (slug) => typeof slug !== "string" || !SLUG_RE.test(slug.trim().toLowerCase())
      )
    ) {
      errors.push("relatedIndicators must be an array of valid indicator slugs");
    }
  }
  if (body.sources !== undefined) {
    if (!Array.isArray(body.sources)) {
      errors.push("sources must be an array");
    } else {
      for (const s of body.sources) {
        if (!s || typeof s.sourceName !== "string" || !s.sourceName.trim() || !isSafeHttpUrl(s.sourceUrl)) {
          errors.push("Each source must include sourceName and a valid http(s) sourceUrl");
          break;
        }
      }
    }
  }

  return errors;
}

export function validateCreateReport(req, _res, next) {
  const errors = validateReportFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateReport(req, _res, next) {
  const body = req.body || {};
  const errors = validateReportFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateVerificationStatusBody(req, _res, next) {
  const { verificationStatus } = req.body || {};
  if (!OBSERVATION_VERIFICATION_STATUSES.includes(verificationStatus)) {
    return failValidation(
      [`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`],
      next
    );
  }
  return next();
}

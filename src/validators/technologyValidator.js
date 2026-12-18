import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "../models/Indicator.js";
import {
  INITIATIVE_STATUSES,
  INITIATIVE_TYPES,
} from "../models/TechnologyInitiative.js";
import { TECHNOLOGY_ORG_TYPES } from "../models/TechnologyOrganization.js";
import { TECHNOLOGY_REPORT_TYPES } from "../models/TechnologyReport.js";
import { ApiError } from "../utils/apiResponse.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_SORT_ORDER = new Set(["asc", "desc"]);

const FORBIDDEN_VERIFIED_FIELDS = [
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

function validateStringArray(val, fieldName, errors, { maxItems = 50, maxItemLen = 200 } = {}) {
  if (!Array.isArray(val)) {
    errors.push(`${fieldName} must be an array`);
    return;
  }
  if (val.length > maxItems) {
    errors.push(`${fieldName} must not exceed ${maxItems} items`);
    return;
  }
  if (val.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > maxItemLen)) {
    errors.push(`Each entry in ${fieldName} must be a non-empty string up to ${maxItemLen} characters`);
  }
}

export function validateTechnologyListQuery(req, _res, next) {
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
  for (const textKey of ["search", "q", "category", "organization"]) {
    if (q[textKey] !== undefined) {
      if (typeof q[textKey] !== "string" || !q[textKey].trim() || q[textKey].trim().length > 100) {
        errors.push(`${textKey} must be a non-empty string up to 100 characters`);
      }
    }
  }
  if (q.organizationType !== undefined && !TECHNOLOGY_ORG_TYPES.includes(q.organizationType)) {
    errors.push(`organizationType must be one of: ${TECHNOLOGY_ORG_TYPES.join(", ")}`);
  }
  if (q.initiativeType !== undefined && !INITIATIVE_TYPES.includes(q.initiativeType)) {
    errors.push(`initiativeType must be one of: ${INITIATIVE_TYPES.join(", ")}`);
  }
  if (q.status !== undefined && !INITIATIVE_STATUSES.includes(q.status)) {
    errors.push(`status must be one of: ${INITIATIVE_STATUSES.join(", ")}`);
  }
  if (q.reportType !== undefined && !TECHNOLOGY_REPORT_TYPES.includes(q.reportType)) {
    errors.push(`reportType must be one of: ${TECHNOLOGY_REPORT_TYPES.join(", ")}`);
  }
  for (const dateKey of ["fromDate", "toDate"]) {
    if (q[dateKey] !== undefined) {
      if (typeof q[dateKey] !== "string" || Number.isNaN(Date.parse(q[dateKey]))) {
        errors.push(`${dateKey} must be a valid ISO date`);
      }
    }
  }
  if (q.fromDate && q.toDate && Date.parse(q.toDate) < Date.parse(q.fromDate)) {
    errors.push("toDate must be greater than or equal to fromDate");
  }
  for (const yrField of ["year", "fromYear", "toYear"]) {
    if (q[yrField] !== undefined) {
      const y = Number(q[yrField]);
      if (!Number.isInteger(y) || y < 1900 || y > 2100) {
        errors.push(`${yrField} must be an integer between 1900 and 2100`);
      }
    }
  }
  if (q.featured !== undefined && q.featured !== "true" && q.featured !== "false") {
    errors.push("featured must be true or false");
  }
  if (q.sortOrder !== undefined && !ALLOWED_SORT_ORDER.has(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateTechnologySearchQuery(req, _res, next) {
  const q = req.query || {};
  const term = q.q ?? q.search;
  if (typeof term !== "string" || !term.trim() || term.trim().length > 100) {
    return failValidation(["Query parameter q is required and must be 1 to 100 characters"], next);
  }
  return validateTechnologyListQuery(req, _res, next);
}

// ---------- Category ----------
function validateCategoryFields(body, { isCreate }) {
  const errors = [];
  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 100) {
      errors.push("name must be between 2 and 100 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (body.description !== undefined && (typeof body.description !== "string" || body.description.trim().length > 500)) {
    errors.push("description must be a string up to 500 characters");
  }
  if (body.displayOrder !== undefined && (!Number.isInteger(body.displayOrder) || body.displayOrder < 0)) {
    errors.push("displayOrder must be a non-negative integer");
  }
  if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
    errors.push("isActive must be a boolean");
  }
  return errors;
}

export function validateCreateTechCategory(req, _res, next) {
  const errors = validateCategoryFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateTechCategory(req, _res, next) {
  const body = req.body || {};
  const errors = validateCategoryFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

// ---------- Organization ----------
function validateOrganizationFields(body, { isCreate }) {
  const errors = [];
  const forbidden = FORBIDDEN_VERIFIED_FIELDS.filter((f) =>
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
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 1200) {
      errors.push("description is required and must not exceed 1200 characters");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
      errors.push("category must be a valid TechnologyCategory ObjectId");
    }
  }
  if (body.organizationType !== undefined && !TECHNOLOGY_ORG_TYPES.includes(body.organizationType)) {
    errors.push(`organizationType must be one of: ${TECHNOLOGY_ORG_TYPES.join(", ")}`);
  }
  if (body.establishedYear !== undefined && body.establishedYear !== null) {
    const maxYr = new Date().getUTCFullYear();
    if (!Number.isInteger(body.establishedYear) || body.establishedYear < 1800 || body.establishedYear > maxYr) {
      errors.push(`establishedYear must be an integer between 1800 and ${maxYr}`);
    }
  }
  for (const optUrlField of ["website", "officialSourceUrl", "logo"]) {
    if (body[optUrlField] !== undefined && body[optUrlField] !== "" && !isSafeHttpUrl(body[optUrlField])) {
      errors.push(`${optUrlField} must be a valid http(s) URL`);
    }
  }
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) {
      errors.push("sourceUrl must be a valid http(s) URL");
    }
  }

  return errors;
}

export function validateCreateTechOrganization(req, _res, next) {
  const errors = validateOrganizationFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateTechOrganization(req, _res, next) {
  const body = req.body || {};
  const errors = validateOrganizationFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

// ---------- Initiative ----------
function validateInitiativeFields(body, { isCreate }) {
  const errors = [];
  const forbidden = FORBIDDEN_VERIFIED_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 3 || body.title.trim().length > 200) {
      errors.push("title must be between 3 and 200 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.shortDescription !== undefined) {
    if (
      typeof body.shortDescription !== "string" ||
      !body.shortDescription.trim() ||
      body.shortDescription.trim().length > 500
    ) {
      errors.push("shortDescription is required and must not exceed 500 characters");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
      errors.push("category must be a valid TechnologyCategory ObjectId");
    }
  }
  if (isCreate || body.organization !== undefined) {
    if (typeof body.organization !== "string" || !mongoose.Types.ObjectId.isValid(body.organization)) {
      errors.push("organization must be a valid TechnologyOrganization ObjectId");
    }
  }
  if (body.initiativeType !== undefined && !INITIATIVE_TYPES.includes(body.initiativeType)) {
    errors.push(`initiativeType must be one of: ${INITIATIVE_TYPES.join(", ")}`);
  }
  if (body.status !== undefined && !INITIATIVE_STATUSES.includes(body.status)) {
    errors.push(`status must be one of: ${INITIATIVE_STATUSES.join(", ")}`);
  }

  for (const dateField of ["announcementDate", "launchDate", "completionDate"]) {
    if (body[dateField] !== undefined && body[dateField] !== null) {
      if (typeof body[dateField] !== "string" || Number.isNaN(Date.parse(body[dateField]))) {
        errors.push(`${dateField} must be a valid date`);
      }
    }
  }
  if (
    body.announcementDate &&
    body.launchDate &&
    Date.parse(body.launchDate) < Date.parse(body.announcementDate)
  ) {
    errors.push("launchDate must be on or after announcementDate");
  }
  if (
    body.launchDate &&
    body.completionDate &&
    Date.parse(body.completionDate) < Date.parse(body.launchDate)
  ) {
    errors.push("completionDate must be on or after launchDate");
  }
  if (
    body.announcementDate &&
    body.completionDate &&
    Date.parse(body.completionDate) < Date.parse(body.announcementDate)
  ) {
    errors.push("completionDate must be on or after announcementDate");
  }

  for (const arrKey of ["objectives", "outcomes", "technologiesUsed"]) {
    if (body[arrKey] !== undefined) validateStringArray(body[arrKey], arrKey, errors);
  }

  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) {
      errors.push("sourceUrl must be a valid http(s) URL");
    }
  }
  if (body.additionalSources !== undefined) {
    if (!Array.isArray(body.additionalSources) || body.additionalSources.length > 20) {
      errors.push("additionalSources must be an array up to 20 entries");
    } else {
      for (const s of body.additionalSources) {
        if (!s || typeof s.sourceName !== "string" || !s.sourceName.trim() || !isSafeHttpUrl(s.sourceUrl)) {
          errors.push("Each additional source must include sourceName and a valid http(s) sourceUrl");
          break;
        }
      }
    }
  }

  return errors;
}

export function validateCreateTechInitiative(req, _res, next) {
  const errors = validateInitiativeFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateTechInitiative(req, _res, next) {
  const body = req.body || {};
  const errors = validateInitiativeFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

// ---------- Report ----------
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
      errors.push("category must be a valid TechnologyCategory ObjectId");
    }
  }
  if (body.reportType !== undefined && !TECHNOLOGY_REPORT_TYPES.includes(body.reportType)) {
    errors.push(`reportType must be one of: ${TECHNOLOGY_REPORT_TYPES.join(", ")}`);
  }
  if (body.keyFindings !== undefined) validateStringArray(body.keyFindings, "keyFindings", errors);

  if (body.relatedOrganizations !== undefined) {
    if (
      !Array.isArray(body.relatedOrganizations) ||
      body.relatedOrganizations.length > 30 ||
      body.relatedOrganizations.some((id) => typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id))
    ) {
      errors.push("relatedOrganizations must be an array of up to 30 valid ObjectIds");
    }
  }
  if (body.relatedInitiatives !== undefined) {
    if (
      !Array.isArray(body.relatedInitiatives) ||
      body.relatedInitiatives.length > 30 ||
      body.relatedInitiatives.some((id) => typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id))
    ) {
      errors.push("relatedInitiatives must be an array of up to 30 valid ObjectIds");
    }
  }
  if (body.relatedIndicators !== undefined) {
    if (
      !Array.isArray(body.relatedIndicators) ||
      body.relatedIndicators.length > 30 ||
      body.relatedIndicators.some((slug) => typeof slug !== "string" || !SLUG_RE.test(slug.trim().toLowerCase()))
    ) {
      errors.push("relatedIndicators must be an array of up to 30 valid indicator slugs");
    }
  }
  if (body.sources !== undefined) {
    if (!Array.isArray(body.sources) || body.sources.length > 25) {
      errors.push("sources must be an array up to 25 items");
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

export function validateCreateTechReport(req, _res, next) {
  const errors = validateReportFields(req.body || {}, { isCreate: true });
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateUpdateTechReport(req, _res, next) {
  const body = req.body || {};
  const errors = validateReportFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateStatusFlag(req, _res, next) {
  if (typeof req.body?.isActive !== "boolean") {
    return failValidation(["isActive must be a boolean"], next);
  }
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

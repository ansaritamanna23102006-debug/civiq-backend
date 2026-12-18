import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES, PERIOD_TYPES } from "../models/Indicator.js";
import { RANKING_ENTITY_TYPES } from "../models/RankingEntry.js";
import {
  RANKING_DIRECTIONS,
  RANKING_GEO_SCOPES,
  RANKING_TYPES,
  SCALE_BASES,
  VALUATION_BASES,
} from "../models/RankingIndex.js";
import {
  METHODOLOGY_APPROVAL_STATUSES,
  METHODOLOGY_SCOPES,
  MISSING_DATA_POLICIES,
  NORMALIZATION_METHODS,
  TIE_POLICIES,
} from "../models/RankingMethodology.js";
import { ApiError } from "../utils/apiResponse.js";
import { INDIAN_STATE_CODES, validateStateCodeParam } from "./indicatorValidator.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COUNTRY_CODE_RE = /^[A-Z]{3}$/;
const ALLOWED_SORT_ORDER = new Set(["asc", "desc"]);

const FORBIDDEN_ADMIN_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
  "status",
  "publishedAt",
  "approvalStatus",
  "approvedBy",
  "approvedAt",
  "calculationProvenance",
];

export { INDIAN_STATE_CODES, validateObjectIdParam, validateSlugParam, validateStateCodeParam };

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

function checkForbidden(body, errors) {
  const forbidden = FORBIDDEN_ADMIN_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }
}

function validateOptUrl(val, fieldName, errors) {
  if (val !== undefined && val !== "" && !isSafeHttpUrl(val)) {
    errors.push(`${fieldName} must be a valid http(s) URL`);
  }
}

function validateOptDate(val, fieldName, errors) {
  if (val !== undefined && val !== null) {
    if (typeof val !== "string" || Number.isNaN(Date.parse(val))) {
      errors.push(`${fieldName} must be a valid ISO date`);
    }
  }
}

export function validateCountryCodeParam(req, _res, next) {
  const code = String(req.params.countryCode || "").trim().toUpperCase();
  if (!COUNTRY_CODE_RE.test(code)) {
    return next(new ApiError(400, `Invalid ISO alpha-3 countryCode: ${req.params.countryCode}`));
  }
  req.params.countryCode = code;
  return next();
}

export function validateRankingQuery(req, _res, next) {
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
  for (const k of ["search", "category", "edition", "seriesKey", "indicator", "reportingPeriod"]) {
    if (q[k] !== undefined && (typeof q[k] !== "string" || !q[k].trim() || q[k].trim().length > 100)) {
      errors.push(`${k} must be a non-empty string up to 100 characters`);
    }
  }
  if (q.country !== undefined) {
    if (typeof q.country !== "string" || !COUNTRY_CODE_RE.test(q.country.trim().toUpperCase())) {
      errors.push("country must be a 3-letter ISO alpha-3 code");
    }
  }
  if (q.state !== undefined) {
    if (typeof q.state !== "string" || !INDIAN_STATE_CODES.has(q.state.trim().toUpperCase())) {
      errors.push("state must be a valid Indian state or UT code");
    }
  }
  if (q.entityType !== undefined && !RANKING_ENTITY_TYPES.includes(q.entityType)) {
    errors.push(`entityType must be one of: ${RANKING_ENTITY_TYPES.join(", ")}`);
  }
  if (q.rankingType !== undefined && !RANKING_TYPES.includes(q.rankingType)) {
    errors.push(`rankingType must be one of: ${RANKING_TYPES.join(", ")}`);
  }
  if (q.geographicScope !== undefined && !RANKING_GEO_SCOPES.includes(q.geographicScope)) {
    errors.push(`geographicScope must be one of: ${RANKING_GEO_SCOPES.join(", ")}`);
  }
  if (q.verificationStatus !== undefined && !OBSERVATION_VERIFICATION_STATUSES.includes(q.verificationStatus)) {
    errors.push(`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`);
  }
  if (q.approvalStatus !== undefined && !METHODOLOGY_APPROVAL_STATUSES.includes(q.approvalStatus)) {
    errors.push(`approvalStatus must be one of: ${METHODOLOGY_APPROVAL_STATUSES.join(", ")}`);
  }
  if (q.year !== undefined) {
    const yr = Number(q.year);
    if (!Number.isInteger(yr) || yr < 1947 || yr > 2100) {
      errors.push("year must be an integer between 1947 and 2100");
    }
  }
  if (q.sortOrder !== undefined && !ALLOWED_SORT_ORDER.has(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
}

export function validateCountryComparisonQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (!q.countries || typeof q.countries !== "string") {
    errors.push("countries query parameter is required (comma-separated ISO alpha-3 codes)");
  } else {
    const codes = q.countries
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length < 2 || codes.length > 10) {
      errors.push("countries must specify between 2 and 10 country codes");
    } else if (new Set(codes).size !== codes.length) {
      errors.push("countries must not contain duplicate country codes");
    } else if (codes.some((c) => !COUNTRY_CODE_RE.test(c))) {
      errors.push("All country codes must be valid 3-letter ISO alpha-3 codes");
    }
  }

  if (!q.indicator || typeof q.indicator !== "string" || !SLUG_RE.test(q.indicator.trim().toLowerCase())) {
    errors.push("indicator slug query parameter is required");
  }
  if (q.year !== undefined) {
    const yr = Number(q.year);
    if (!Number.isInteger(yr) || yr < 1947 || yr > 2100) {
      errors.push("year must be an integer between 1947 and 2100");
    }
  }
  if (q.valuationBasis !== undefined && !VALUATION_BASES.includes(q.valuationBasis)) {
    errors.push(`valuationBasis must be one of: ${VALUATION_BASES.join(", ")}`);
  }
  if (q.scaleBasis !== undefined && !SCALE_BASES.includes(q.scaleBasis)) {
    errors.push(`scaleBasis must be one of: ${SCALE_BASES.join(", ")}`);
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
}

export function validateStateComparisonQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (!q.states || typeof q.states !== "string") {
    errors.push("states query parameter is required");
  } else {
    const codes = q.states
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length < 2 || codes.length > 36) {
      errors.push("states must specify between 2 and 36 Indian state/UT codes");
    } else if (codes.some((c) => !INDIAN_STATE_CODES.has(c))) {
      errors.push("All state codes must be valid Indian state or UT codes");
    }
  }
  if (!q.indicator || typeof q.indicator !== "string" || !q.indicator.trim()) {
    errors.push("indicator query parameter is required");
  }
  if (q.year !== undefined) {
    const yr = Number(q.year);
    if (!Number.isInteger(yr) || yr < 1947 || yr > 2100) errors.push("year must be 1947..2100");
  }
  if (q.periodType !== undefined && !PERIOD_TYPES.includes(q.periodType)) {
    errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
}

// ---------- Category ----------
export const validateCategoryBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 100) {
      errors.push("name must be between 2 and 100 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Methodology ----------
function validateMethodologyFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 5 || body.name.trim().length > 180) {
      errors.push("name must be between 5 and 180 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 2000) {
      errors.push("description is required and must not exceed 2000 characters");
    }
  }
  if (isCreate || body.formulaDescription !== undefined) {
    if (typeof body.formulaDescription !== "string" || !body.formulaDescription.trim() || body.formulaDescription.trim().length > 1500) {
      errors.push("formulaDescription is required and must not exceed 1500 characters");
    }
  }
  if (isCreate || body.indicators !== undefined) {
    if (!Array.isArray(body.indicators) || body.indicators.length === 0) {
      errors.push("indicators must be a non-empty array");
    } else {
      let weightSum = 0;
      const seenSlugs = new Set();
      for (const item of body.indicators) {
        if (
          !item ||
          typeof item.indicatorSlug !== "string" ||
          !SLUG_RE.test(item.indicatorSlug.trim().toLowerCase()) ||
          typeof item.weight !== "number" ||
          !Number.isFinite(item.weight) ||
          item.weight <= 0 ||
          item.weight > 1
        ) {
          errors.push("Each indicator item requires indicatorSlug and weight in (0, 1]");
          break;
        }
        if (item.direction !== undefined && !["HIGHER_IS_BETTER", "LOWER_IS_BETTER"].includes(item.direction)) {
          errors.push("Indicator direction must be HIGHER_IS_BETTER or LOWER_IS_BETTER");
          break;
        }
        const s = item.indicatorSlug.trim().toLowerCase();
        if (seenSlugs.has(s)) {
          errors.push(`Duplicate indicatorSlug '${s}' in methodology`);
          break;
        }
        seenSlugs.add(s);
        weightSum += item.weight;
      }
      if (errors.length === 0 && Math.abs(weightSum - 1) > 0.001) {
        errors.push(`Methodology indicator weights must sum to 1.0 (got ${weightSum})`);
      }
    }
  }
  if (isCreate || body.normalizationMethod !== undefined) {
    if (!NORMALIZATION_METHODS.includes(body.normalizationMethod)) {
      errors.push(`normalizationMethod must be one of: ${NORMALIZATION_METHODS.join(", ")}`);
    }
  }
  if (isCreate || body.missingDataPolicy !== undefined) {
    if (!MISSING_DATA_POLICIES.includes(body.missingDataPolicy)) {
      errors.push(`missingDataPolicy must be one of: ${MISSING_DATA_POLICIES.join(", ")}`);
    }
  }
  if (body.tiePolicy !== undefined && !TIE_POLICIES.includes(body.tiePolicy)) {
    errors.push(`tiePolicy must be one of: ${TIE_POLICIES.join(", ")}`);
  }
  if (isCreate || body.geographicScope !== undefined) {
    if (!METHODOLOGY_SCOPES.includes(body.geographicScope)) {
      errors.push(`geographicScope must be one of: ${METHODOLOGY_SCOPES.join(", ")}`);
    }
  }
  validateOptDate(body.effectiveFrom, "effectiveFrom", errors);
  validateOptDate(body.effectiveTo, "effectiveTo", errors);
  if (body.sourceReferences !== undefined) {
    if (!Array.isArray(body.sourceReferences) || body.sourceReferences.some((r) => !r?.sourceName || !isSafeHttpUrl(r?.sourceUrl))) {
      errors.push("Each sourceReference must include sourceName and valid http(s) sourceUrl");
    }
  }
  return errors;
}

export const validateCreateMethodology = (req, _res, next) => {
  const errors = validateMethodologyFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateMethodology = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateMethodologyFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Ranking Index ----------
function validateRankingIndexFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 180) {
      errors.push("name must be between 3 and 180 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (body.seriesKey !== undefined && (typeof body.seriesKey !== "string" || !SLUG_RE.test(body.seriesKey.trim().toLowerCase()))) {
    errors.push("seriesKey must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 2000) {
      errors.push("description is required and must not exceed 2000 characters");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !mongoose.Types.ObjectId.isValid(body.category)) {
      errors.push("category must be a valid RankingCategory ObjectId");
    }
  }
  if (isCreate || body.publisher !== undefined) {
    if (typeof body.publisher !== "string" || !body.publisher.trim() || body.publisher.trim().length > 160) {
      errors.push("publisher is required and must not exceed 160 characters");
    }
  }
  validateOptUrl(body.methodologyUrl, "methodologyUrl", errors);
  if (body.methodologyRef !== undefined && body.methodologyRef !== null && !mongoose.Types.ObjectId.isValid(body.methodologyRef)) {
    errors.push("methodologyRef must be a valid RankingMethodology ObjectId");
  }
  if (isCreate || body.geographicScope !== undefined) {
    if (!RANKING_GEO_SCOPES.includes(body.geographicScope)) {
      errors.push(`geographicScope must be one of: ${RANKING_GEO_SCOPES.join(", ")}`);
    }
  }
  if (isCreate || body.rankingType !== undefined) {
    if (!RANKING_TYPES.includes(body.rankingType)) {
      errors.push(`rankingType must be one of: ${RANKING_TYPES.join(", ")}`);
    }
  }
  if (body.rankingDirection !== undefined && !RANKING_DIRECTIONS.includes(body.rankingDirection)) {
    errors.push(`rankingDirection must be one of: ${RANKING_DIRECTIONS.join(", ")}`);
  }
  if (body.valuationBasis !== undefined && !VALUATION_BASES.includes(body.valuationBasis)) {
    errors.push(`valuationBasis must be one of: ${VALUATION_BASES.join(", ")}`);
  }
  if (body.scaleBasis !== undefined && !SCALE_BASES.includes(body.scaleBasis)) {
    errors.push(`scaleBasis must be one of: ${SCALE_BASES.join(", ")}`);
  }
  if (isCreate || body.edition !== undefined) {
    if (typeof body.edition !== "string" || !body.edition.trim() || body.edition.trim().length > 60) {
      errors.push("edition is required and must not exceed 60 characters");
    }
  }
  if (isCreate || body.reportingYear !== undefined) {
    if (!Number.isInteger(body.reportingYear) || body.reportingYear < 1947 || body.reportingYear > 2100) {
      errors.push("reportingYear must be an integer between 1947 and 2100");
    }
  }
  validateOptDate(body.publicationDate, "publicationDate", errors);
  if (body.coverage !== undefined && body.coverage !== null) {
    if (!Number.isInteger(body.coverage) || body.coverage < 1) {
      errors.push("coverage must be a positive integer");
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
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors;
}

export const validateCreateRanking = (req, _res, next) => {
  const errors = validateRankingIndexFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateRanking = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateRankingIndexFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Ranking Entry ----------
function validateRankingEntryFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.entityType !== undefined) {
    if (!RANKING_ENTITY_TYPES.includes(body.entityType)) {
      errors.push(`entityType must be one of: ${RANKING_ENTITY_TYPES.join(", ")}`);
    }
  }
  if (body.entityType === "COUNTRY") {
    if (typeof body.countryCode !== "string" || !COUNTRY_CODE_RE.test(body.countryCode.trim().toUpperCase())) {
      errors.push("COUNTRY entry requires a valid 3-letter ISO alpha-3 countryCode");
    }
    if (typeof body.countryName !== "string" || !body.countryName.trim()) {
      errors.push("COUNTRY entry requires countryName");
    }
    if (body.stateCode || body.stateName) {
      errors.push("COUNTRY entry cannot include stateCode or stateName");
    }
  } else if (body.entityType === "STATE") {
    if (typeof body.stateCode !== "string" || !INDIAN_STATE_CODES.has(body.stateCode.trim().toUpperCase())) {
      errors.push("STATE entry requires a valid Indian stateCode");
    }
    if (typeof body.stateName !== "string" || !body.stateName.trim()) {
      errors.push("STATE entry requires stateName");
    }
    if (body.countryCode || body.countryName) {
      errors.push("STATE entry cannot include countryCode or countryName");
    }
  } else if (body.entityType === "REGION") {
    if (typeof body.regionName !== "string" || !body.regionName.trim()) {
      errors.push("REGION entry requires regionName");
    }
    if (body.countryCode || body.stateCode) {
      errors.push("REGION entry cannot include countryCode or stateCode");
    }
  }

  if (body.rank !== undefined && body.rank !== null) {
    if (!Number.isInteger(body.rank) || body.rank < 1) {
      errors.push("rank must be a positive integer (>= 1)");
    }
  }
  if (body.previousRank !== undefined && body.previousRank !== null) {
    if (!Number.isInteger(body.previousRank) || body.previousRank < 1) {
      errors.push("previousRank must be a positive integer (>= 1)");
    }
  }
  for (const numKey of ["score", "value"]) {
    if (body[numKey] !== undefined && body[numKey] !== null) {
      if (typeof body[numKey] !== "number" || !Number.isFinite(body[numKey])) {
        errors.push(`${numKey} must be a finite number`);
      }
    }
  }
  if (body.valuationBasis !== undefined && !VALUATION_BASES.includes(body.valuationBasis)) {
    errors.push(`valuationBasis must be one of: ${VALUATION_BASES.join(", ")}`);
  }
  if (body.scaleBasis !== undefined && !SCALE_BASES.includes(body.scaleBasis)) {
    errors.push(`scaleBasis must be one of: ${SCALE_BASES.join(", ")}`);
  }
  if (body.indicator !== undefined && body.indicator !== null && !mongoose.Types.ObjectId.isValid(body.indicator)) {
    errors.push("indicator must be a valid Indicator ObjectId");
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
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors;
}

export const validateCreateRankingEntry = (req, _res, next) => {
  const errors = validateRankingEntryFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateRankingEntry = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateRankingEntryFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateCalculateBody = (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  if (body.periodType !== undefined && !PERIOD_TYPES.includes(body.periodType)) {
    errors.push(`periodType must be one of: ${PERIOD_TYPES.join(", ")}`);
  }
  if (
    body.periodLabel !== undefined &&
    (typeof body.periodLabel !== "string" || !body.periodLabel.trim() || body.periodLabel.trim().length > 60)
  ) {
    errors.push("periodLabel must be a non-empty string up to 60 characters");
  }
  if (body.sourceName !== undefined && (typeof body.sourceName !== "string" || !body.sourceName.trim())) {
    errors.push("sourceName must be non-empty");
  }
  validateOptUrl(body.sourceUrl, "sourceUrl", errors);
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateVerificationStatusBody = (req, _res, next) => {
  const { verificationStatus } = req.body || {};
  if (!OBSERVATION_VERIFICATION_STATUSES.includes(verificationStatus)) {
    return failValidation(
      [`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`],
      next
    );
  }
  return next();
};

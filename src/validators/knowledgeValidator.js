import mongoose from "mongoose";
import { CONSTITUTION_LEGAL_STATUSES, PROVISION_TYPES } from "../models/ConstitutionProvision.js";
import { GEOMETRY_STATUSES, REGION_TYPES } from "../models/GeographicRegion.js";
import { DATE_PRECISIONS, HISTORICAL_PERIODS } from "../models/HistoricalEvent.js";
import { OBSERVATION_VERIFICATION_STATUSES } from "../models/Indicator.js";
import { INSTITUTION_TYPES } from "../models/Institution.js";
import { DIFFICULTY_LEVELS, KNOWLEDGE_CONTENT_TYPES } from "../models/KnowledgeArticle.js";
import {
  LAYER_AVAILABILITY_STATUSES,
  MAP_LAYER_SCOPES,
  MAP_LAYER_TYPES,
} from "../models/MapLayer.js";
import { ApiError } from "../utils/apiResponse.js";
import { INDIAN_STATE_CODES, validateStateCodeParam } from "./indicatorValidator.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./newsValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ARTICLE_NUM_RE = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const PART_OR_SCHED_RE = /^[A-Za-z0-9]+$/;
const REGION_CODE_RE = /^[A-Za-z0-9_-]{2,40}$/;
const MAX_GEOJSON_BYTES = 512 * 1024;

const FORBIDDEN_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
  "publicationStatus",
  "publishedAt",
  "status",
  "versionNumber",
  "versionHistory",
];

export { INDIAN_STATE_CODES, validateObjectIdParam, validateSlugParam, validateStateCodeParam };

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

function checkForbidden(body, errors) {
  const hit = FORBIDDEN_FIELDS.filter((f) => Object.prototype.hasOwnProperty.call(body, f));
  if (hit.length > 0) errors.push(`Cannot assign protected field(s): ${hit.join(", ")}`);
}

function validateSourceReferences(refs, errors, { required = false } = {}) {
  if (refs === undefined) {
    if (required) errors.push("sourceReferences array is required");
    return;
  }
  if (!Array.isArray(refs) || (required && refs.length === 0)) {
    errors.push("sourceReferences must be a non-empty array");
    return;
  }
  for (const r of refs) {
    if (!r || typeof r.sourceName !== "string" || !r.sourceName.trim() || !isSafeHttpUrl(r.sourceUrl)) {
      errors.push("Each sourceReference requires sourceName and a valid http(s) sourceUrl");
      return;
    }
    if (r.publishedAt !== undefined && r.publishedAt !== null && Number.isNaN(Date.parse(r.publishedAt))) {
      errors.push("sourceReference publishedAt must be a valid ISO date");
      return;
    }
  }
}

function validateObjectIdArray(val, fieldName, errors) {
  if (val === undefined) return;
  if (!Array.isArray(val) || val.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    errors.push(`${fieldName} must be an array of valid ObjectIds`);
  }
}

function validateOptDate(val, fieldName, errors) {
  if (val !== undefined && val !== null && Number.isNaN(Date.parse(String(val)))) {
    errors.push(`${fieldName} must be a valid ISO date`);
  }
}

function validateOptUrl(val, fieldName, errors) {
  if (val !== undefined && val !== "" && !isSafeHttpUrl(val)) {
    errors.push(`${fieldName} must be a valid http(s) URL`);
  }
}

function isValidCoordPair(pair) {
  return (
    Array.isArray(pair) &&
    pair.length >= 2 &&
    typeof pair[0] === "number" &&
    typeof pair[1] === "number" &&
    Number.isFinite(pair[0]) &&
    Number.isFinite(pair[1]) &&
    pair[0] >= -180 &&
    pair[0] <= 180 &&
    pair[1] >= -90 &&
    pair[1] <= 90
  );
}

function isValidRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  if (ring.some((pt) => !isValidCoordPair(pt))) return false;
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

function validateGeoJsonGeometry(geom, errors) {
  if (geom === undefined || geom === null) return;
  if (typeof geom !== "object") {
    errors.push("geometry must be a valid GeoJSON object");
    return;
  }
  const size = Buffer.byteLength(JSON.stringify(geom), "utf8");
  if (size > MAX_GEOJSON_BYTES) {
    errors.push(`geometry payload exceeds maximum size (${MAX_GEOJSON_BYTES} bytes)`);
    return;
  }
  if (!["Point", "Polygon", "MultiPolygon"].includes(geom.type)) {
    errors.push("geometry.type must be Point, Polygon, or MultiPolygon");
    return;
  }
  if (geom.type === "Point") {
    if (!isValidCoordPair(geom.coordinates)) {
      errors.push("Point geometry requires valid [longitude, latitude] coordinates");
    }
    return;
  }
  if (geom.type === "Polygon") {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0 || geom.coordinates.some((r) => !isValidRing(r))) {
      errors.push("Polygon geometry requires valid closed coordinate rings (>= 4 positions)");
    }
    return;
  }
  if (geom.type === "MultiPolygon") {
    if (
      !Array.isArray(geom.coordinates) ||
      geom.coordinates.length === 0 ||
      geom.coordinates.some(
        (poly) => !Array.isArray(poly) || poly.length === 0 || poly.some((r) => !isValidRing(r))
      )
    ) {
      errors.push("MultiPolygon geometry requires valid polygons with closed coordinate rings");
    }
  }
}

export function validateKnowledgeQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];
  if (q.page !== undefined) {
    const p = Number(q.page);
    if (!Number.isInteger(p) || p < 1) errors.push("page must be a positive integer");
  }
  if (q.limit !== undefined) {
    const l = Number(q.limit);
    if (!Number.isInteger(l) || l < 1 || l > 50) errors.push("limit must be between 1 and 50");
  }
  for (const k of ["search", "q", "category", "tag", "language", "location", "period", "amendment"]) {
    if (q[k] !== undefined && (typeof q[k] !== "string" || q[k].trim().length > 120)) {
      errors.push(`${k} must be a string up to 120 characters`);
    }
  }
  if (q.contentType !== undefined && !KNOWLEDGE_CONTENT_TYPES.includes(q.contentType)) {
    errors.push(`contentType must be one of: ${KNOWLEDGE_CONTENT_TYPES.join(", ")}`);
  }
  if (q.difficultyLevel !== undefined && !DIFFICULTY_LEVELS.includes(q.difficultyLevel)) {
    errors.push(`difficultyLevel must be one of: ${DIFFICULTY_LEVELS.join(", ")}`);
  }
  if (q.regionType !== undefined && !REGION_TYPES.includes(q.regionType)) {
    errors.push(`regionType must be one of: ${REGION_TYPES.join(", ")}`);
  }
  if (q.layerType !== undefined && !MAP_LAYER_TYPES.includes(q.layerType)) {
    errors.push(`layerType must be one of: ${MAP_LAYER_TYPES.join(", ")}`);
  }
  if (q.verificationStatus !== undefined && !OBSERVATION_VERIFICATION_STATUSES.includes(q.verificationStatus)) {
    errors.push(`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`);
  }
  if (q.legalStatus !== undefined && !CONSTITUTION_LEGAL_STATUSES.includes(String(q.legalStatus).trim().toUpperCase())) {
    errors.push(`legalStatus must be one of: ${CONSTITUTION_LEGAL_STATUSES.join(", ")}`);
  }
  if (q.partNumber !== undefined && !PART_OR_SCHED_RE.test(String(q.partNumber).trim())) {
    errors.push(`Invalid partNumber: ${q.partNumber}`);
  }
  if (q.institutionType !== undefined && !INSTITUTION_TYPES.includes(q.institutionType)) {
    errors.push(`institutionType must be one of: ${INSTITUTION_TYPES.join(", ")}`);
  }
  if (q.stateCode !== undefined && !INDIAN_STATE_CODES.has(String(q.stateCode).trim().toUpperCase())) {
    errors.push(`Invalid Indian state or UT code: ${q.stateCode}`);
  }
  for (const yrField of ["fromYear", "toYear", "year"]) {
    if (q[yrField] !== undefined) {
      const y = Number(q[yrField]);
      if (!Number.isInteger(y) || y < -5000 || y > 2100) {
        errors.push(`${yrField} must be an integer between -5000 and 2100`);
      }
    }
  }
  return errors.length > 0 ? failValidation(errors, next) : next();
}

export function validateArticleNumberParam(req, _res, next) {
  const num = String(req.params.articleNumber || "").trim().toUpperCase();
  if (!ARTICLE_NUM_RE.test(num) || num.length > 32) {
    return next(new ApiError(400, `Invalid constitutional article identifier: ${req.params.articleNumber}`));
  }
  req.params.articleNumber = num;
  return next();
}

export function validatePartOrScheduleParam(paramName) {
  return (req, _res, next) => {
    const val = String(req.params[paramName] || "").trim().toUpperCase();
    if (!PART_OR_SCHED_RE.test(val) || val.length > 24) {
      return next(new ApiError(400, `Invalid ${paramName}: ${req.params[paramName]}`));
    }
    req.params[paramName] = val;
    return next();
  };
}

export function validateRegionCodeParam(paramName = "code") {
  return (req, _res, next) => {
    const val = String(req.params[paramName] || "").trim().toUpperCase();
    if (!REGION_CODE_RE.test(val)) {
      return next(new ApiError(400, `Invalid region code: ${req.params[paramName]}`));
    }
    req.params[paramName] = val;
    return next();
  };
}

export const validateKnowledgeCategoryBody = ({ isCreate = true } = {}) => (req, _res, next) => {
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
  if (body.parentCategory !== undefined && body.parentCategory !== null && !mongoose.Types.ObjectId.isValid(body.parentCategory)) {
    errors.push("parentCategory must be a valid KnowledgeCategory ObjectId");
  }
  if (body.displayOrder !== undefined && (!Number.isInteger(body.displayOrder) || body.displayOrder < 0)) {
    errors.push("displayOrder must be a non-negative integer");
  }
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateKnowledgeArticleBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.summary !== undefined) {
    if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.trim().length > 800) {
      errors.push("summary is required and must not exceed 800 characters");
    }
  }
  if (isCreate || body.content !== undefined) {
    if (typeof body.content !== "string" || !body.content.trim()) errors.push("content is required");
  }
  if (isCreate || body.category !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(body.category)) errors.push("category must be a valid KnowledgeCategory ObjectId");
  }
  if (body.subCategory !== undefined && body.subCategory !== null && !mongoose.Types.ObjectId.isValid(body.subCategory)) {
    errors.push("subCategory must be a valid KnowledgeCategory ObjectId");
  }
  if (body.contentType !== undefined && !KNOWLEDGE_CONTENT_TYPES.includes(body.contentType)) {
    errors.push(`contentType must be one of: ${KNOWLEDGE_CONTENT_TYPES.join(", ")}`);
  }
  if (body.difficultyLevel !== undefined && !DIFFICULTY_LEVELS.includes(body.difficultyLevel)) {
    errors.push(`difficultyLevel must be one of: ${DIFFICULTY_LEVELS.join(", ")}`);
  }
  validateOptUrl(body.featuredImage, "featuredImage", errors);
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  for (const refKey of [
    "dataSources",
    "relatedArticles",
    "relatedIndicators",
    "relatedNews",
    "relatedPolicies",
    "relatedRankings",
    "relatedPromises",
  ]) {
    validateObjectIdArray(body[refKey], refKey, errors);
  }
  if (body.relatedStates !== undefined) {
    if (!Array.isArray(body.relatedStates) || body.relatedStates.some((s) => !INDIAN_STATE_CODES.has(String(s).trim().toUpperCase()))) {
      errors.push("relatedStates must contain valid Indian state or UT codes");
    }
  }
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateConstitutionBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.provisionType !== undefined) {
    if (!PROVISION_TYPES.includes(body.provisionType)) {
      errors.push(`provisionType must be one of: ${PROVISION_TYPES.join(", ")}`);
    }
  }
  if (body.provisionType === "ARTICLE" && !body.articleNumber) {
    errors.push("ARTICLE provision requires articleNumber (e.g. '21A', '239AA')");
  }
  if (body.provisionType === "PART" && !body.partNumber) {
    errors.push("PART provision requires partNumber (e.g. 'III', 'IVA')");
  }
  if (body.provisionType === "SCHEDULE" && !body.scheduleNumber) {
    errors.push("SCHEDULE provision requires scheduleNumber (e.g. 'VII', 'VIII')");
  }
  if (body.articleNumber !== undefined && body.articleNumber !== "" && !ARTICLE_NUM_RE.test(String(body.articleNumber).trim())) {
    errors.push("articleNumber must be an alphanumeric identifier (e.g. 21A, 239AA)");
  }
  if (isCreate || body.originalText !== undefined) {
    if (typeof body.originalText !== "string" || !body.originalText.trim()) {
      errors.push("Official constitutional originalText is required");
    }
  }
  if (body.legalStatus !== undefined && !CONSTITUTION_LEGAL_STATUSES.includes(body.legalStatus)) {
    errors.push(`legalStatus must be one of: ${CONSTITUTION_LEGAL_STATUSES.join(", ")}`);
  }
  validateOptDate(body.commencementDate, "commencementDate", errors);
  validateOptDate(body.repealedDate, "repealedDate", errors);
  if (body.amendmentHistory !== undefined) {
    if (
      !Array.isArray(body.amendmentHistory) ||
      body.amendmentHistory.some(
        (a) =>
          !a?.amendmentNumber ||
          !Number.isInteger(a.amendmentYear) ||
          !a.summary ||
          !a.sourceName ||
          !isSafeHttpUrl(a.sourceUrl) ||
          (a.effectiveDate !== undefined && a.effectiveDate !== null && Number.isNaN(Date.parse(String(a.effectiveDate))))
      )
    ) {
      errors.push("Each amendmentHistory entry requires amendmentNumber, amendmentYear, summary, sourceName, and valid sourceUrl");
    }
  }
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  validateObjectIdArray(body.relatedProvisions, "relatedProvisions", errors);
  validateObjectIdArray(body.relatedInstitutions, "relatedInstitutions", errors);
  validateObjectIdArray(body.dataSources, "dataSources", errors);
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateHistoricalEventBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 3 || body.title.trim().length > 200) {
      errors.push("title must be between 3 and 200 characters");
    }
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim()) {
      errors.push("description is required");
    }
  }
  if (isCreate || body.period !== undefined) {
    if (!HISTORICAL_PERIODS.includes(body.period)) {
      errors.push(`period must be one of: ${HISTORICAL_PERIODS.join(", ")}`);
    }
  }
  if (isCreate || body.datePrecision !== undefined) {
    if (!DATE_PRECISIONS.includes(body.datePrecision)) {
      errors.push(`datePrecision must be one of: ${DATE_PRECISIONS.join(", ")}`);
    }
  }
  if (isCreate || body.displayDateLabel !== undefined) {
    if (typeof body.displayDateLabel !== "string" || !body.displayDateLabel.trim() || body.displayDateLabel.trim().length > 120) {
      errors.push("displayDateLabel is required and must not exceed 120 characters");
    }
  }
  if (body.datePrecision === "EXACT" && body.isDateUncertain === true) {
    errors.push("EXACT datePrecision cannot be combined with isDateUncertain=true");
  }
  if (body.datePrecision === "UNCERTAIN" && body.isDateUncertain === false) {
    errors.push("UNCERTAIN datePrecision cannot set isDateUncertain=false");
  }
  if (typeof body.startYear === "number" && typeof body.endYear === "number" && body.startYear > body.endYear) {
    errors.push("startYear cannot be greater than endYear");
  }
  validateOptDate(body.eventDate, "eventDate", errors);
  validateOptDate(body.eventEndDate, "eventEndDate", errors);
  if (body.stateCode !== undefined && body.stateCode !== "" && !INDIAN_STATE_CODES.has(String(body.stateCode).trim().toUpperCase())) {
    errors.push(`Invalid Indian stateCode: ${body.stateCode}`);
  }
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  validateObjectIdArray(body.relatedEvents, "relatedEvents", errors);
  validateObjectIdArray(body.relatedInstitutions, "relatedInstitutions", errors);
  validateObjectIdArray(body.relatedPoliticians, "relatedPoliticians", errors);
  validateObjectIdArray(body.dataSources, "dataSources", errors);
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateInstitutionBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 180) {
      errors.push("name must be between 3 and 180 characters");
    }
  }
  if (isCreate || body.institutionType !== undefined) {
    if (!INSTITUTION_TYPES.includes(body.institutionType)) {
      errors.push(`institutionType must be one of: ${INSTITUTION_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim()) errors.push("description is required");
  }
  validateOptUrl(body.officialWebsite, "officialWebsite", errors);
  validateOptDate(body.establishmentDate, "establishmentDate", errors);
  if (body.parentInstitution !== undefined && body.parentInstitution !== null && !mongoose.Types.ObjectId.isValid(body.parentInstitution)) {
    errors.push("parentInstitution must be a valid Institution ObjectId");
  }
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  validateObjectIdArray(body.relatedArticles, "relatedArticles", errors);
  validateObjectIdArray(body.relatedPolicies, "relatedPolicies", errors);
  validateObjectIdArray(body.dataSources, "dataSources", errors);
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateRegionBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160) {
      errors.push("name must be between 2 and 160 characters");
    }
  }
  if (isCreate || body.regionType !== undefined) {
    if (!REGION_TYPES.includes(body.regionType)) {
      errors.push(`regionType must be one of: ${REGION_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.code !== undefined) {
    if (typeof body.code !== "string" || !REGION_CODE_RE.test(body.code.trim().toUpperCase())) {
      errors.push("code must be a valid alphanumeric region identifier");
    }
  }
  if (body.regionType === "STATE" || body.regionType === "UNION_TERRITORY") {
    const code = String(body.stateCode || body.code || "").trim().toUpperCase();
    if (!INDIAN_STATE_CODES.has(code)) {
      errors.push(`Invalid Phase 4 Indian state/UT code: ${code}`);
    }
  }
  if (body.regionType === "DISTRICT") {
    if (!body.parentRegion || !mongoose.Types.ObjectId.isValid(body.parentRegion)) {
      errors.push("DISTRICT region requires a valid parentRegion ObjectId");
    }
    if (!body.stateCode || !INDIAN_STATE_CODES.has(String(body.stateCode).trim().toUpperCase())) {
      errors.push("DISTRICT region requires a valid stateCode");
    }
  }
  if (body.latitude !== undefined && body.latitude !== null) {
    if (typeof body.latitude !== "number" || !Number.isFinite(body.latitude) || body.latitude < -90 || body.latitude > 90) {
      errors.push("latitude must be a finite number between -90 and 90");
    }
  }
  if (body.longitude !== undefined && body.longitude !== null) {
    if (typeof body.longitude !== "number" || !Number.isFinite(body.longitude) || body.longitude < -180 || body.longitude > 180) {
      errors.push("longitude must be a finite number between -180 and 180");
    }
  }
  if (body.geometryStatus !== undefined && !GEOMETRY_STATUSES.includes(body.geometryStatus)) {
    errors.push(`geometryStatus must be one of: ${GEOMETRY_STATUSES.join(", ")}`);
  }
  validateGeoJsonGeometry(body.geometry, errors);
  if (body.geometryStatus === "VERIFIED_BOUNDARY" && (!body.geometry || !body.geometrySource || !body.geometryVersion)) {
    errors.push("VERIFIED_BOUNDARY requires geometry, geometrySource, and geometryVersion");
  }
  validateOptDate(body.boundaryEffectiveDate, "boundaryEffectiveDate", errors);
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  validateObjectIdArray(body.dataSources, "dataSources", errors);
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateMapLayerBody = ({ isCreate = true } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 160) {
      errors.push("name must be between 3 and 160 characters");
    }
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 1500) {
      errors.push("description is required and must not exceed 1500 characters");
    }
  }
  if (isCreate || body.layerType !== undefined) {
    if (!MAP_LAYER_TYPES.includes(body.layerType)) {
      errors.push(`layerType must be one of: ${MAP_LAYER_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.geographicScope !== undefined) {
    if (!MAP_LAYER_SCOPES.includes(body.geographicScope)) {
      errors.push(`geographicScope must be one of: ${MAP_LAYER_SCOPES.join(", ")}`);
    }
  }
  if (body.availabilityStatus !== undefined && !LAYER_AVAILABILITY_STATUSES.includes(body.availabilityStatus)) {
    errors.push(`availabilityStatus must be one of: ${LAYER_AVAILABILITY_STATUSES.join(", ")}`);
  }
  for (const idField of ["dataSource", "indicator", "rankingIndex"]) {
    if (body[idField] !== undefined && body[idField] !== null && !mongoose.Types.ObjectId.isValid(body[idField])) {
      errors.push(`${idField} must be a valid ObjectId`);
    }
  }
  validateSourceReferences(body.sourceReferences, errors, { required: isCreate });
  if (!isCreate && Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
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

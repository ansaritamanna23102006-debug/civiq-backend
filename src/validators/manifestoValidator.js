import mongoose from "mongoose";
import { CLAIM_CATEGORIES, FACT_CHECK_VERDICTS, FACT_CHECK_WORKFLOW_STATUSES } from "../models/FactCheck.js";
import { OBSERVATION_VERIFICATION_STATUSES } from "../models/Indicator.js";
import {
  PROMISE_CATEGORIES,
  PROMISE_GEOGRAPHICAL_SCOPES,
  PROMISE_IMPLEMENTATION_STATUSES,
} from "../models/ManifestoPromise.js";
import { EVIDENCE_DIRECTIONS, EVIDENCE_TYPES } from "../models/PromiseEvidence.js";
import { ApiError } from "../utils/apiResponse.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_SORT_ORDER = new Set(["asc", "desc"]);

const FORBIDDEN_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
  "reviewedBy",
  "reviewedAt",
  "publishedAt",
  "workflowStatus",
  "status",
  "statusHistory",
  "versionHistory",
  "reviewHistory",
  "evidenceStatus",
  "isArchived",
];

export { validateObjectIdParam, validateSlugParam };

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

function checkForbidden(body, errors) {
  const forbidden = FORBIDDEN_FIELDS.filter((f) =>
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

function validateSourceRefs(refs, fieldName, errors) {
  if (!Array.isArray(refs) || refs.length > 20) {
    errors.push(`${fieldName} must be an array up to 20 entries`);
    return;
  }
  for (const r of refs) {
    if (!r || typeof r.sourceName !== "string" || !r.sourceName.trim() || !isSafeHttpUrl(r.sourceUrl)) {
      errors.push(`Each item in ${fieldName} must include sourceName and valid http(s) sourceUrl`);
      break;
    }
  }
}

export function validateManifestoQuery(req, _res, next) {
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
  for (const key of ["search", "party", "politicalParty", "sector", "state", "language", "election"]) {
    if (q[key] !== undefined && (typeof q[key] !== "string" || !q[key].trim() || q[key].trim().length > 100)) {
      errors.push(`${key} must be a non-empty string up to 100 characters`);
    }
  }
  if (q.category !== undefined && !PROMISE_CATEGORIES.includes(q.category.toUpperCase())) {
    errors.push(`category must be one of: ${PROMISE_CATEGORIES.join(", ")}`);
  }
  if (q.implementationStatus !== undefined && !PROMISE_IMPLEMENTATION_STATUSES.includes(q.implementationStatus)) {
    errors.push(`implementationStatus must be one of: ${PROMISE_IMPLEMENTATION_STATUSES.join(", ")}`);
  }
  if (q.verificationStatus !== undefined && !OBSERVATION_VERIFICATION_STATUSES.includes(q.verificationStatus)) {
    errors.push(`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`);
  }
  if (q.workflowStatus !== undefined && !FACT_CHECK_WORKFLOW_STATUSES.includes(q.workflowStatus)) {
    errors.push(`workflowStatus must be one of: ${FACT_CHECK_WORKFLOW_STATUSES.join(", ")}`);
  }
  if (q.claimCategory !== undefined && !CLAIM_CATEGORIES.includes(q.claimCategory.toUpperCase())) {
    errors.push(`claimCategory must be one of: ${CLAIM_CATEGORIES.join(", ")}`);
  }
  if (q.verdict !== undefined && !FACT_CHECK_VERDICTS.includes(q.verdict)) {
    errors.push(`verdict must be one of: ${FACT_CHECK_VERDICTS.join(", ")}`);
  }
  for (const yrKey of ["year", "electionYear"]) {
    if (q[yrKey] !== undefined) {
      const yr = Number(q[yrKey]);
      if (!Number.isInteger(yr) || yr < 1947 || yr > 2100) {
        errors.push(`${yrKey} must be an integer between 1947 and 2100`);
      }
    }
  }
  if (q.sortOrder !== undefined && !ALLOWED_SORT_ORDER.has(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
}

export function validateCompareQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (!q.partyIds || typeof q.partyIds !== "string") {
    errors.push("partyIds query parameter is required (comma-separated ObjectIds)");
  } else {
    const ids = q.partyIds
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length < 2 || ids.length > 5) {
      errors.push("partyIds must specify between 2 and 5 unique political party IDs");
    } else if (new Set(ids).size !== ids.length) {
      errors.push("partyIds must not contain duplicate party IDs");
    } else if (ids.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      errors.push("All partyIds must be valid PoliticalParty ObjectIds");
    }
  }

  if (q.category !== undefined && !PROMISE_CATEGORIES.includes(q.category.toUpperCase())) {
    errors.push(`category must be one of: ${PROMISE_CATEGORIES.join(", ")}`);
  }
  if (q.electionYear !== undefined) {
    const yr = Number(q.electionYear);
    if (!Number.isInteger(yr) || yr < 1947 || yr > 2100) {
      errors.push("electionYear must be an integer between 1947 and 2100");
    }
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
}

// ---------- Manifesto ----------
function validateManifestoFields(body, { isCreate }) {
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
  if (isCreate || body.politicalParty !== undefined) {
    if (typeof body.politicalParty !== "string" || !mongoose.Types.ObjectId.isValid(body.politicalParty)) {
      errors.push("politicalParty must be a valid PoliticalParty ObjectId");
    }
  }
  if (isCreate || body.election !== undefined) {
    if (typeof body.election !== "string" || !mongoose.Types.ObjectId.isValid(body.election)) {
      errors.push("election must be a valid Election ObjectId");
    }
  }
  if (body.electionYear !== undefined) {
    if (!Number.isInteger(body.electionYear) || body.electionYear < 1947 || body.electionYear > 2100) {
      errors.push("electionYear must be an integer between 1947 and 2100");
    }
  }
  if (body.manifestoVersion !== undefined && (typeof body.manifestoVersion !== "string" || !body.manifestoVersion.trim() || body.manifestoVersion.trim().length > 40)) {
    errors.push("manifestoVersion must be a non-empty string up to 40 characters");
  }
  if (isCreate || body.summary !== undefined) {
    if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.trim().length > 1000) {
      errors.push("summary is required and must not exceed 1000 characters");
    }
  }
  validateOptUrl(body.documentUrl, "documentUrl", errors);
  validateOptDate(body.publicationDate, "publicationDate", errors);
  if (body.categories !== undefined) {
    if (!Array.isArray(body.categories) || body.categories.some((c) => typeof c !== "string" || !PROMISE_CATEGORIES.includes(c.trim().toUpperCase()))) {
      errors.push(`categories must be an array of valid categories: ${PROMISE_CATEGORIES.join(", ")}`);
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

export const validateCreateManifesto = (req, _res, next) => {
  const errors = validateManifestoFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateManifesto = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateManifestoFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Promise Comparison Mapping ----------
export const validateCreateComparison = (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  checkForbidden(body, errors);

  if (typeof body.topicTitle !== "string" || body.topicTitle.trim().length < 5 || body.topicTitle.trim().length > 200) {
    errors.push("topicTitle must be between 5 and 200 characters");
  }
  if (typeof body.category !== "string" || !PROMISE_CATEGORIES.includes(body.category.toUpperCase())) {
    errors.push(`category must be one of: ${PROMISE_CATEGORIES.join(", ")}`);
  }
  if (!Array.isArray(body.promises) || body.promises.length < 2 || body.promises.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    errors.push("promises must be an array of at least 2 valid ManifestoPromise ObjectIds");
  }
  if (typeof body.methodology !== "string" || !body.methodology.trim() || body.methodology.trim().length > 1000) {
    errors.push("methodology is required and must not exceed 1000 characters");
  }
  if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
    errors.push("sourceName is required");
  }
  if (!isSafeHttpUrl(body.sourceUrl)) {
    errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Promise ----------
function validatePromiseFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.manifesto !== undefined) {
    if (typeof body.manifesto !== "string" || !mongoose.Types.ObjectId.isValid(body.manifesto)) {
      errors.push("manifesto must be a valid PartyManifesto ObjectId");
    }
  }
  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 2500) {
      errors.push("description is required and must not exceed 2500 characters");
    }
  }
  if (isCreate || body.category !== undefined) {
    if (typeof body.category !== "string" || !PROMISE_CATEGORIES.includes(body.category.toUpperCase())) {
      errors.push(`category must be one of: ${PROMISE_CATEGORIES.join(", ")}`);
    }
  }
  if (body.geographicalScope !== undefined && !PROMISE_GEOGRAPHICAL_SCOPES.includes(body.geographicalScope)) {
    errors.push(`geographicalScope must be one of: ${PROMISE_GEOGRAPHICAL_SCOPES.join(", ")}`);
  }
  for (const numField of ["targetValue", "baselineValue"]) {
    if (body[numField] !== undefined && body[numField] !== null) {
      if (typeof body[numField] !== "number" || !Number.isFinite(body[numField])) {
        errors.push(`${numField} must be a finite number`);
      }
    }
  }
  if (body.baselineYear !== undefined && body.baselineYear !== null) {
    if (!Number.isInteger(body.baselineYear) || body.baselineYear < 1947 || body.baselineYear > 2100) {
      errors.push("baselineYear must be an integer between 1947 and 2100");
    }
  }
  validateOptDate(body.targetDate, "targetDate", errors);
  if (body.progressPercentage !== undefined && body.progressPercentage !== null) {
    if (typeof body.progressPercentage !== "number" || !Number.isFinite(body.progressPercentage) || body.progressPercentage < 0 || body.progressPercentage > 100) {
      errors.push("progressPercentage must be between 0 and 100");
    } else if (typeof body.progressMethodology !== "string" || !body.progressMethodology.trim()) {
      errors.push("progressMethodology is required when progressPercentage is specified");
    }
  }
  if (body.implementationStatus !== undefined) {
    errors.push("Use POST /admin/promises/:id/status to change implementationStatus");
  }
  if (isCreate || body.sourceQuote !== undefined) {
    if (typeof body.sourceQuote !== "string" || !body.sourceQuote.trim() || body.sourceQuote.trim().length > 1500) {
      errors.push("Original manifesto sourceQuote is required and must not exceed 1500 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  return errors;
}

export const validateCreatePromise = (req, _res, next) => {
  const errors = validatePromiseFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdatePromise = (req, _res, next) => {
  const body = req.body || {};
  const errors = validatePromiseFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validatePromiseStatusBody = (req, _res, next) => {
  const body = req.body || {};
  const errors = [];

  if (!PROMISE_IMPLEMENTATION_STATUSES.includes(body.implementationStatus)) {
    errors.push(`implementationStatus must be one of: ${PROMISE_IMPLEMENTATION_STATUSES.join(", ")}`);
  }
  if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 600) {
    errors.push("reason is required to record a traceable status update");
  }
  if (body.progressPercentage !== undefined && body.progressPercentage !== null) {
    if (typeof body.progressPercentage !== "number" || !Number.isFinite(body.progressPercentage) || body.progressPercentage < 0 || body.progressPercentage > 100) {
      errors.push("progressPercentage must be between 0 and 100");
    } else if (typeof body.progressMethodology !== "string" || !body.progressMethodology.trim()) {
      errors.push("progressMethodology is required when setting progressPercentage");
    }
  }
  if (body.evidenceIds !== undefined) {
    if (!Array.isArray(body.evidenceIds) || body.evidenceIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      errors.push("evidenceIds must be an array of valid PromiseEvidence ObjectIds");
    }
  }

  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Evidence ----------
function validateEvidenceFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.evidenceType !== undefined) {
    if (!EVIDENCE_TYPES.includes(body.evidenceType)) {
      errors.push(`evidenceType must be one of: ${EVIDENCE_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 2000) {
      errors.push("description is required and must not exceed 2000 characters");
    }
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  validateOptDate(body.publicationDate, "publicationDate", errors);
  if (body.geographicalScope !== undefined && !PROMISE_GEOGRAPHICAL_SCOPES.includes(body.geographicalScope)) {
    errors.push(`geographicalScope must be one of: ${PROMISE_GEOGRAPHICAL_SCOPES.join(", ")}`);
  }
  if (isCreate || body.evidenceDirection !== undefined) {
    if (!EVIDENCE_DIRECTIONS.includes(body.evidenceDirection)) {
      errors.push(`evidenceDirection must be one of: ${EVIDENCE_DIRECTIONS.join(", ")}`);
    }
  }
  return errors;
}

export const validateCreateEvidence = (req, _res, next) => {
  const errors = validateEvidenceFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateEvidence = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateEvidenceFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Fact Check ----------
function validateFactCheckFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.claim !== undefined) {
    if (typeof body.claim !== "string" || body.claim.trim().length < 8 || body.claim.trim().length > 600) {
      errors.push("claim must be between 8 and 600 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.claimDescription !== undefined) {
    if (typeof body.claimDescription !== "string" || !body.claimDescription.trim() || body.claimDescription.trim().length > 2000) {
      errors.push("claimDescription is required and must not exceed 2000 characters");
    }
  }
  if (isCreate || body.claimantName !== undefined) {
    if (typeof body.claimantName !== "string" || !body.claimantName.trim() || body.claimantName.trim().length > 140) {
      errors.push("claimantName is required and must not exceed 140 characters");
    }
  }
  if (body.politicalParty !== undefined && body.politicalParty !== null && !mongoose.Types.ObjectId.isValid(body.politicalParty)) {
    errors.push("politicalParty must be a valid PoliticalParty ObjectId");
  }
  validateOptDate(body.claimDate, "claimDate", errors);
  if (isCreate || body.claimSourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.claimSourceUrl)) errors.push("claimSourceUrl must be a valid http(s) URL");
  }
  if (body.claimCategory !== undefined && (typeof body.claimCategory !== "string" || !CLAIM_CATEGORIES.includes(body.claimCategory.toUpperCase()))) {
    errors.push(`claimCategory must be one of: ${CLAIM_CATEGORIES.join(", ")}`);
  }
  if (body.verdict !== undefined && body.verdict !== null && !FACT_CHECK_VERDICTS.includes(body.verdict)) {
    errors.push(`verdict must be one of: ${FACT_CHECK_VERDICTS.join(", ")}`);
  }
  if (body.evidence !== undefined) {
    if (!Array.isArray(body.evidence) || body.evidence.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      errors.push("evidence must be an array of valid PromiseEvidence ObjectIds");
    }
  }
  if (body.relatedManifestoPromises !== undefined) {
    if (!Array.isArray(body.relatedManifestoPromises) || body.relatedManifestoPromises.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      errors.push("relatedManifestoPromises must be an array of valid ManifestoPromise ObjectIds");
    }
  }
  if (body.sourceReferences !== undefined) {
    validateSourceRefs(body.sourceReferences, "sourceReferences", errors);
  }
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  return errors;
}

export const validateCreateFactCheck = (req, _res, next) => {
  const errors = validateFactCheckFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateFactCheck = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateFactCheckFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateFactCheckActionBody = ({ requireReason = false } = {}) => (req, _res, next) => {
  const body = req.body || {};
  const errors = [];
  if (requireReason && (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 800)) {
    errors.push("reason is required");
  } else if (body.reason !== undefined && (typeof body.reason !== "string" || body.reason.trim().length > 800)) {
    errors.push("reason must be a string up to 800 characters");
  }
  if (body.needsRevision !== undefined && typeof body.needsRevision !== "boolean") {
    errors.push("needsRevision must be a boolean");
  }
  if (body.evidenceConsidered !== undefined) {
    if (!Array.isArray(body.evidenceConsidered) || body.evidenceConsidered.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      errors.push("evidenceConsidered must be an array of valid PromiseEvidence ObjectIds");
    }
  }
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

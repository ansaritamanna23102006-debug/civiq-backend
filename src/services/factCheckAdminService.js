import DataSource from "../models/DataSource.js";
import FactCheck from "../models/FactCheck.js";
import ManifestoPromise from "../models/ManifestoPromise.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PromiseEvidence from "../models/PromiseEvidence.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";

const FACT_CHECK_FIELDS = [
  "claim",
  "claimDescription",
  "claimantName",
  "claimantRole",
  "politicalParty",
  "claimDate",
  "claimSourceUrl",
  "claimCategory",
  "context",
  "investigationSummary",
  "methodology",
  "verdict",
  "verdictExplanation",
  "evidence",
  "relatedManifestoPromises",
  "sourceReferences",
  "dataSource",
  "isActive",
];
const FACT_CHECK_SENSITIVE = FACT_CHECK_FIELDS.filter((f) => f !== "isActive");

function pickFields(source, allowed) {
  const out = {};
  for (const k of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, k) && source[k] !== undefined) out[k] = source[k];
  }
  return out;
}

function buildAdminPagination(query = {}, defaultLimit = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function hasChanged(doc, updates, fields, dateKeys = new Set()) {
  return fields.some((f) => {
    if (!Object.prototype.hasOwnProperty.call(updates, f)) return false;
    if (dateKeys.has(f)) {
      const nextMs = updates[f] ? new Date(updates[f]).getTime() : null;
      const curMs = doc[f] ? new Date(doc[f]).getTime() : null;
      return nextMs !== curMs;
    }
    return JSON.stringify(updates[f]) !== JSON.stringify(doc[f]);
  });
}

async function assertReferencesExist(payload) {
  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }
  if (payload.politicalParty) {
    const party = await PoliticalParty.findById(payload.politicalParty).lean();
    if (!party) throw new ApiError(404, "Referenced political party not found");
  }
  if (Array.isArray(payload.evidence) && payload.evidence.length > 0) {
    const uniqueEv = [...new Set(payload.evidence.map(String))];
    const count = await PromiseEvidence.countDocuments({ _id: { $in: uniqueEv } });
    if (count !== uniqueEv.length) throw new ApiError(404, "One or more referenced evidence records do not exist");
  }
  if (Array.isArray(payload.relatedManifestoPromises) && payload.relatedManifestoPromises.length > 0) {
    const uniquePr = [...new Set(payload.relatedManifestoPromises.map(String))];
    const count = await ManifestoPromise.countDocuments({ _id: { $in: uniquePr } });
    if (count !== uniquePr.length) {
      throw new ApiError(404, "One or more referenced manifesto promises do not exist");
    }
  }
}

export async function listAdminFactChecks(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.workflowStatus) filter.workflowStatus = query.workflowStatus;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.verdict) filter.verdict = query.verdict;
  if (query.claimCategory) filter.claimCategory = query.claimCategory.toUpperCase();
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [factChecks, total] = await Promise.all([
    FactCheck.find(filter)
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "createdBy updatedBy reviewedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FactCheck.countDocuments(filter),
  ]);
  return { factChecks, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function getAdminFactCheckById(id) {
  const fc = await FactCheck.findById(id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "evidence", select: "title evidenceType evidenceDirection sourceUrl verificationStatus" })
    .populate({ path: "createdBy updatedBy reviewedBy verifiedBy", select: "fullName email role" })
    .lean();
  if (!fc) throw new ApiError(404, "Fact-check record not found");
  return fc;
}

export async function createFactCheck(payload, adminUserId) {
  await assertReferencesExist(payload);
  const safe = pickFields(payload, FACT_CHECK_FIELDS);
  if (safe.claimCategory) safe.claimCategory = safe.claimCategory.toUpperCase();

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.claim.slice(0, 80), (c) => FactCheck.exists({ slug: c }));
  if (await FactCheck.exists({ slug })) throw new ApiError(409, "FactCheck slug already exists");

  const doc = await FactCheck.create({
    ...safe,
    slug,
    workflowStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    reviewedBy: null,
    reviewedAt: null,
    verifiedBy: null,
    verifiedAt: null,
    publishedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return FactCheck.findById(doc._id)
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateFactCheck(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");
  await assertReferencesExist(payload);

  const safeUpdates = pickFields(payload, FACT_CHECK_FIELDS);
  if (safeUpdates.claimCategory) safeUpdates.claimCategory = safeUpdates.claimCategory.toUpperCase();

  const substantive = hasChanged(doc, safeUpdates, FACT_CHECK_SENSITIVE, new Set(["claimDate"]));
  const prevWorkflow = doc.workflowStatus;
  const prevVerdict = doc.verdict;

  if (substantive && (prevWorkflow === "PUBLISHED" || (prevWorkflow === "VERIFIED" && doc.publishedAt))) {
    doc.publishedVersions.push({
      versionNumber: doc.versionNumber || 1,
      claim: doc.claim,
      claimDescription: doc.claimDescription,
      verdict: doc.verdict,
      verdictExplanation: doc.verdictExplanation,
      investigationSummary: doc.investigationSummary,
      methodology: doc.methodology,
      evidence: [...(doc.evidence || [])],
      sourceReferences: (doc.sourceReferences || []).map((r) => ({
        sourceName: r.sourceName,
        sourceUrl: r.sourceUrl,
      })),
      publishedAt: doc.publishedAt,
      verifiedBy: doc.verifiedBy,
      verifiedAt: doc.verifiedAt,
      supersededAt: new Date(),
      supersededBy: adminUserId,
    });
    doc.versionNumber = (doc.versionNumber || 1) + 1;
  }

  Object.assign(doc, safeUpdates);

  if (substantive && (prevWorkflow === "VERIFIED" || prevWorkflow === "PUBLISHED" || prevWorkflow === "UNDER_REVIEW")) {
    doc.workflowStatus = "NEEDS_REVISION";
    doc.verificationStatus = "PENDING";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.reviewHistory.push({
      action: "EDIT_RESET",
      reviewer: adminUserId,
      previousWorkflowStatus: prevWorkflow,
      newWorkflowStatus: "NEEDS_REVISION",
      previousVerdict: prevVerdict,
      newVerdict: doc.verdict,
      reason: "Substantive revision after review/publication triggered re-verification",
      evidenceConsidered: doc.evidence || [],
      reviewedAt: new Date(),
    });
  }

  doc.updatedBy = adminUserId;
  await doc.save();

  return FactCheck.findById(doc._id)
    .populate({ path: "createdBy updatedBy reviewedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function submitFactCheckForReview(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");
  if (doc.workflowStatus !== "DRAFT" && doc.workflowStatus !== "NEEDS_REVISION") {
    throw new ApiError(
      400,
      `Only DRAFT or NEEDS_REVISION fact-checks can be submitted for review (current: '${doc.workflowStatus}')`
    );
  }

  if (
    !doc.claimSourceUrl ||
    !isSafeHttpUrl(doc.claimSourceUrl) ||
    !doc.investigationSummary ||
    !doc.methodology ||
    !doc.verdict ||
    !doc.verdictExplanation
  ) {
    throw new ApiError(
      400,
      "claimSourceUrl, investigationSummary, methodology, verdict, and verdictExplanation are required before review submission"
    );
  }

  const prev = doc.workflowStatus;
  doc.workflowStatus = "UNDER_REVIEW";
  doc.verificationStatus = "PENDING";
  doc.reviewHistory.push({
    action: "SUBMIT_REVIEW",
    reviewer: adminUserId,
    previousWorkflowStatus: prev,
    newWorkflowStatus: "UNDER_REVIEW",
    previousVerdict: doc.verdict,
    newVerdict: doc.verdict,
    reason: payload.reason || "Submitted for independent review",
    evidenceConsidered: payload.evidenceConsidered || doc.evidence || [],
    reviewedAt: new Date(),
  });
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

export async function verifyFactCheck(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");
  if (doc.workflowStatus !== "UNDER_REVIEW") {
    throw new ApiError(
      400,
      `Only UNDER_REVIEW fact-checks can be verified (current: '${doc.workflowStatus}')`
    );
  }
  if (String(doc.createdBy) === String(adminUserId)) {
    throw new ApiError(
      403,
      "Creator cannot self-verify a fact-check; an independent second ADMIN reviewer is required"
    );
  }

  const hasRefs = Array.isArray(doc.sourceReferences) && doc.sourceReferences.length > 0;
  let verifiedEvidenceCount = 0;
  if (Array.isArray(doc.evidence) && doc.evidence.length > 0) {
    verifiedEvidenceCount = await PromiseEvidence.countDocuments({
      _id: { $in: doc.evidence },
      isActive: true,
      verificationStatus: "VERIFIED",
    });
    if (verifiedEvidenceCount !== [...new Set(doc.evidence.map(String))].length) {
      throw new ApiError(400, "All linked PromiseEvidence records must be active and VERIFIED");
    }
  }

  if (doc.verdict !== "UNVERIFIABLE" && !hasRefs && verifiedEvidenceCount === 0) {
    throw new ApiError(
      400,
      "At least one sourceReference or verified evidence record is required to verify a factual verdict"
    );
  }

  const prev = doc.workflowStatus;
  doc.workflowStatus = "VERIFIED";
  doc.verificationStatus = "VERIFIED";
  doc.reviewedBy = adminUserId;
  doc.reviewedAt = new Date();
  doc.verifiedBy = adminUserId;
  doc.verifiedAt = new Date();
  doc.reviewHistory.push({
    action: "VERIFY",
    reviewer: adminUserId,
    previousWorkflowStatus: prev,
    newWorkflowStatus: "VERIFIED",
    previousVerdict: doc.verdict,
    newVerdict: doc.verdict,
    reason: payload.reason || "Verified after independent evidence review",
    evidenceConsidered: payload.evidenceConsidered || doc.evidence || [],
    reviewedAt: new Date(),
  });
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

export async function publishFactCheck(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");
  if (doc.workflowStatus !== "VERIFIED" || doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Fact-check must be VERIFIED before publication");
  }
  if (!doc.verdictExplanation) {
    throw new ApiError(400, "verdictExplanation is required before publication");
  }

  const prev = doc.workflowStatus;
  doc.workflowStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.reviewHistory.push({
    action: "PUBLISH",
    reviewer: adminUserId,
    previousWorkflowStatus: prev,
    newWorkflowStatus: "PUBLISHED",
    previousVerdict: doc.verdict,
    newVerdict: doc.verdict,
    reason: payload.reason || "Published after verification",
    evidenceConsidered: doc.evidence || [],
    reviewedAt: new Date(),
  });
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

export async function rejectFactCheck(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");
  if (doc.workflowStatus === "ARCHIVED") {
    throw new ApiError(400, "Archived fact-checks cannot be rejected");
  }

  const prev = doc.workflowStatus;
  const targetWorkflow = payload.needsRevision ? "NEEDS_REVISION" : "REJECTED";
  doc.workflowStatus = targetWorkflow;
  doc.verificationStatus = payload.needsRevision ? "PENDING" : "DISPUTED";
  doc.reviewedBy = adminUserId;
  doc.reviewedAt = new Date();
  doc.verifiedBy = null;
  doc.verifiedAt = null;
  doc.reviewHistory.push({
    action: payload.needsRevision ? "NEEDS_REVISION" : "REJECT",
    reviewer: adminUserId,
    previousWorkflowStatus: prev,
    newWorkflowStatus: targetWorkflow,
    previousVerdict: doc.verdict,
    newVerdict: doc.verdict,
    reason: payload.reason.trim(),
    evidenceConsidered: payload.evidenceConsidered || doc.evidence || [],
    reviewedAt: new Date(),
  });
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

export async function archiveFactCheck(id, payload, adminUserId) {
  const doc = await FactCheck.findById(id);
  if (!doc) throw new ApiError(404, "Fact-check record not found");

  const prev = doc.workflowStatus;
  doc.workflowStatus = "ARCHIVED";
  doc.reviewHistory.push({
    action: "ARCHIVE",
    reviewer: adminUserId,
    previousWorkflowStatus: prev,
    newWorkflowStatus: "ARCHIVED",
    previousVerdict: doc.verdict,
    newVerdict: doc.verdict,
    reason: payload.reason || "Archived",
    evidenceConsidered: doc.evidence || [],
    reviewedAt: new Date(),
  });
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

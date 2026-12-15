import mongoose from "mongoose";
import FactCheck from "../models/FactCheck.js";
import PoliticalParty from "../models/PoliticalParty.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -reviewedBy -__v";

function sanitizeFactCheck(fc) {
  const cleaned = { ...fc };
  if (Array.isArray(cleaned.evidence)) {
    cleaned.evidence = cleaned.evidence.filter(
      (ev) => ev && ev.isActive !== false && ev.verificationStatus === "VERIFIED"
    );
  }
  if (Array.isArray(cleaned.relatedManifestoPromises)) {
    cleaned.relatedManifestoPromises = cleaned.relatedManifestoPromises.filter(
      (pr) => pr && pr.isActive !== false && pr.isArchived !== true && pr.verificationStatus === "VERIFIED"
    );
  }
  if (Array.isArray(cleaned.reviewHistory)) {
    cleaned.reviewHistory = cleaned.reviewHistory.map((h) => ({
      action: h.action,
      previousWorkflowStatus: h.previousWorkflowStatus,
      newWorkflowStatus: h.newWorkflowStatus,
      previousVerdict: h.previousVerdict,
      newVerdict: h.newVerdict,
      reason: h.reason,
      reviewedAt: h.reviewedAt,
    }));
  }
  if (Array.isArray(cleaned.publishedVersions)) {
    cleaned.publishedVersions = cleaned.publishedVersions.map((v) => ({
      versionNumber: v.versionNumber,
      claim: v.claim,
      claimDescription: v.claimDescription,
      verdict: v.verdict,
      verdictExplanation: v.verdictExplanation,
      investigationSummary: v.investigationSummary,
      methodology: v.methodology,
      evidence: v.evidence,
      sourceReferences: v.sourceReferences,
      publishedAt: v.publishedAt,
      supersededAt: v.supersededAt,
    }));
  }
  return cleaned;
}

export async function listPublicFactChecks(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = {
    isActive: true,
    workflowStatus: "PUBLISHED",
    verificationStatus: "VERIFIED",
  };
  if (query.claimCategory) filter.claimCategory = query.claimCategory.toUpperCase();
  if (query.verdict) filter.verdict = query.verdict;
  if (query.search) filter.$text = { $search: query.search.trim() };

  if (query.party || query.politicalParty) {
    const rawP = String(query.party || query.politicalParty).trim();
    const partyDoc = mongoose.Types.ObjectId.isValid(rawP)
      ? await PoliticalParty.findById(rawP).select("_id").lean()
      : await PoliticalParty.findOne({ slug: rawP.toLowerCase() }).select("_id").lean();
    if (!partyDoc) return { factChecks: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politicalParty = partyDoc._id;
  }

  const [rows, total] = await Promise.all([
    FactCheck.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ publishedAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FactCheck.countDocuments(filter),
  ]);

  return {
    factChecks: rows.map(sanitizeFactCheck),
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicFactCheckBySlug(slug) {
  const fc = await FactCheck.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    workflowStatus: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "politicalParty", select: "name slug abbreviation partyType" })
    .populate({
      path: "evidence",
      select: "title evidenceType evidenceDirection sourceName sourceUrl publicationDate verificationStatus isActive",
    })
    .populate({
      path: "relatedManifestoPromises",
      select: "title slug category implementationStatus sourceQuote sourceUrl verificationStatus isActive isArchived",
    })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!fc) throw new ApiError(404, "Fact-check record not found");
  return sanitizeFactCheck(fc);
}

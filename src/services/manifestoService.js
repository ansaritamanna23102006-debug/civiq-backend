import mongoose from "mongoose";
import Election from "../models/Election.js";
import FactCheck from "../models/FactCheck.js";
import ManifestoPromise, {
  PROMISE_EVIDENCE_STATUSES,
  PROMISE_IMPLEMENTATION_STATUSES,
} from "../models/ManifestoPromise.js";
import PartyManifesto from "../models/PartyManifesto.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PromiseComparison from "../models/PromiseComparison.js";
import PromiseEvidence from "../models/PromiseEvidence.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripPromiseAuditFields(promiseDoc) {
  const cleaned = { ...promiseDoc };
  if (Array.isArray(cleaned.statusHistory)) {
    cleaned.statusHistory = cleaned.statusHistory.map((h) => ({
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      previousProgress: h.previousProgress,
      newProgress: h.newProgress,
      reason: h.reason,
      evidenceIds: h.evidenceIds,
      changedAt: h.changedAt,
    }));
  }
  return cleaned;
}

async function getEligibleManifestoIds() {
  const rows = await PartyManifesto.find({
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select("_id")
    .lean();
  return rows.map((m) => m._id);
}

export async function listPublicManifestos(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = {
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  };
  if (query.electionYear || query.year) {
    filter.electionYear = Number.parseInt(query.electionYear || query.year, 10);
  }
  if (query.category) filter.categories = query.category.toUpperCase();
  if (query.search) filter.$text = { $search: query.search.trim() };

  if (query.party || query.politicalParty) {
    const rawP = String(query.party || query.politicalParty).trim();
    const partyDoc = mongoose.Types.ObjectId.isValid(rawP)
      ? await PoliticalParty.findById(rawP).select("_id").lean()
      : await PoliticalParty.findOne({ slug: rawP.toLowerCase() }).select("_id").lean();
    if (!partyDoc) return { manifestos: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politicalParty = partyDoc._id;
  }

  const sortOrder = query.sortOrder === "asc" ? 1 : -1;
  const [manifestos, total] = await Promise.all([
    PartyManifesto.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "politicalParty", select: "name slug abbreviation partyType" })
      .populate({ path: "election", select: "name slug electionType electionYear state" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ electionYear: sortOrder, publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PartyManifesto.countDocuments(filter),
  ]);

  return {
    manifestos,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicManifestoBySlug(slug) {
  const manifesto = await PartyManifesto.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "politicalParty", select: "name slug abbreviation partyType officialWebsite" })
    .populate({ path: "election", select: "name slug electionType electionYear state status" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!manifesto) throw new ApiError(404, "Manifesto not found");

  const verifiedPromiseCount = await ManifestoPromise.countDocuments({
    manifesto: manifesto._id,
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  });

  return { manifesto, verifiedPromiseCount };
}

export async function getPublicManifestoPromises(slug, query = {}) {
  const { manifesto } = await getPublicManifestoBySlug(slug);
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {
    manifesto: manifesto._id,
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  };
  if (query.category) filter.category = query.category.toUpperCase();
  if (query.implementationStatus) filter.implementationStatus = query.implementationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [promises, total] = await Promise.all([
    ManifestoPromise.find(filter)
      .select(PUBLIC_PROJECTION)
      .sort({ category: 1, title: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ManifestoPromise.countDocuments(filter),
  ]);

  return {
    manifesto: { _id: manifesto._id, title: manifesto.title, slug: manifesto.slug },
    promises: promises.map(stripPromiseAuditFields),
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicManifestoCategories(slug) {
  const { manifesto } = await getPublicManifestoBySlug(slug);
  const rows = await ManifestoPromise.aggregate([
    {
      $match: {
        manifesto: manifesto._id,
        isActive: true,
        isArchived: false,
        verificationStatus: "VERIFIED",
      },
    },
    { $group: { _id: "$category", promiseCount: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return {
    manifesto: { _id: manifesto._id, title: manifesto.title, slug: manifesto.slug },
    categories: rows.map((r) => ({ category: r._id, promiseCount: r.promiseCount })),
  };
}

export async function getPublicManifestoSummary(slug) {
  const { manifesto } = await getPublicManifestoBySlug(slug);

  const matchStage = {
    manifesto: manifesto._id,
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  };

  const [byCategory, byImplementation, byEvidence, totalPromises] = await Promise.all([
    ManifestoPromise.aggregate([
      { $match: matchStage },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    ManifestoPromise.aggregate([
      { $match: matchStage },
      { $group: { _id: "$implementationStatus", count: { $sum: 1 } } },
    ]),
    ManifestoPromise.aggregate([
      { $match: matchStage },
      { $group: { _id: "$evidenceStatus", count: { $sum: 1 } } },
    ]),
    ManifestoPromise.countDocuments(matchStage),
  ]);

  const implMap = Object.fromEntries(PROMISE_IMPLEMENTATION_STATUSES.map((s) => [s, 0]));
  for (const row of byImplementation) implMap[row._id] = row.count;

  const evMap = Object.fromEntries(PROMISE_EVIDENCE_STATUSES.map((s) => [s, 0]));
  for (const row of byEvidence) evMap[row._id] = row.count;

  return {
    manifesto: {
      _id: manifesto._id,
      title: manifesto.title,
      slug: manifesto.slug,
      electionYear: manifesto.electionYear,
      politicalParty: manifesto.politicalParty,
      sourceName: manifesto.sourceName,
      sourceUrl: manifesto.sourceUrl,
    },
    totalVerifiedPromises: totalPromises,
    dataAvailable: totalPromises > 0,
    byCategory: byCategory.map((c) => ({ category: c._id, count: c.count })),
    byImplementationStatus: implMap,
    byEvidenceStatus: evMap,
    neutralityNote:
      "Counts summarize verified promises and recorded evidence statuses only. Missing evidence or incomplete tracking is never treated as failure or used to rank parties.",
  };
}

export async function listPublicPromises(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const eligibleManifestoIds = await getEligibleManifestoIds();
  if (eligibleManifestoIds.length === 0) {
    return { promises: [], pagination: { page, limit, total: 0, totalPages: 0 } };
  }

  const filter = {
    manifesto: { $in: eligibleManifestoIds },
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  };
  if (query.category) filter.category = query.category.toUpperCase();
  if (query.implementationStatus) filter.implementationStatus = query.implementationStatus;
  if (query.state) filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
  if (query.search) filter.$text = { $search: query.search.trim() };

  if (query.party || query.politicalParty) {
    const rawP = String(query.party || query.politicalParty).trim();
    const partyDoc = mongoose.Types.ObjectId.isValid(rawP)
      ? await PoliticalParty.findById(rawP).select("_id").lean()
      : await PoliticalParty.findOne({ slug: rawP.toLowerCase() }).select("_id").lean();
    if (!partyDoc) return { promises: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politicalParty = partyDoc._id;
  }

  if (query.electionYear || query.year) {
    const yr = Number.parseInt(query.electionYear || query.year, 10);
    const elections = await Election.find({ electionYear: yr }).select("_id").lean();
    filter.election = { $in: elections.map((e) => e._id) };
  }

  const [promises, total] = await Promise.all([
    ManifestoPromise.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "manifesto", select: "title slug electionYear manifestoVersion" })
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "election", select: "name slug electionYear" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ManifestoPromise.countDocuments(filter),
  ]);

  return {
    promises: promises.map(stripPromiseAuditFields),
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicPromiseById(id) {
  const promise = await ManifestoPromise.findOne({
    _id: id,
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({
      path: "manifesto",
      select: "title slug electionYear manifestoVersion isActive status verificationStatus",
    })
    .populate({ path: "politicalParty", select: "name slug abbreviation partyType" })
    .populate({ path: "election", select: "name slug electionType electionYear state" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (
    !promise ||
    !promise.manifesto ||
    promise.manifesto.isActive === false ||
    promise.manifesto.status !== "PUBLISHED" ||
    promise.manifesto.verificationStatus !== "VERIFIED"
  ) {
    throw new ApiError(404, "Manifesto promise not found");
  }

  const verifiedEvidence = await PromiseEvidence.find({
    promise: promise._id,
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .sort({ publicationDate: -1, updatedAt: -1 })
    .lean();

  const cleaned = stripPromiseAuditFields(promise);
  // If a partial sync failure occurred previously, derive live verified evidenceStatus on read
  if (cleaned.evidenceSyncStatus === "SYNC_FAILED") {
    if (verifiedEvidence.length === 0) {
      cleaned.evidenceStatus = "INSUFFICIENT_EVIDENCE";
    } else {
      const dirs = new Set(verifiedEvidence.map((e) => e.evidenceDirection));
      const hasSup = dirs.has("SUPPORTS") || dirs.has("PARTIALLY_SUPPORTS");
      const hasCon = dirs.has("CONTRADICTS");
      cleaned.evidenceStatus =
        hasSup && hasCon
          ? "MIXED_EVIDENCE"
          : hasSup
            ? "SUPPORTING_EVIDENCE"
            : hasCon
              ? "CONTRADICTING_EVIDENCE"
              : "INSUFFICIENT_EVIDENCE";
    }
  }

  return { promise: cleaned, evidence: verifiedEvidence };
}

export async function getPublicPromiseEvidence(id) {
  const { promise, evidence } = await getPublicPromiseById(id);
  return {
    promise: { _id: promise._id, title: promise.title, evidenceStatus: promise.evidenceStatus },
    evidence,
  };
}

export async function getPublicPromiseHistory(id) {
  const { promise } = await getPublicPromiseById(id);
  return {
    promise: {
      _id: promise._id,
      title: promise.title,
      implementationStatus: promise.implementationStatus,
      progressPercentage: promise.progressPercentage,
    },
    history: promise.statusHistory || [],
  };
}

export async function compareManifestos(query = {}) {
  const partyIds = String(query.partyIds)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const category = query.category ? query.category.toUpperCase() : null;
  const electionYear = query.electionYear ? Number.parseInt(query.electionYear, 10) : null;

  const parties = await PoliticalParty.find({ _id: { $in: partyIds } })
    .select("name slug abbreviation partyType officialWebsite sourceName sourceUrl")
    .lean();

  if (parties.length !== partyIds.length) {
    throw new ApiError(404, "One or more referenced political parties were not found");
  }

  const manifestoFilter = {
    politicalParty: { $in: partyIds },
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  };
  if (electionYear) manifestoFilter.electionYear = electionYear;

  const manifestos = await PartyManifesto.find(manifestoFilter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "election", select: "name slug electionType electionYear state" })
    .lean();

  const eligibleManifestoIds = manifestos.map((m) => m._id);
  const promiseFilter = {
    manifesto: { $in: eligibleManifestoIds },
    politicalParty: { $in: partyIds },
    isActive: true,
    isArchived: false,
    verificationStatus: "VERIFIED",
  };
  if (category) promiseFilter.category = category;

  const promises =
    eligibleManifestoIds.length > 0
      ? await ManifestoPromise.find(promiseFilter)
          .select(PUBLIC_PROJECTION)
          .sort({ category: 1, title: 1 })
          .lean()
      : [];

  const evidenceByPromise = new Map();
  if (promises.length > 0) {
    const evRows = await PromiseEvidence.find({
      promise: { $in: promises.map((p) => p._id) },
      isActive: true,
      verificationStatus: "VERIFIED",
    })
      .select("_id title evidenceType evidenceDirection sourceName sourceUrl publicationDate promise")
      .lean();
    for (const ev of evRows) {
      const k = String(ev.promise);
      if (!evidenceByPromise.has(k)) evidenceByPromise.set(k, []);
      evidenceByPromise.get(k).push(ev);
    }
  }

  const partyById = new Map(parties.map((p) => [String(p._id), p]));
  const partyComparisons = partyIds.map((pid) => {
    const party = partyById.get(pid);
    const partyManifestos = manifestos.filter((m) => String(m.politicalParty) === pid);
    const partyPromises = promises
      .filter((pr) => String(pr.politicalParty) === pid)
      .map((pr) => ({
        ...stripPromiseAuditFields(pr),
        progressPercentage: pr.progressPercentage ?? null,
        targetValue: pr.targetValue ?? null,
        targetDate: pr.targetDate ?? null,
        verifiedEvidence: evidenceByPromise.get(String(pr._id)) || [],
      }));

    return {
      party,
      dataAvailable: partyManifestos.length > 0,
      manifestos: partyManifestos,
      promiseCount: partyPromises.length,
      promises: partyPromises,
      unavailableMessage:
        partyManifestos.length === 0
          ? "No verified published manifesto available for this party with the requested filters"
          : partyPromises.length === 0
            ? "No verified promises found in the requested category"
            : null,
    };
  });

  const mappingFilter = { isActive: true, verificationStatus: "VERIFIED" };
  if (category) mappingFilter.category = category;
  if (electionYear) mappingFilter.electionYear = electionYear;

  const rawMappings =
    promises.length > 0
      ? await PromiseComparison.find({
          ...mappingFilter,
          promises: { $in: promises.map((p) => p._id) },
        })
          .select("-createdBy -updatedBy -verifiedBy -__v")
          .populate({
            path: "promises",
            select: "title category politicalParty measurableTarget targetValue targetUnit targetDate implementationStatus evidenceStatus sourceQuote sourceUrl verificationStatus isActive isArchived",
          })
          .lean()
      : [];

  const promiseIdSet = new Set(promises.map((p) => String(p._id)));
  const equivalentPromiseGroups = rawMappings
    .map((m) => ({
      ...m,
      promises: (m.promises || []).filter(
        (pr) => pr && pr.isActive !== false && pr.isArchived !== true && pr.verificationStatus === "VERIFIED" && promiseIdSet.has(String(pr._id))
      ),
    }))
    .filter((m) => m.promises.length >= 2);

  return {
    comparisonCriteria: { partyIds, category, electionYear },
    partyComparisons,
    equivalentPromiseGroups,
    methodology:
      "Neutral side-by-side presentation of verified manifesto promises and explicitly admin-verified equivalence mappings. Missing targets, progress, or manifestos are shown as unavailable rather than failure. No party scores or rankings are calculated.",
    sources: manifestos.map((m) => ({
      manifesto: m.title,
      sourceName: m.sourceName,
      sourceUrl: m.sourceUrl,
    })),
  };
}

export async function seedManifestoReference() {
  const [manifestos, promises, evidence, factChecks, comparisons] = await Promise.all([
    PartyManifesto.countDocuments(),
    ManifestoPromise.countDocuments(),
    PromiseEvidence.countDocuments(),
    FactCheck.countDocuments(),
    PromiseComparison.countDocuments(),
  ]);

  return {
    seeded: false,
    note: "No synthetic or unverified manifestos, promises, evidence, or fact-checks inserted.",
    existingCounts: { manifestos, promises, evidence, factChecks, comparisons },
  };
}

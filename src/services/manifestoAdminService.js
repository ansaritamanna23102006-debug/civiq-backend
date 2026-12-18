import DataSource from "../models/DataSource.js";
import Election from "../models/Election.js";
import FactCheck from "../models/FactCheck.js";
import ManifestoPromise from "../models/ManifestoPromise.js";
import PartyManifesto from "../models/PartyManifesto.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PromiseComparison from "../models/PromiseComparison.js";
import PromiseEvidence from "../models/PromiseEvidence.js";
import { ApiError } from "../utils/apiResponse.js";
import logger from "../utils/logger.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";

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

function resetVerificationIfSubstantive(doc, substantive) {
  if (substantive && (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")) {
    doc.verificationStatus = "PENDING";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
  }
}

async function assertValidDataSource(dataSourceId) {
  if (dataSourceId) {
    const ds = await DataSource.findById(dataSourceId).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }
}

const VALID_PROMISE_TRANSITIONS = {
  UNABLE_TO_ASSESS: new Set([
    "NOT_STARTED",
    "IN_PROGRESS",
    "PARTIALLY_COMPLETED",
    "COMPLETED",
    "DELAYED",
    "NOT_FULFILLED",
    "UNDER_REVIEW",
    "UNABLE_TO_ASSESS",
  ]),
  UNDER_REVIEW: new Set([
    "NOT_STARTED",
    "IN_PROGRESS",
    "PARTIALLY_COMPLETED",
    "COMPLETED",
    "DELAYED",
    "NOT_FULFILLED",
    "UNABLE_TO_ASSESS",
    "UNDER_REVIEW",
  ]),
  NOT_STARTED: new Set([
    "IN_PROGRESS",
    "PARTIALLY_COMPLETED",
    "COMPLETED",
    "DELAYED",
    "NOT_FULFILLED",
    "UNDER_REVIEW",
    "UNABLE_TO_ASSESS",
    "NOT_STARTED",
  ]),
  IN_PROGRESS: new Set([
    "PARTIALLY_COMPLETED",
    "COMPLETED",
    "DELAYED",
    "NOT_FULFILLED",
    "UNDER_REVIEW",
    "UNABLE_TO_ASSESS",
    "IN_PROGRESS",
  ]),
  PARTIALLY_COMPLETED: new Set([
    "IN_PROGRESS",
    "COMPLETED",
    "DELAYED",
    "NOT_FULFILLED",
    "UNDER_REVIEW",
    "UNABLE_TO_ASSESS",
    "PARTIALLY_COMPLETED",
  ]),
  DELAYED: new Set([
    "IN_PROGRESS",
    "PARTIALLY_COMPLETED",
    "COMPLETED",
    "NOT_FULFILLED",
    "UNDER_REVIEW",
    "UNABLE_TO_ASSESS",
    "DELAYED",
  ]),
  NOT_FULFILLED: new Set(["UNDER_REVIEW", "IN_PROGRESS", "UNABLE_TO_ASSESS", "NOT_FULFILLED"]),
  COMPLETED: new Set(["UNDER_REVIEW", "PARTIALLY_COMPLETED", "COMPLETED"]),
};

function computeEvidenceStatusFromDocs(allActiveEvidence = []) {
  const verifiedEvidence = allActiveEvidence.filter((e) => e.verificationStatus === "VERIFIED");
  if (verifiedEvidence.length === 0) {
    return {
      evidenceStatus: allActiveEvidence.length > 0 ? "INSUFFICIENT_EVIDENCE" : "NO_EVIDENCE",
      hasPrimaryVerifiedSupport: false,
    };
  }
  const dirs = new Set(verifiedEvidence.map((e) => e.evidenceDirection));
  const hasSupport = dirs.has("SUPPORTS") || dirs.has("PARTIALLY_SUPPORTS");
  const hasContra = dirs.has("CONTRADICTS");
  const hasPrimaryVerifiedSupport = verifiedEvidence.some(
    (e) => e.evidenceDirection === "SUPPORTS" && e.evidenceType !== "NEWS_REPORT"
  );

  let evidenceStatus = "INSUFFICIENT_EVIDENCE";
  if (hasSupport && hasContra) evidenceStatus = "MIXED_EVIDENCE";
  else if (hasSupport) evidenceStatus = "SUPPORTING_EVIDENCE";
  else if (hasContra) evidenceStatus = "CONTRADICTING_EVIDENCE";

  return { evidenceStatus, hasPrimaryVerifiedSupport };
}

// Serialize parent promise evidence synchronization per promiseId so concurrent writers cannot overwrite newer state with stale reads
const promiseSyncQueues = new Map();

function withPromiseSyncLock(promiseId, fn) {
  const key = String(promiseId);
  const prev = promiseSyncQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tracked = next.finally(() => {
    if (promiseSyncQueues.get(key) === tracked) {
      promiseSyncQueues.delete(key);
    }
  });
  promiseSyncQueues.set(key, tracked);
  return next;
}

async function defaultPromiseSyncWriter(promiseId, payload) {
  const { evidenceStatus, hasPrimaryVerifiedSupport, actorId } = payload;
  const current = await ManifestoPromise.findById(promiseId)
    .select("implementationStatus progressPercentage")
    .lean();
  if (!current) return null;

  const updateOps = {
    $set: {
      evidenceStatus,
      evidenceSyncStatus: "SYNCED",
      evidenceSyncError: "",
      evidenceSyncedAt: new Date(),
    },
  };

  // Downgrade COMPLETED to UNDER_REVIEW if primary verified supporting evidence was lost
  if (current.implementationStatus === "COMPLETED" && !hasPrimaryVerifiedSupport) {
    updateOps.$set.implementationStatus = "UNDER_REVIEW";
    updateOps.$push = {
      statusHistory: {
        previousStatus: "COMPLETED",
        newStatus: "UNDER_REVIEW",
        previousProgress: current.progressPercentage ?? null,
        newProgress: current.progressPercentage ?? null,
        reason:
          "Primary verified supporting evidence changed or became unverified; promise moved to UNDER_REVIEW",
        evidenceIds: [],
        changedBy: actorId || null,
        changedAt: new Date(),
      },
    };
  }

  return ManifestoPromise.findByIdAndUpdate(promiseId, updateOps, {
    returnDocument: "after",
  }).lean();
}

export async function reconcilePromiseEvidenceStatus(
  promiseId,
  { maxRetries = 3, syncWriter = defaultPromiseSyncWriter, actorId = null } = {}
) {
  if (!promiseId) return { synced: true, skipped: true };

  return withPromiseSyncLock(promiseId, async () => {
    const exists = await ManifestoPromise.exists({ _id: promiseId });
    if (!exists) return { synced: true, skipped: true };

    let lastErr = null;
    let lastEvidenceStatus = "NO_EVIDENCE";

    for (let attempt = 1; attempt <= Math.max(1, maxRetries); attempt += 1) {
      // Re-read current persisted PromiseEvidence inside the per-promise lock before every write attempt
      const allActive = await PromiseEvidence.find({ promise: promiseId, isActive: true })
        .select("verificationStatus evidenceDirection evidenceType")
        .lean();
      const { evidenceStatus, hasPrimaryVerifiedSupport } =
        computeEvidenceStatusFromDocs(allActive);
      lastEvidenceStatus = evidenceStatus;

      try {
        const updated = await syncWriter(promiseId, {
          evidenceStatus,
          hasPrimaryVerifiedSupport,
          actorId,
          attempt,
        });
        return {
          synced: true,
          attempts: attempt,
          evidenceSyncStatus: "SYNCED",
          evidenceStatus: updated?.evidenceStatus || evidenceStatus,
          implementationStatus: updated?.implementationStatus,
          recoverable: false,
        };
      } catch (err) {
        lastErr = err;
      }
    }

    const errMsg = String(lastErr?.message || "Promise evidence synchronization failed").slice(
      0,
      380
    );
    logger.warn("Promise evidence sync failed after retries; flagged for reconciliation", {
      promiseId: String(promiseId),
      error: errMsg,
    });
    try {
      await ManifestoPromise.updateOne(
        { _id: promiseId },
        { $set: { evidenceSyncStatus: "SYNC_FAILED", evidenceSyncError: errMsg } }
      );
    } catch {
      // Best-effort flag; caller still receives explicit recoverable failure metadata
    }

    return {
      synced: false,
      attempts: Math.max(1, maxRetries),
      evidenceSyncStatus: "SYNC_FAILED",
      expectedEvidenceStatus: lastEvidenceStatus,
      recoverable: true,
      error: errMsg,
    };
  });
}

export async function syncPromiseEvidenceStatus(promiseId, options = {}) {
  return reconcilePromiseEvidenceStatus(promiseId, options);
}

// ---------- Manifestos ----------
const MANIFESTO_FIELDS = [
  "title",
  "politicalParty",
  "election",
  "electionYear",
  "manifestoVersion",
  "summary",
  "description",
  "documentUrl",
  "documentSource",
  "dataSource",
  "publicationDate",
  "language",
  "categories",
  "sourceName",
  "sourceUrl",
  "isActive",
];
const MANIFESTO_SENSITIVE = MANIFESTO_FIELDS.filter((f) => f !== "isActive");

export async function listAdminManifestos(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.electionYear) filter.electionYear = Number.parseInt(query.electionYear, 10);
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [manifestos, total] = await Promise.all([
    PartyManifesto.find(filter)
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "election", select: "name slug electionYear electionType" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PartyManifesto.countDocuments(filter),
  ]);
  return { manifestos, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createManifesto(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const [party, election] = await Promise.all([
    PoliticalParty.findById(payload.politicalParty).lean(),
    Election.findById(payload.election).lean(),
  ]);
  if (!party) throw new ApiError(404, "Referenced political party not found");
  if (!election) throw new ApiError(404, "Referenced election not found");

  const safe = pickFields(payload, MANIFESTO_FIELDS);
  safe.manifestoVersion = safe.manifestoVersion ? safe.manifestoVersion.trim() : "v1";
  safe.electionYear = safe.electionYear || election.electionYear;
  if (Array.isArray(safe.categories)) {
    safe.categories = [...new Set(safe.categories.map((c) => c.trim().toUpperCase()))];
  }

  const dup = await PartyManifesto.exists({
    politicalParty: party._id,
    election: election._id,
    manifestoVersion: safe.manifestoVersion,
  }).collation({ locale: "en", strength: 2 });
  if (dup) {
    throw new ApiError(
      409,
      `A manifesto with version '${safe.manifestoVersion}' already exists for this political party and election`
    );
  }

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(
        `${party.slug || party.name}-${safe.electionYear}-${safe.manifestoVersion}`,
        (c) => PartyManifesto.exists({ slug: c })
      );
  if (await PartyManifesto.exists({ slug })) throw new ApiError(409, "Manifesto slug already exists");

  const doc = await PartyManifesto.create({
    ...safe,
    slug,
    status: "DRAFT",
    publishedAt: null,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return PartyManifesto.findById(doc._id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "election", select: "name slug electionYear" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateManifesto(id, payload, adminUserId) {
  const doc = await PartyManifesto.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.politicalParty) {
    const party = await PoliticalParty.findById(payload.politicalParty).lean();
    if (!party) throw new ApiError(404, "Referenced political party not found");
  }
  if (payload.election) {
    const election = await Election.findById(payload.election).lean();
    if (!election) throw new ApiError(404, "Referenced election not found");
  }

  const safeUpdates = pickFields(payload, MANIFESTO_FIELDS);
  if (Array.isArray(safeUpdates.categories)) {
    safeUpdates.categories = [...new Set(safeUpdates.categories.map((c) => c.trim().toUpperCase()))];
  }

  const substantive = hasChanged(doc, safeUpdates, MANIFESTO_SENSITIVE, new Set(["publicationDate"]));
  if (substantive) {
    doc.versionHistory.push({
      manifestoVersion: doc.manifestoVersion,
      summary: doc.summary,
      documentUrl: doc.documentUrl,
      sourceUrl: doc.sourceUrl,
      recordedAt: new Date(),
    });
  }

  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return PartyManifesto.findById(doc._id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "election", select: "name slug electionYear" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyManifesto(id, verificationStatus, adminUserId) {
  const doc = await PartyManifesto.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto not found");
  if (verificationStatus === "VERIFIED" && (!doc.sourceName || !isSafeHttpUrl(doc.sourceUrl))) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying manifesto");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return PartyManifesto.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function publishManifesto(id, adminUserId) {
  const doc = await PartyManifesto.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Manifesto must be VERIFIED before publishing");
  }
  if (doc.status === "ARCHIVED") {
    throw new ApiError(400, "Archived manifestos cannot be directly published");
  }
  doc.status = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function archiveManifesto(id, adminUserId) {
  const doc = await PartyManifesto.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto not found");
  doc.status = "ARCHIVED";
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteManifesto(id) {
  const doc = await PartyManifesto.findById(id).lean();
  if (!doc) throw new ApiError(404, "Manifesto not found");
  if (doc.status === "PUBLISHED") {
    throw new ApiError(409, "Published manifestos must be archived rather than permanently deleted");
  }
  const hasPromises = await ManifestoPromise.exists({ manifesto: id });
  if (hasPromises) {
    throw new ApiError(409, "Cannot delete manifesto referenced by manifesto promises");
  }
  await PartyManifesto.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Comparison Mappings ----------
export async function createPromiseComparison(payload, adminUserId) {
  const promiseDocs = await ManifestoPromise.find({ _id: { $in: payload.promises } })
    .select("_id politicalParty category")
    .lean();
  if (promiseDocs.length !== [...new Set(payload.promises.map(String))].length) {
    throw new ApiError(404, "One or more referenced manifesto promises were not found");
  }

  const doc = await PromiseComparison.create({
    topicTitle: payload.topicTitle.trim(),
    category: payload.category.toUpperCase(),
    electionYear: payload.electionYear ?? null,
    promises: payload.promises,
    methodology: payload.methodology.trim(),
    notes: payload.notes ? payload.notes.trim() : "",
    sourceName: payload.sourceName.trim(),
    sourceUrl: payload.sourceUrl.trim(),
    verificationStatus: "UNVERIFIED",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function verifyPromiseComparison(id, verificationStatus, adminUserId) {
  const doc = await PromiseComparison.findById(id);
  if (!doc) throw new ApiError(404, "Promise comparison mapping not found");
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Promises ----------
const PROMISE_FIELDS = [
  "manifesto",
  "title",
  "description",
  "category",
  "sector",
  "geographicalScope",
  "state",
  "targetGroup",
  "promisedOutcome",
  "measurableTarget",
  "targetValue",
  "targetUnit",
  "baselineValue",
  "baselineYear",
  "targetDate",
  "sourcePage",
  "sourceQuote",
  "sourceUrl",
  "dataSource",
  "progressPercentage",
  "progressMethodology",
  "isActive",
];
const PROMISE_SENSITIVE = PROMISE_FIELDS.filter((f) => f !== "isActive");

export async function listAdminPromises(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.category) filter.category = query.category.toUpperCase();
  if (query.implementationStatus) filter.implementationStatus = query.implementationStatus;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [promises, total] = await Promise.all([
    ManifestoPromise.find(filter)
      .populate({ path: "manifesto", select: "title slug electionYear" })
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ManifestoPromise.countDocuments(filter),
  ]);
  return { promises, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createPromise(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const manifesto = await PartyManifesto.findById(payload.manifesto).lean();
  if (!manifesto) throw new ApiError(404, "Referenced party manifesto not found");

  const safe = pickFields(payload, PROMISE_FIELDS);
  safe.category = safe.category.toUpperCase();

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.title, (c) => ManifestoPromise.exists({ slug: c }));
  if (await ManifestoPromise.exists({ slug })) throw new ApiError(409, "Promise slug already exists");

  const doc = await ManifestoPromise.create({
    ...safe,
    manifesto: manifesto._id,
    politicalParty: manifesto.politicalParty,
    election: manifesto.election,
    slug,
    implementationStatus: "UNABLE_TO_ASSESS",
    evidenceStatus: "NO_EVIDENCE",
    progressPercentage: safe.progressPercentage ?? null,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return ManifestoPromise.findById(doc._id)
    .populate({ path: "manifesto", select: "title slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updatePromise(id, payload, adminUserId) {
  const doc = await ManifestoPromise.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto promise not found");
  await assertValidDataSource(payload.dataSource);

  const safeUpdates = pickFields(payload, PROMISE_FIELDS);
  if (safeUpdates.category) safeUpdates.category = safeUpdates.category.toUpperCase();

  if (safeUpdates.manifesto) {
    const manifesto = await PartyManifesto.findById(safeUpdates.manifesto).lean();
    if (!manifesto) throw new ApiError(404, "Referenced party manifesto not found");
    doc.politicalParty = manifesto.politicalParty;
    doc.election = manifesto.election;
  }

  const substantive = hasChanged(doc, safeUpdates, PROMISE_SENSITIVE, new Set(["targetDate"]));
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return ManifestoPromise.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function updatePromiseStatus(id, payload, adminUserId) {
  const doc = await ManifestoPromise.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto promise not found");
  if (doc.isArchived) throw new ApiError(400, "Cannot change implementationStatus of an archived promise");

  const nextStatus = payload.implementationStatus;
  const allowedNext = VALID_PROMISE_TRANSITIONS[doc.implementationStatus];
  if (!allowedNext || !allowedNext.has(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid implementationStatus transition from '${doc.implementationStatus}' to '${nextStatus}'`
    );
  }

  if (nextStatus === "COMPLETED") {
    const verifiedSupport = await PromiseEvidence.find({
      promise: doc._id,
      isActive: true,
      verificationStatus: "VERIFIED",
      evidenceDirection: "SUPPORTS",
    })
      .select("evidenceType")
      .lean();

    if (verifiedSupport.length === 0) {
      throw new ApiError(
        400,
        "Cannot mark promise COMPLETED without at least one verified SUPPORTS evidence record"
      );
    }
    const hasPrimaryNonNews = verifiedSupport.some((e) => e.evidenceType !== "NEWS_REPORT");
    if (!hasPrimaryNonNews) {
      throw new ApiError(
        400,
        "A news report alone is insufficient proof for COMPLETED; at least one primary/official verified evidence record is required"
      );
    }
  }

  const prevStatus = doc.implementationStatus;
  const prevProgress = doc.progressPercentage;

  if (payload.progressPercentage !== undefined) {
    doc.progressPercentage = payload.progressPercentage;
  }
  if (payload.progressMethodology !== undefined) {
    doc.progressMethodology = payload.progressMethodology;
  }

  doc.statusHistory.push({
    previousStatus: prevStatus,
    newStatus: nextStatus,
    previousProgress: prevProgress,
    newProgress: doc.progressPercentage,
    reason: payload.reason.trim(),
    evidenceIds: payload.evidenceIds || [],
    changedBy: adminUserId,
    changedAt: new Date(),
  });

  doc.implementationStatus = nextStatus;
  doc.lastReviewedAt = new Date();
  doc.updatedBy = adminUserId;
  await doc.save();

  // Re-verify primary verified support still holds after save in case of concurrent evidence changes
  if (nextStatus === "COMPLETED") {
    const postSupportCount = await PromiseEvidence.countDocuments({
      promise: doc._id,
      isActive: true,
      verificationStatus: "VERIFIED",
      evidenceDirection: "SUPPORTS",
      evidenceType: { $ne: "NEWS_REPORT" },
    });
    if (postSupportCount === 0) {
      await reconcilePromiseEvidenceStatus(doc._id, { actorId: adminUserId });
      throw new ApiError(
        409,
        "Supporting verified evidence changed concurrently; promise requires re-verification before COMPLETED"
      );
    }
  }

  return doc.toObject();
}

export async function verifyPromise(id, verificationStatus, adminUserId) {
  const doc = await ManifestoPromise.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto promise not found");
  if (verificationStatus === "VERIFIED" && (!doc.sourceQuote || !isSafeHttpUrl(doc.sourceUrl))) {
    throw new ApiError(400, "Original sourceQuote and valid sourceUrl are required before verifying promise");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.lastReviewedAt = new Date();
  doc.updatedBy = adminUserId;
  await doc.save();

  return doc.toObject();
}

export async function archivePromise(id, adminUserId) {
  const doc = await ManifestoPromise.findById(id);
  if (!doc) throw new ApiError(404, "Manifesto promise not found");
  doc.isArchived = true;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Evidence ----------
const EVIDENCE_FIELDS = [
  "evidenceType",
  "title",
  "description",
  "sourceName",
  "sourceUrl",
  "dataSource",
  "publicationDate",
  "reportingPeriod",
  "geographicalScope",
  "state",
  "evidenceDirection",
  "reliabilityNotes",
  "isActive",
];
const EVIDENCE_SENSITIVE = EVIDENCE_FIELDS.filter((f) => f !== "isActive");

export async function createPromiseEvidence(promiseId, payload, adminUserId, syncOptions = {}) {
  await assertValidDataSource(payload.dataSource);
  const promise = await ManifestoPromise.findById(promiseId).lean();
  if (!promise) throw new ApiError(404, "Referenced manifesto promise not found");

  const safe = pickFields(payload, EVIDENCE_FIELDS);
  const doc = await PromiseEvidence.create({
    ...safe,
    promise: promise._id,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  const parentEvidenceSync = await reconcilePromiseEvidenceStatus(promise._id, {
    ...syncOptions,
    actorId: adminUserId,
  });
  return { ...doc.toObject(), parentEvidenceSync };
}

export async function updateEvidence(evidenceId, payload, adminUserId, syncOptions = {}) {
  const doc = await PromiseEvidence.findById(evidenceId);
  if (!doc) throw new ApiError(404, "Evidence record not found");
  await assertValidDataSource(payload.dataSource);

  const safeUpdates = pickFields(payload, EVIDENCE_FIELDS);
  const substantive = hasChanged(doc, safeUpdates, EVIDENCE_SENSITIVE, new Set(["publicationDate"]));
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  const parentEvidenceSync = doc.promise
    ? await reconcilePromiseEvidenceStatus(doc.promise, { ...syncOptions, actorId: adminUserId })
    : { synced: true, skipped: true };
  return { ...doc.toObject(), parentEvidenceSync };
}

export async function verifyEvidence(evidenceId, verificationStatus, adminUserId, syncOptions = {}) {
  const doc = await PromiseEvidence.findById(evidenceId);
  if (!doc) throw new ApiError(404, "Evidence record not found");
  if (verificationStatus === "VERIFIED" && (!doc.sourceName || !isSafeHttpUrl(doc.sourceUrl))) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying evidence");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  const parentEvidenceSync = doc.promise
    ? await reconcilePromiseEvidenceStatus(doc.promise, { ...syncOptions, actorId: adminUserId })
    : { synced: true, skipped: true };
  return { ...doc.toObject(), parentEvidenceSync };
}

export async function deleteEvidence(evidenceId, syncOptions = {}) {
  const doc = await PromiseEvidence.findById(evidenceId).lean();
  if (!doc) throw new ApiError(404, "Evidence record not found");

  const usedInFactCheck = await FactCheck.exists({ evidence: evidenceId });
  if (usedInFactCheck) {
    throw new ApiError(409, "Cannot delete evidence referenced by a fact-check record");
  }

  if (doc.promise && doc.verificationStatus === "VERIFIED" && doc.evidenceDirection === "SUPPORTS") {
    const parentPromise = await ManifestoPromise.findById(doc.promise).select("implementationStatus").lean();
    if (parentPromise && parentPromise.implementationStatus === "COMPLETED") {
      const otherSupport = await PromiseEvidence.exists({
        promise: doc.promise,
        _id: { $ne: evidenceId },
        isActive: true,
        verificationStatus: "VERIFIED",
        evidenceDirection: "SUPPORTS",
        evidenceType: { $ne: "NEWS_REPORT" },
      });
      if (!otherSupport) {
        throw new ApiError(
          409,
          "Cannot delete sole primary verified supporting evidence of a COMPLETED promise"
        );
      }
    }
  }

  await PromiseEvidence.findByIdAndDelete(evidenceId);
  const parentEvidenceSync = doc.promise
    ? await reconcilePromiseEvidenceStatus(doc.promise, syncOptions)
    : { synced: true, skipped: true };
  return { deleted: true, parentEvidenceSync };
}

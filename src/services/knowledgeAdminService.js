import ConstitutionProvision from "../models/ConstitutionProvision.js";
import DataSource from "../models/DataSource.js";
import GovernmentPolicy from "../models/GovernmentPolicy.js";
import HistoricalEvent from "../models/HistoricalEvent.js";
import Indicator from "../models/Indicator.js";
import Institution from "../models/Institution.js";
import KnowledgeArticle from "../models/KnowledgeArticle.js";
import KnowledgeCategory from "../models/KnowledgeCategory.js";
import ManifestoPromise from "../models/ManifestoPromise.js";
import News from "../models/News.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/newsValidator.js";

function pickFields(src, allowed) {
  const out = {};
  for (const k of allowed) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

function buildAdminPagination(query = {}, defaultLimit = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function normalizeForDiff(val) {
  if (Array.isArray(val)) return val.map(normalizeForDiff);
  if (val && typeof val === "object") {
    if (val instanceof Date) return val.toISOString();
    if (typeof val.toHexString === "function") return String(val);
    const plain = typeof val.toObject === "function" ? val.toObject() : val;
    const keys = Object.keys(plain)
      .filter((k) => plain[k] !== undefined && plain[k] !== null && plain[k] !== "")
      .sort();
    const out = {};
    for (const k of keys) out[k] = normalizeForDiff(plain[k]);
    return out;
  }
  return val ?? null;
}

function hasChanged(doc, updates, fields) {
  return fields.some((f) => {
    if (!Object.prototype.hasOwnProperty.call(updates, f)) return false;
    return JSON.stringify(normalizeForDiff(doc[f])) !== JSON.stringify(normalizeForDiff(updates[f]));
  });
}

function dedupeIds(arr) {
  if (!Array.isArray(arr)) return arr;
  const seen = new Set();
  const out = [];
  for (const id of arr) {
    const k = String(id);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(id);
    }
  }
  return out;
}

function resetVerificationIfSubstantive(doc, substantive) {
  if (substantive && (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")) {
    doc.verificationStatus = "PENDING";
    doc.verifiedAt = null;
    doc.verifiedBy = null;
  }
}

async function assertNoParentCycle(Model, entityId, parentId, parentField, label) {
  if (!parentId) return;
  if (entityId && String(entityId) === String(parentId)) {
    throw new ApiError(400, `${label} cannot reference itself as parent`);
  }
  let cursor = parentId;
  const seen = new Set(entityId ? [String(entityId)] : []);
  for (let depth = 0; depth < 20 && cursor; depth += 1) {
    const key = String(cursor);
    if (seen.has(key)) throw new ApiError(400, `Circular ${label} hierarchy detected`);
    seen.add(key);
    const parentDoc = await Model.findById(cursor).select(parentField).lean();
    if (!parentDoc) throw new ApiError(404, `Referenced parent ${label} not found`);
    cursor = parentDoc[parentField];
  }
}

async function assertIdsExist(Model, ids, label) {
  if (!ids || ids.length === 0) return;
  const unique = [...new Set(ids.map((id) => String(id)))];
  const count = await Model.countDocuments({ _id: { $in: unique } });
  if (count !== unique.length) {
    throw new ApiError(404, `One or more referenced ${label} records were not found`);
  }
}

function assertValidSourcesPresent(sourceReferences) {
  if (!Array.isArray(sourceReferences) || sourceReferences.length === 0) {
    throw new ApiError(400, "At least one valid sourceReference is required before verification/publishing");
  }
  const ok = sourceReferences.every((r) => r?.sourceName && isSafeHttpUrl(r?.sourceUrl));
  if (!ok) throw new ApiError(400, "All sourceReferences must include valid sourceName and http(s) URL");
}

// ---------- Categories ----------
const CAT_FIELDS = ["name", "slug", "description", "parentCategory", "displayOrder", "icon", "isActive"];

export async function listAdminKnowledgeCategories() {
  const categories = await KnowledgeCategory.find()
    .populate({ path: "parentCategory", select: "name slug" })
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  return { categories };
}

export async function createKnowledgeCategory(payload, adminUserId) {
  await assertNoParentCycle(KnowledgeCategory, null, payload.parentCategory, "parentCategory", "category");
  const safe = pickFields(payload, CAT_FIELDS);
  if (
    await KnowledgeCategory.exists({
      name: new RegExp(`^${safe.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    })
  ) {
    throw new ApiError(409, "Knowledge category with this name already exists");
  }
  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.name, (c) => KnowledgeCategory.exists({ slug: c }));
  if (await KnowledgeCategory.exists({ slug })) throw new ApiError(409, "Knowledge category slug already exists");

  const doc = await KnowledgeCategory.create({
    ...safe,
    slug,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateKnowledgeCategory(id, payload, adminUserId) {
  const doc = await KnowledgeCategory.findById(id);
  if (!doc) throw new ApiError(404, "Knowledge category not found");
  if (Object.prototype.hasOwnProperty.call(payload, "parentCategory")) {
    await assertNoParentCycle(KnowledgeCategory, id, payload.parentCategory, "parentCategory", "category");
  }
  const safe = pickFields(payload, CAT_FIELDS);
  if (safe.slug && safe.slug !== doc.slug && (await KnowledgeCategory.exists({ slug: safe.slug, _id: { $ne: id } }))) {
    throw new ApiError(409, "Knowledge category slug already exists");
  }
  Object.assign(doc, safe);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteKnowledgeCategory(id) {
  const [hasChild, inArticles, inEvents, inInstitutions] = await Promise.all([
    KnowledgeCategory.exists({ parentCategory: id }),
    KnowledgeArticle.exists({ $or: [{ category: id }, { subCategory: id }] }),
    HistoricalEvent.exists({ category: id }),
    Institution.exists({ category: id }),
  ]);
  if (hasChild || inArticles || inEvents || inInstitutions) {
    throw new ApiError(409, "Cannot delete knowledge category referenced by child categories or domain records");
  }
  const deleted = await KnowledgeCategory.findByIdAndDelete(id);
  if (!deleted) throw new ApiError(404, "Knowledge category not found");
  return { deleted: true };
}

// ---------- Articles ----------
const ARTICLE_FIELDS = [
  "title",
  "slug",
  "subtitle",
  "summary",
  "content",
  "category",
  "subCategory",
  "contentType",
  "glossaryTerm",
  "glossaryDefinition",
  "featuredImage",
  "tags",
  "readingTime",
  "difficultyLevel",
  "language",
  "isFeatured",
  "sourceReferences",
  "dataSources",
  "relatedArticles",
  "relatedIndicators",
  "relatedNews",
  "relatedPolicies",
  "relatedRankings",
  "relatedPromises",
  "relatedStates",
  "isActive",
];
const ARTICLE_SENSITIVE = ARTICLE_FIELDS.filter((f) => !["isActive", "isFeatured"].includes(f));

async function assertArticleReferencesValid(payload, selfId = null) {
  if (payload.category) {
    const c = await KnowledgeCategory.findById(payload.category).lean();
    if (!c) throw new ApiError(404, "Referenced knowledge category not found");
  }
  if (payload.subCategory) {
    const sc = await KnowledgeCategory.findById(payload.subCategory).lean();
    if (!sc) throw new ApiError(404, "Referenced knowledge subCategory not found");
  }
  if (payload.relatedArticles && selfId && payload.relatedArticles.some((r) => String(r) === String(selfId))) {
    throw new ApiError(400, "An article cannot reference itself in relatedArticles");
  }
  await Promise.all([
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
    assertIdsExist(KnowledgeArticle, payload.relatedArticles, "KnowledgeArticle"),
    assertIdsExist(Indicator, payload.relatedIndicators, "Indicator"),
    assertIdsExist(News, payload.relatedNews, "News"),
    assertIdsExist(GovernmentPolicy, payload.relatedPolicies, "GovernmentPolicy"),
    assertIdsExist(RankingIndex, payload.relatedRankings, "RankingIndex"),
    assertIdsExist(ManifestoPromise, payload.relatedPromises, "ManifestoPromise"),
  ]);
}

export async function listAdminArticles(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 15);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.contentType) filter.contentType = query.contentType;
  const [articles, total] = await Promise.all([
    KnowledgeArticle.find(filter)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    KnowledgeArticle.countDocuments(filter),
  ]);
  return { articles, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createKnowledgeArticle(payload, adminUserId) {
  await assertArticleReferencesValid(payload);
  const safe = pickFields(payload, ARTICLE_FIELDS);
  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.title, (c) => KnowledgeArticle.exists({ slug: c }));
  if (await KnowledgeArticle.exists({ slug })) throw new ApiError(409, "Knowledge article slug already exists");

  const doc = await KnowledgeArticle.create({
    ...safe,
    slug,
    tags: safe.tags ? [...new Set(safe.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))] : [],
    dataSources: dedupeIds(safe.dataSources),
    relatedArticles: dedupeIds(safe.relatedArticles),
    relatedIndicators: dedupeIds(safe.relatedIndicators),
    relatedNews: dedupeIds(safe.relatedNews),
    relatedPolicies: dedupeIds(safe.relatedPolicies),
    relatedRankings: dedupeIds(safe.relatedRankings),
    relatedPromises: dedupeIds(safe.relatedPromises),
    relatedStates: [...new Set((safe.relatedStates || []).map((s) => s.trim().toUpperCase()))],
    publicationStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    versionNumber: 1,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateKnowledgeArticle(id, payload, adminUserId) {
  const doc = await KnowledgeArticle.findById(id);
  if (!doc) throw new ApiError(404, "Knowledge article not found");
  await assertArticleReferencesValid(payload, id);

  const safe = pickFields(payload, ARTICLE_FIELDS);
  if (safe.tags) safe.tags = [...new Set(safe.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  for (const k of [
    "dataSources",
    "relatedArticles",
    "relatedIndicators",
    "relatedNews",
    "relatedPolicies",
    "relatedRankings",
    "relatedPromises",
  ]) {
    if (safe[k]) safe[k] = dedupeIds(safe[k]);
  }
  if (safe.relatedStates) safe.relatedStates = [...new Set(safe.relatedStates.map((s) => s.trim().toUpperCase()))];
  const substantive = hasChanged(doc, safe, ARTICLE_SENSITIVE);
  const currentVersion = doc.versionNumber || 1;
  const setFields = { ...safe, updatedBy: adminUserId };
  if (substantive && (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")) {
    setFields.verificationStatus = "PENDING";
    setFields.verifiedAt = null;
    setFields.verifiedBy = null;
  }

  const updateOps = { $set: setFields };
  if (substantive) {
    setFields.versionNumber = currentVersion + 1;
    updateOps.$push = {
      versionHistory: {
        versionNumber: currentVersion,
        title: doc.title,
        subtitle: doc.subtitle,
        summary: doc.summary,
        content: doc.content,
        contentType: doc.contentType,
        difficultyLevel: doc.difficultyLevel,
        category: doc.category,
        tags: doc.tags,
        relatedStates: doc.relatedStates,
        publicationStatus: doc.publicationStatus,
        verificationStatus: doc.verificationStatus,
        sourceReferences: doc.sourceReferences,
        recordedAt: new Date(),
        recordedBy: adminUserId,
      },
    };
  }

  const updated = await KnowledgeArticle.findOneAndUpdate(
    { _id: id, versionNumber: currentVersion },
    updateOps,
    { returnDocument: "after" }
  ).lean();
  if (!updated) {
    throw new ApiError(409, "Concurrent modification detected on knowledge article; reload and retry");
  }
  return updated;
}

export async function verifyKnowledgeArticle(id, verificationStatus, adminUserId) {
  const doc = await KnowledgeArticle.findById(id);
  if (!doc) throw new ApiError(404, "Knowledge article not found");
  if (verificationStatus === "VERIFIED") assertValidSourcesPresent(doc.sourceReferences);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishKnowledgeArticle(id, adminUserId) {
  const doc = await KnowledgeArticle.findById(id);
  if (!doc) throw new ApiError(404, "Knowledge article not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Knowledge article must be VERIFIED before publishing");
  }
  assertValidSourcesPresent(doc.sourceReferences);
  doc.publicationStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function archiveKnowledgeArticle(id, adminUserId) {
  const doc = await KnowledgeArticle.findById(id);
  if (!doc) throw new ApiError(404, "Knowledge article not found");
  doc.publicationStatus = "ARCHIVED";
  doc.isActive = false;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Constitution ----------
const CONST_FIELDS = [
  "provisionType",
  "partNumber",
  "partTitle",
  "articleNumber",
  "articleTitle",
  "clauseNumber",
  "subClauseNumber",
  "scheduleNumber",
  "scheduleTitle",
  "legalStatus",
  "commencementDate",
  "repealedDate",
  "repealingActReference",
  "originalText",
  "simplifiedExplanation",
  "legalContext",
  "amendmentHistory",
  "amendmentReferences",
  "relatedProvisions",
  "relatedInstitutions",
  "sourceReferences",
  "dataSources",
  "language",
  "displayOrder",
  "isActive",
];
const CONST_SENSITIVE = CONST_FIELDS.filter((f) => !["isActive", "displayOrder"].includes(f));

function deriveProvisionKey(p) {
  if (p.provisionType === "ARTICLE") return `article:${String(p.articleNumber).trim().toLowerCase()}`;
  if (p.provisionType === "SCHEDULE") return `schedule:${String(p.scheduleNumber || p.articleNumber || "0").trim().toLowerCase()}`;
  if (p.provisionType === "PART") return `part:${String(p.partNumber || "0").trim().toLowerCase()}`;
  return `${p.provisionType.toLowerCase()}:${String(p.articleNumber || p.partNumber || p.scheduleNumber || Date.now()).trim().toLowerCase()}`;
}

export async function listAdminConstitution(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 20);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  const [provisions, total] = await Promise.all([
    ConstitutionProvision.find(filter)
      .sort({ displayOrder: 1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ConstitutionProvision.countDocuments(filter),
  ]);
  return { provisions, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createConstitutionProvision(payload, adminUserId) {
  if (payload.relatedProvisions?.length) {
    await assertIdsExist(ConstitutionProvision, payload.relatedProvisions, "ConstitutionProvision");
  }
  await Promise.all([
    assertIdsExist(Institution, payload.relatedInstitutions, "Institution"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, CONST_FIELDS);
  const provisionKey = payload.provisionKey
    ? String(payload.provisionKey).trim().toLowerCase()
    : deriveProvisionKey(safe);
  if (await ConstitutionProvision.exists({ provisionKey })) {
    throw new ApiError(409, `Constitution provision '${provisionKey}' already exists`);
  }

  const doc = await ConstitutionProvision.create({
    ...safe,
    provisionKey,
    publicationStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    versionNumber: 1,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateConstitutionProvision(id, payload, adminUserId) {
  const doc = await ConstitutionProvision.findById(id);
  if (!doc) throw new ApiError(404, "Constitution provision not found");
  if (payload.relatedProvisions?.some((r) => String(r) === String(id))) {
    throw new ApiError(400, "Constitution provision cannot reference itself");
  }
  await Promise.all([
    assertIdsExist(ConstitutionProvision, payload.relatedProvisions, "ConstitutionProvision"),
    assertIdsExist(Institution, payload.relatedInstitutions, "Institution"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, CONST_FIELDS);
  const nextMerged = { ...doc.toObject(), ...safe };
  const nextKey = payload.provisionKey
    ? String(payload.provisionKey).trim().toLowerCase()
    : deriveProvisionKey(nextMerged);
  if (nextKey !== doc.provisionKey && (await ConstitutionProvision.exists({ provisionKey: nextKey, _id: { $ne: id } }))) {
    throw new ApiError(409, `Constitution provision '${nextKey}' already exists`);
  }

  const substantive = hasChanged(doc, safe, CONST_SENSITIVE);
  const currentVersion = doc.versionNumber || 1;
  const setFields = { ...safe, provisionKey: nextKey, updatedBy: adminUserId };
  if (substantive && (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")) {
    setFields.verificationStatus = "PENDING";
    setFields.verifiedAt = null;
    setFields.verifiedBy = null;
  }

  const updateOps = { $set: setFields };
  if (substantive) {
    setFields.versionNumber = currentVersion + 1;
    updateOps.$push = {
      versionHistory: {
        versionNumber: currentVersion,
        originalText: doc.originalText,
        simplifiedExplanation: doc.simplifiedExplanation,
        legalStatus: doc.legalStatus,
        sourceReferences: doc.sourceReferences,
        recordedAt: new Date(),
        recordedBy: adminUserId,
      },
    };
  }

  const updated = await ConstitutionProvision.findOneAndUpdate(
    { _id: id, versionNumber: currentVersion },
    updateOps,
    { returnDocument: "after" }
  ).lean();
  if (!updated) {
    throw new ApiError(409, "Concurrent modification detected on constitution provision; reload and retry");
  }
  return updated;
}

export async function verifyConstitutionProvision(id, verificationStatus, adminUserId) {
  const doc = await ConstitutionProvision.findById(id);
  if (!doc) throw new ApiError(404, "Constitution provision not found");
  if (verificationStatus === "VERIFIED") assertValidSourcesPresent(doc.sourceReferences);
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishConstitutionProvision(id, adminUserId) {
  const doc = await ConstitutionProvision.findById(id);
  if (!doc) throw new ApiError(404, "Constitution provision not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Constitution provision must be VERIFIED before publishing");
  }
  assertValidSourcesPresent(doc.sourceReferences);
  doc.publicationStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Historical Events ----------
const EVENT_FIELDS = [
  "title",
  "slug",
  "description",
  "eventDate",
  "eventEndDate",
  "startYear",
  "endYear",
  "datePrecision",
  "displayDateLabel",
  "isDateApproximate",
  "isDateUncertain",
  "dateUncertaintyNotes",
  "period",
  "historicalEra",
  "category",
  "location",
  "stateCode",
  "relatedPeople",
  "relatedPoliticians",
  "relatedInstitutions",
  "relatedEvents",
  "sourceEvidenceNotes",
  "scholarlyInterpretations",
  "sourceReferences",
  "dataSources",
  "isActive",
];
const EVENT_SENSITIVE = EVENT_FIELDS.filter((f) => f !== "isActive");

async function assertNoEventGraphCycle(eventId, targetRelatedIds = []) {
  if (!eventId || !Array.isArray(targetRelatedIds) || targetRelatedIds.length === 0) return;
  if (targetRelatedIds.some((r) => String(r) === String(eventId))) {
    throw new ApiError(400, "Historical event cannot link to itself in relatedEvents");
  }
  // BFS from candidate related events to prevent circular event references
  const visited = new Set([String(eventId)]);
  const queue = targetRelatedIds.map((r) => String(r));
  while (queue.length > 0) {
    const nextId = queue.shift();
    if (nextId === String(eventId)) {
      throw new ApiError(400, "Circular historical event relationship detected");
    }
    if (visited.has(nextId)) continue;
    visited.add(nextId);
    const ev = await HistoricalEvent.findById(nextId).select("relatedEvents").lean();
    if (ev?.relatedEvents?.length) {
      for (const childId of ev.relatedEvents) {
        if (String(childId) === String(eventId)) {
          throw new ApiError(400, "Circular historical event relationship detected");
        }
        if (!visited.has(String(childId))) queue.push(String(childId));
      }
    }
  }
}

export async function listAdminHistoricalEvents(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 20);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  const [events, total] = await Promise.all([
    HistoricalEvent.find(filter).sort({ startYear: 1, updatedAt: -1 }).skip(skip).limit(limit).lean(),
    HistoricalEvent.countDocuments(filter),
  ]);
  return { events, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createHistoricalEvent(payload, adminUserId) {
  if (payload.category && !(await KnowledgeCategory.exists({ _id: payload.category }))) {
    throw new ApiError(404, "Referenced knowledge category not found");
  }
  await Promise.all([
    assertIdsExist(HistoricalEvent, payload.relatedEvents, "HistoricalEvent"),
    assertIdsExist(Institution, payload.relatedInstitutions, "Institution"),
    assertIdsExist(PoliticianProfile, payload.relatedPoliticians, "PoliticianProfile"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, EVENT_FIELDS);
  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.title, (c) => HistoricalEvent.exists({ slug: c }));
  if (await HistoricalEvent.exists({ slug })) throw new ApiError(409, "Historical event slug already exists");

  const doc = await HistoricalEvent.create({
    ...safe,
    slug,
    publicationStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateHistoricalEvent(id, payload, adminUserId) {
  const doc = await HistoricalEvent.findById(id);
  if (!doc) throw new ApiError(404, "Historical event not found");
  if (payload.relatedEvents) {
    await assertIdsExist(HistoricalEvent, payload.relatedEvents, "HistoricalEvent");
    await assertNoEventGraphCycle(id, payload.relatedEvents);
  }
  await Promise.all([
    assertIdsExist(Institution, payload.relatedInstitutions, "Institution"),
    assertIdsExist(PoliticianProfile, payload.relatedPoliticians, "PoliticianProfile"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, EVENT_FIELDS);
  const substantive = hasChanged(doc, safe, EVENT_SENSITIVE);
  Object.assign(doc, safe);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function verifyHistoricalEvent(id, verificationStatus, adminUserId) {
  const doc = await HistoricalEvent.findById(id);
  if (!doc) throw new ApiError(404, "Historical event not found");
  if (verificationStatus === "VERIFIED") assertValidSourcesPresent(doc.sourceReferences);
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishHistoricalEvent(id, adminUserId) {
  const doc = await HistoricalEvent.findById(id);
  if (!doc) throw new ApiError(404, "Historical event not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Historical event must be VERIFIED before publishing");
  }
  assertValidSourcesPresent(doc.sourceReferences);
  doc.publicationStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Institutions ----------
const INST_FIELDS = [
  "name",
  "slug",
  "shortName",
  "institutionType",
  "category",
  "description",
  "establishmentDate",
  "establishmentYear",
  "legalBasis",
  "constitutionalArticles",
  "responsibilities",
  "headquarters",
  "officialWebsite",
  "parentInstitution",
  "sourceReferences",
  "dataSources",
  "relatedArticles",
  "relatedPolicies",
  "isActive",
];
const INST_SENSITIVE = INST_FIELDS.filter((f) => f !== "isActive");

export async function listAdminInstitutions(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 20);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  const [institutions, total] = await Promise.all([
    Institution.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Institution.countDocuments(filter),
  ]);
  return {
    institutions,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function createInstitution(payload, adminUserId) {
  if (payload.category && !(await KnowledgeCategory.exists({ _id: payload.category }))) {
    throw new ApiError(404, "Referenced knowledge category not found");
  }
  await assertNoParentCycle(
    Institution,
    null,
    payload.parentInstitution,
    "parentInstitution",
    "institution"
  );
  await Promise.all([
    assertIdsExist(KnowledgeArticle, payload.relatedArticles, "KnowledgeArticle"),
    assertIdsExist(GovernmentPolicy, payload.relatedPolicies, "GovernmentPolicy"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, INST_FIELDS);
  safe.name = safe.name.replace(/\s+/g, " ").trim();
  const dupName = await Institution.exists({ name: safe.name }).collation({
    locale: "en",
    strength: 2,
  });
  if (dupName) throw new ApiError(409, "Institution with this name already exists");

  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.name, (c) => Institution.exists({ slug: c }));
  if (await Institution.exists({ slug })) throw new ApiError(409, "Institution slug already exists");

  const doc = await Institution.create({
    ...safe,
    slug,
    publicationStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateInstitution(id, payload, adminUserId) {
  const doc = await Institution.findById(id);
  if (!doc) throw new ApiError(404, "Institution not found");
  if (Object.prototype.hasOwnProperty.call(payload, "parentInstitution")) {
    await assertNoParentCycle(
      Institution,
      id,
      payload.parentInstitution,
      "parentInstitution",
      "institution"
    );
  }
  await Promise.all([
    assertIdsExist(KnowledgeArticle, payload.relatedArticles, "KnowledgeArticle"),
    assertIdsExist(GovernmentPolicy, payload.relatedPolicies, "GovernmentPolicy"),
    assertIdsExist(DataSource, payload.dataSources, "DataSource"),
  ]);

  const safe = pickFields(payload, INST_FIELDS);
  if (safe.name) {
    safe.name = safe.name.replace(/\s+/g, " ").trim();
    const dupName = await Institution.exists({ name: safe.name, _id: { $ne: id } }).collation({
      locale: "en",
      strength: 2,
    });
    if (dupName) throw new ApiError(409, "Institution with this name already exists");
  }
  if (safe.slug && safe.slug !== doc.slug && (await Institution.exists({ slug: safe.slug.trim().toLowerCase(), _id: { $ne: id } }))) {
    throw new ApiError(409, "Institution slug already exists");
  }
  const substantive = hasChanged(doc, safe, INST_SENSITIVE);
  Object.assign(doc, safe);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function verifyInstitution(id, verificationStatus, adminUserId) {
  const doc = await Institution.findById(id);
  if (!doc) throw new ApiError(404, "Institution not found");
  if (verificationStatus === "VERIFIED") assertValidSourcesPresent(doc.sourceReferences);
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishInstitution(id, adminUserId) {
  const doc = await Institution.findById(id);
  if (!doc) throw new ApiError(404, "Institution not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Institution must be VERIFIED before publishing");
  }
  assertValidSourcesPresent(doc.sourceReferences);
  doc.publicationStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

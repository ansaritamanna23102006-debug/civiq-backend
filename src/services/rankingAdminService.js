import mongoose from "mongoose";
import DataSource from "../models/DataSource.js";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import RankingCategory from "../models/RankingCategory.js";
import RankingEntry from "../models/RankingEntry.js";
import RankingIndex from "../models/RankingIndex.js";
import RankingMethodology from "../models/RankingMethodology.js";
import { ApiError } from "../utils/apiResponse.js";
import { roundMetric } from "../utils/indicatorCalculations.js";
import { generateUniqueSlug, slugify } from "../utils/slugUtils.js";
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

// ---------- Categories ----------
const CATEGORY_FIELDS = ["name", "description", "icon", "displayOrder", "isActive"];

export async function listAdminRankingCategories() {
  const categories = await RankingCategory.find()
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  return { categories };
}

export async function createRankingCategory(payload, adminUserId) {
  const safe = pickFields(payload, CATEGORY_FIELDS);
  const name = safe.name.trim().replace(/\s+/g, " ");
  const dupName = await RankingCategory.exists({ name }).collation({ locale: "en", strength: 2 });
  if (dupName) throw new ApiError(409, "Ranking category name already exists");

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(name, (c) => RankingCategory.exists({ slug: c }));
  if (await RankingCategory.exists({ slug })) throw new ApiError(409, "Ranking category slug already exists");

  const cat = await RankingCategory.create({
    ...safe,
    name,
    slug,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return cat.toObject();
}

export async function updateRankingCategory(id, payload, adminUserId) {
  const cat = await RankingCategory.findById(id);
  if (!cat) throw new ApiError(404, "Ranking category not found");

  const safe = pickFields(payload, CATEGORY_FIELDS);
  if (safe.name !== undefined) {
    safe.name = safe.name.trim().replace(/\s+/g, " ");
    const conflict = await RankingCategory.exists({ name: safe.name, _id: { $ne: id } }).collation({
      locale: "en",
      strength: 2,
    });
    if (conflict) throw new ApiError(409, "Ranking category name already exists");
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await RankingCategory.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Ranking category slug already exists");
    }
    cat.slug = nextSlug;
  }

  Object.assign(cat, safe);
  cat.updatedBy = adminUserId;
  await cat.save();
  return cat.toObject();
}

export async function deleteRankingCategory(id) {
  const cat = await RankingCategory.findById(id).lean();
  if (!cat) throw new ApiError(404, "Ranking category not found");
  const referenced = await RankingIndex.exists({ category: id });
  if (referenced) throw new ApiError(409, "Cannot delete ranking category referenced by ranking indexes");
  await RankingCategory.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Methodologies ----------
const METHODOLOGY_FIELDS = [
  "name",
  "description",
  "formulaDescription",
  "indicators",
  "normalizationMethod",
  "missingDataPolicy",
  "tiePolicy",
  "geographicScope",
  "methodologyVersion",
  "sourceReferences",
  "effectiveFrom",
  "effectiveTo",
  "isActive",
];
const METHODOLOGY_SENSITIVE = METHODOLOGY_FIELDS.filter((f) => f !== "isActive");

export async function listAdminMethodologies(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.approvalStatus) filter.approvalStatus = query.approvalStatus;
  if (query.geographicScope) filter.geographicScope = query.geographicScope;

  const [methodologies, total] = await Promise.all([
    RankingMethodology.find(filter)
      .populate({ path: "createdBy updatedBy approvedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RankingMethodology.countDocuments(filter),
  ]);
  return { methodologies, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createMethodology(payload, adminUserId) {
  const safe = pickFields(payload, METHODOLOGY_FIELDS);
  const slugs = safe.indicators.map((i) => i.indicatorSlug.trim().toLowerCase());
  const existingInds = await Indicator.find({ slug: { $in: slugs }, isActive: true })
    .select("slug")
    .lean();
  if (existingInds.length !== slugs.length) {
    throw new ApiError(400, "All methodology indicators must reference existing active Phase 4 Indicator slugs");
  }

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.name, (c) => RankingMethodology.exists({ slug: c }));
  if (await RankingMethodology.exists({ slug })) throw new ApiError(409, "Methodology slug already exists");

  const doc = await RankingMethodology.create({
    ...safe,
    slug,
    approvalStatus: "DRAFT",
    approvedBy: null,
    approvedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateMethodology(id, payload, adminUserId) {
  const doc = await RankingMethodology.findById(id);
  if (!doc) throw new ApiError(404, "Ranking methodology not found");

  const safe = pickFields(payload, METHODOLOGY_FIELDS);
  if (Array.isArray(safe.indicators)) {
    const slugs = safe.indicators.map((i) => i.indicatorSlug.trim().toLowerCase());
    const existingInds = await Indicator.find({ slug: { $in: slugs }, isActive: true })
      .select("slug")
      .lean();
    if (existingInds.length !== slugs.length) {
      throw new ApiError(400, "All methodology indicators must reference existing active Phase 4 Indicator slugs");
    }
  }

  const substantive = hasChanged(doc, safe, METHODOLOGY_SENSITIVE, new Set(["effectiveFrom", "effectiveTo"]));
  if (doc.approvalStatus === "APPROVED" && substantive) {
    const usedByCalculated = await RankingIndex.exists({
      methodologyRef: id,
      "calculationProvenance.calculatedAt": { $ne: null },
    });
    if (usedByCalculated) {
      throw new ApiError(
        409,
        "Cannot mutate formula or weights of an APPROVED methodology already used by calculated rankings; create a new methodology version instead"
      );
    }
    doc.approvalStatus = "DRAFT";
    doc.approvedBy = null;
    doc.approvedAt = null;
  }

  Object.assign(doc, safe);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function approveMethodology(id, adminUserId) {
  const doc = await RankingMethodology.findById(id);
  if (!doc) throw new ApiError(404, "Ranking methodology not found");
  doc.approvalStatus = "APPROVED";
  doc.approvedBy = adminUserId;
  doc.approvedAt = new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function archiveMethodology(id, adminUserId) {
  const doc = await RankingMethodology.findById(id);
  if (!doc) throw new ApiError(404, "Ranking methodology not found");
  doc.approvalStatus = "ARCHIVED";
  doc.isActive = false;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Ranking Indexes ----------
const RANKING_FIELDS = [
  "name",
  "seriesKey",
  "description",
  "category",
  "publisher",
  "methodology",
  "methodologyUrl",
  "methodologyRef",
  "methodologyVersion",
  "methodologyComparable",
  "sourceName",
  "sourceUrl",
  "dataSource",
  "geographicScope",
  "rankingType",
  "rankingDirection",
  "unit",
  "valuationBasis",
  "scaleBasis",
  "edition",
  "reportingYear",
  "publicationDate",
  "coverage",
  "allowTies",
  "isActive",
];
const RANKING_SENSITIVE = RANKING_FIELDS.filter((f) => f !== "isActive");

export async function listAdminRankings(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.rankingType) filter.rankingType = query.rankingType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.geographicScope) filter.geographicScope = query.geographicScope;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [rankings, total] = await Promise.all([
    RankingIndex.find(filter)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ reportingYear: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RankingIndex.countDocuments(filter),
  ]);
  return { rankings, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createRankingIndex(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const cat = await RankingCategory.findById(payload.category).lean();
  if (!cat) throw new ApiError(404, "Referenced ranking category not found");

  if (payload.rankingType === "INDICATOR_DERIVED") {
    if (!payload.methodologyRef) {
      throw new ApiError(400, "INDICATOR_DERIVED ranking requires a methodologyRef");
    }
    const meth = await RankingMethodology.findById(payload.methodologyRef).lean();
    if (!meth) throw new ApiError(404, "Referenced ranking methodology not found");
    if (meth.geographicScope !== payload.geographicScope) {
      throw new ApiError(
        400,
        `Methodology geographicScope (${meth.geographicScope}) must match ranking geographicScope (${payload.geographicScope})`
      );
    }
  }

  const safe = pickFields(payload, RANKING_FIELDS);
  const seriesKey = safe.seriesKey ? safe.seriesKey.trim().toLowerCase() : slugify(safe.name) || "ranking";
  const dupEdition = await RankingIndex.exists({
    seriesKey,
    edition: safe.edition.trim(),
    reportingYear: safe.reportingYear,
  }).collation({ locale: "en", strength: 2 });
  if (dupEdition) {
    throw new ApiError(409, "Ranking edition already exists for this seriesKey and reportingYear");
  }

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(`${seriesKey}-${safe.reportingYear}-${safe.edition}`, (c) =>
        RankingIndex.exists({ slug: c })
      );
  if (await RankingIndex.exists({ slug })) throw new ApiError(409, "Ranking slug already exists");

  const doc = await RankingIndex.create({
    ...safe,
    seriesKey,
    slug,
    status: "DRAFT",
    publishedAt: null,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return RankingIndex.findById(doc._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateRankingIndex(id, payload, adminUserId) {
  const doc = await RankingIndex.findById(id);
  if (!doc) throw new ApiError(404, "Ranking index not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.category) {
    const cat = await RankingCategory.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, "Referenced ranking category not found");
  }
  if (payload.methodologyRef) {
    const meth = await RankingMethodology.findById(payload.methodologyRef).lean();
    if (!meth) throw new ApiError(404, "Referenced ranking methodology not found");
  }

  const safe = pickFields(payload, RANKING_FIELDS);
  if (doc.calculationProvenance?.calculatedAt) {
    const frozen = ["rankingType", "geographicScope", "methodologyRef", "reportingYear", "edition"];
    const mutatedFrozen = frozen.filter(
      (f) => Object.prototype.hasOwnProperty.call(safe, f) && String(safe[f]) !== String(doc[f])
    );
    if (mutatedFrozen.length > 0) {
      throw new ApiError(
        409,
        `Cannot mutate ${mutatedFrozen.join(", ")} after derived ranking entries have been calculated; create a new edition instead`
      );
    }
  }
  const substantive = hasChanged(doc, safe, RANKING_SENSITIVE, new Set(["publicationDate"]));
  Object.assign(doc, safe);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return RankingIndex.findById(doc._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyRankingIndex(id, verificationStatus, adminUserId) {
  const doc = await RankingIndex.findById(id);
  if (!doc) throw new ApiError(404, "Ranking index not found");
  if (verificationStatus === "VERIFIED" && (!doc.sourceName || !isSafeHttpUrl(doc.sourceUrl))) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying ranking");
  }
  if (verificationStatus === "VERIFIED" && doc.rankingType === "INDICATOR_DERIVED") {
    const meth = doc.methodologyRef ? await RankingMethodology.findById(doc.methodologyRef).lean() : null;
    if (!meth || meth.approvalStatus !== "APPROVED") {
      throw new ApiError(400, "INDICATOR_DERIVED rankings require an APPROVED methodology before verification");
    }
    if (meth.geographicScope !== doc.geographicScope) {
      throw new ApiError(400, "Ranking geographicScope must match its approved methodology");
    }
    if (doc.rankingDirection !== "HIGHER_IS_BETTER") {
      throw new ApiError(
        400,
        "INDICATOR_DERIVED rankings compute HIGHER_IS_BETTER composite utility scores; set rankingDirection to HIGHER_IS_BETTER"
      );
    }
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishRankingIndex(id, adminUserId) {
  const doc = await RankingIndex.findById(id);
  if (!doc) throw new ApiError(404, "Ranking index not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Ranking index must be VERIFIED before publishing");
  }
  if (doc.status === "ARCHIVED") {
    throw new ApiError(400, "Archived rankings cannot be directly published");
  }
  doc.status = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function archiveRankingIndex(id, adminUserId) {
  const doc = await RankingIndex.findById(id);
  if (!doc) throw new ApiError(404, "Ranking index not found");
  doc.status = "ARCHIVED";
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Ranking Entries ----------
const ENTRY_FIELDS = [
  "entityType",
  "countryCode",
  "countryName",
  "stateCode",
  "stateName",
  "regionName",
  "indicator",
  "indicatorSlug",
  "rank",
  "score",
  "value",
  "unit",
  "valuationBasis",
  "scaleBasis",
  "previousRank",
  "rankChange",
  "reportingPeriod",
  "reportingYear",
  "sourceName",
  "sourceUrl",
  "dataSource",
  "isActive",
];
const ENTRY_SENSITIVE = ENTRY_FIELDS.filter((f) => f !== "isActive");

export async function listAdminRankingEntries(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 20);
  const filter = {};
  if (query.rankingIndex && mongoose.Types.ObjectId.isValid(query.rankingIndex)) {
    filter.rankingIndex = query.rankingIndex;
  }
  if (query.entityType) filter.entityType = query.entityType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.country) filter.countryCode = query.country.trim().toUpperCase();
  if (query.state) filter.stateCode = query.state.trim().toUpperCase();

  const sortSpec = query.rankingIndex ? { rank: 1, score: -1, _id: 1 } : { updatedAt: -1, _id: 1 };
  const [entries, total] = await Promise.all([
    RankingEntry.find(filter)
      .populate({ path: "rankingIndex", select: "name slug edition reportingYear" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    RankingEntry.countDocuments(filter),
  ]);
  return { entries, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

async function assertEntryIntegrity(rankingDoc, payload, selfId = null) {
  if (payload.indicator) {
    const ind = await Indicator.findById(payload.indicator).lean();
    if (!ind) throw new ApiError(404, "Referenced indicator not found");
  }

  if (payload.rank !== undefined && payload.rank !== null && !rankingDoc.allowTies) {
    const tie = await RankingEntry.exists({
      rankingIndex: rankingDoc._id,
      rank: payload.rank,
      ...(selfId ? { _id: { $ne: selfId } } : {}),
    });
    if (tie) {
      throw new ApiError(
        409,
        `Duplicate rank ${payload.rank} rejected because allowTies is disabled for this ranking edition`
      );
    }
  }

  const dupFilter = { rankingIndex: rankingDoc._id, entityType: payload.entityType };
  if (selfId) dupFilter._id = { $ne: selfId };
  if (payload.entityType === "COUNTRY") dupFilter.countryCode = payload.countryCode;
  else if (payload.entityType === "STATE") dupFilter.stateCode = payload.stateCode;
  else dupFilter.regionName = payload.regionName;

  if (await RankingEntry.exists(dupFilter)) {
    throw new ApiError(409, "Ranking entry already exists for this entity in this ranking edition");
  }
}

export async function createRankingEntry(rankingIndexId, payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const rankingDoc = await RankingIndex.findById(rankingIndexId).lean();
  if (!rankingDoc) throw new ApiError(404, "Referenced ranking index not found");

  const safe = pickFields(payload, ENTRY_FIELDS);
  if (safe.countryCode) safe.countryCode = safe.countryCode.trim().toUpperCase();
  if (safe.stateCode) safe.stateCode = safe.stateCode.trim().toUpperCase();
  safe.reportingYear = safe.reportingYear || rankingDoc.reportingYear;
  safe.unit = safe.unit || rankingDoc.unit || "";

  await assertEntryIntegrity(rankingDoc, safe);

  const entry = await RankingEntry.create({
    ...safe,
    rankingIndex: rankingDoc._id,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return entry.toObject();
}

export async function updateRankingEntry(entryId, payload, adminUserId) {
  const doc = await RankingEntry.findById(entryId);
  if (!doc) throw new ApiError(404, "Ranking entry not found");
  await assertValidDataSource(payload.dataSource);

  const rankingDoc = await RankingIndex.findById(doc.rankingIndex).lean();
  if (!rankingDoc) throw new ApiError(404, "Parent ranking index not found");

  const safe = pickFields(payload, ENTRY_FIELDS);
  if (safe.countryCode) safe.countryCode = safe.countryCode.trim().toUpperCase();
  if (safe.stateCode) safe.stateCode = safe.stateCode.trim().toUpperCase();

  await assertEntryIntegrity(
    rankingDoc,
    {
      entityType: safe.entityType || doc.entityType,
      countryCode: safe.countryCode !== undefined ? safe.countryCode : doc.countryCode,
      stateCode: safe.stateCode !== undefined ? safe.stateCode : doc.stateCode,
      regionName: safe.regionName !== undefined ? safe.regionName : doc.regionName,
      rank: safe.rank !== undefined ? safe.rank : doc.rank,
      indicator: safe.indicator !== undefined ? safe.indicator : doc.indicator,
    },
    doc._id
  );

  const substantive = hasChanged(doc, safe, ENTRY_SENSITIVE);
  Object.assign(doc, safe);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function verifyRankingEntry(entryId, verificationStatus, adminUserId) {
  const doc = await RankingEntry.findById(entryId);
  if (!doc) throw new ApiError(404, "Ranking entry not found");
  if (verificationStatus === "VERIFIED" && (!doc.sourceName || !isSafeHttpUrl(doc.sourceUrl))) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying entry");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteRankingEntry(entryId) {
  const deleted = await RankingEntry.findByIdAndDelete(entryId);
  if (!deleted) throw new ApiError(404, "Ranking entry not found");
  return { deleted: true };
}

// ---------- Derived Ranking Calculation Pipeline ----------
function assignRanksWithPolicy(sortedRows, tiePolicy) {
  const out = [];
  let i = 0;
  let denseRank = 1;
  while (i < sortedRows.length) {
    let j = i + 1;
    while (j < sortedRows.length && sortedRows[j].score === sortedRows[i].score) {
      j += 1;
    }
    const tieCount = j - i;
    let rankVal;
    if (tiePolicy === "DENSE_1223") {
      rankVal = denseRank;
      denseRank += 1;
    } else if (tiePolicy === "FRACTIONAL") {
      rankVal = roundMetric((2 * (i + 1) + tieCount - 1) / 2, 2);
    } else {
      rankVal = i + 1; // COMPETITION_1224
    }
    for (let k = i; k < j; k += 1) {
      out.push({ ...sortedRows[k], rank: rankVal });
    }
    i = j;
  }
  return out;
}

export async function calculateDerivedRanking(rankingId, payload, adminUserId) {
  const ranking = await RankingIndex.findById(rankingId);
  if (!ranking) throw new ApiError(404, "Ranking index not found");
  if (ranking.rankingType !== "INDICATOR_DERIVED") {
    throw new ApiError(400, "Cannot calculate entries for an OFFICIAL_PUBLISHED ranking index");
  }
  if (ranking.calculationProvenance?.calculatedAt || (await RankingEntry.exists({ rankingIndex: ranking._id }))) {
    throw new ApiError(
      409,
      "Calculation already exists for this ranking edition; create a new edition rather than overwriting historical results"
    );
  }

  const methodology = ranking.methodologyRef
    ? await RankingMethodology.findById(ranking.methodologyRef).lean()
    : null;
  if (!methodology || methodology.approvalStatus !== "APPROVED" || methodology.isActive === false) {
    throw new ApiError(400, "An APPROVED active methodology is required before calculating derived rankings");
  }
  if (methodology.geographicScope !== ranking.geographicScope) {
    throw new ApiError(
      400,
      `Methodology geographicScope (${methodology.geographicScope}) does not match ranking geographicScope (${ranking.geographicScope})`
    );
  }
  if (ranking.rankingDirection !== "HIGHER_IS_BETTER") {
    throw new ApiError(
      400,
      "INDICATOR_DERIVED composite scores rank HIGHER_IS_BETTER; configure rankingDirection accordingly"
    );
  }

  const periodType = payload.periodType || "ANNUAL";
  const explicitPeriodLabel = typeof payload.periodLabel === "string" ? payload.periodLabel.trim() : "";
  const indicatorSlugs = methodology.indicators.map((i) => i.indicatorSlug);

  const activeCats = await IndicatorCategory.find({ isActive: true }).select("_id").lean();
  const indicatorDocs = await Indicator.find({
    slug: { $in: indicatorSlugs },
    isActive: true,
    category: { $in: activeCats.map((c) => c._id) },
  }).lean();

  if (indicatorDocs.length !== indicatorSlugs.length) {
    throw new ApiError(400, "One or more methodology indicators are missing or inactive");
  }

  const geoFilter =
    ranking.geographicScope === "STATE"
      ? { geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] }, stateCode: { $ne: "" } }
      : { geographyLevel: "NATIONAL" };

  const obsQuery = {
    indicator: { $in: indicatorDocs.map((d) => d._id) },
    verificationStatus: "VERIFIED",
    reportingYear: ranking.reportingYear,
    periodType,
    ...geoFilter,
  };
  if (explicitPeriodLabel) obsQuery.periodLabel = explicitPeriodLabel;

  const observations = await IndicatorObservation.find(obsQuery).lean();

  if (observations.length === 0) {
    throw new ApiError(400, "Insufficient verified observations to calculate ranking for this reportingYear");
  }

  if (periodType !== "ANNUAL" && !explicitPeriodLabel) {
    const distinctLabels = new Set(observations.map((o) => o.periodLabel).filter(Boolean));
    if (distinctLabels.size > 1) {
      throw new ApiError(
        409,
        "Multiple sub-annual periodLabel values found; specify an explicit periodLabel to avoid mixing periods"
      );
    }
  }

  const indBySlug = new Map(indicatorDocs.map((d) => [d.slug, d]));
  const obsBySlugAndEntity = new Map();

  for (const indSpec of methodology.indicators) {
    const indDoc = indBySlug.get(indSpec.indicatorSlug);
    const matchingObs = observations.filter((o) => String(o.indicator) === String(indDoc._id));
    if (matchingObs.length === 0) {
      throw new ApiError(
        400,
        `Indicator '${indSpec.indicatorSlug}' has no verified observations for ${ranking.reportingYear} (${periodType})`
      );
    }
    if (matchingObs.some((o) => o.unit !== indDoc.unit)) {
      throw new ApiError(409, `Incompatible observation units detected for indicator '${indSpec.indicatorSlug}'`);
    }
    const entityMap = new Map();
    for (const obs of matchingObs) {
      const entityKey = ranking.geographicScope === "STATE" ? obs.stateCode : obs.country;
      if (entityKey && !entityMap.has(entityKey)) entityMap.set(entityKey, obs);
    }
    obsBySlugAndEntity.set(indSpec.indicatorSlug, entityMap);
  }

  const allEntityMap = new Map();
  for (const obs of observations) {
    const key = ranking.geographicScope === "STATE" ? obs.stateCode : obs.country;
    const label = ranking.geographicScope === "STATE" ? obs.state || obs.stateCode : obs.country;
    if (key && !allEntityMap.has(key)) allEntityMap.set(key, label);
  }

  const eligibleEntities = [];
  let excludedCount = 0;

  for (const [entityKey, entityLabel] of allEntityMap.entries()) {
    let missing = false;
    const rawValues = {};
    for (const indSpec of methodology.indicators) {
      const obs = obsBySlugAndEntity.get(indSpec.indicatorSlug)?.get(entityKey);
      if (!obs || typeof obs.value !== "number" || !Number.isFinite(obs.value)) {
        if (methodology.missingDataPolicy === "EXPLICIT_ZERO_JUSTIFIED") {
          rawValues[indSpec.indicatorSlug] = 0;
        } else {
          missing = true;
          break;
        }
      } else {
        rawValues[indSpec.indicatorSlug] = obs.value;
      }
    }
    if (missing) {
      excludedCount += 1;
    } else {
      eligibleEntities.push({ entityKey, entityLabel, rawValues });
    }
  }

  if (methodology.missingDataPolicy === "REQUIRE_ALL_INDICATORS" && excludedCount > 0) {
    throw new ApiError(
      400,
      `Missing verified observations for ${excludedCount} entity/entities under REQUIRE_ALL_INDICATORS policy`
    );
  }
  if (eligibleEntities.length < 2) {
    throw new ApiError(400, "At least two eligible entities with verified observations are required to compute a ranking");
  }

  // Normalize per indicator
  const stats = {};
  for (const indSpec of methodology.indicators) {
    const vals = eligibleEntities.map((e) => e.rawValues[indSpec.indicatorSlug]);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const stdDev = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
    stats[indSpec.indicatorSlug] = { min, max, mean, stdDev };
  }

  const scored = eligibleEntities.map((ent) => {
    let totalScore = 0;
    for (const indSpec of methodology.indicators) {
      const v = ent.rawValues[indSpec.indicatorSlug];
      const st = stats[indSpec.indicatorSlug];
      let norm;
      if (methodology.normalizationMethod === "Z_SCORE") {
        norm = st.stdDev === 0 ? 0 : (v - st.mean) / st.stdDev;
        if (indSpec.direction === "LOWER_IS_BETTER") norm = -norm;
      } else if (st.max === st.min) {
        // Constant zero-range dataset gets a neutral symmetric midpoint regardless of direction
        norm = 0.5;
      } else {
        norm = (v - st.min) / (st.max - st.min);
        if (indSpec.direction === "LOWER_IS_BETTER") norm = 1 - norm;
      }
      totalScore += norm * indSpec.weight;
    }
    return { ...ent, score: roundMetric(totalScore, 4) };
  });

  scored.sort((a, b) => b.score - a.score || a.entityKey.localeCompare(b.entityKey));
  const rankedRows = assignRanksWithPolicy(scored, methodology.tiePolicy);

  const hasTies = new Set(rankedRows.map((r) => r.rank)).size < rankedRows.length;
  if (hasTies && !ranking.allowTies) ranking.allowTies = true;

  const entriesPayload = rankedRows.map((r) => ({
    rankingIndex: ranking._id,
    entityType: ranking.geographicScope === "STATE" ? "STATE" : "COUNTRY",
    ...(ranking.geographicScope === "STATE"
      ? { stateCode: r.entityKey, stateName: r.entityLabel }
      : { countryCode: "IND", countryName: r.entityLabel }),
    rank: r.rank,
    score: r.score,
    value: indicatorSlugs.length === 1 ? r.rawValues[indicatorSlugs[0]] : null,
    unit: indicatorSlugs.length === 1 ? indBySlug.get(indicatorSlugs[0]).unit : ranking.unit || "Composite Score",
    reportingPeriod: explicitPeriodLabel || `${ranking.reportingYear} (${periodType})`,
    reportingYear: ranking.reportingYear,
    sourceName: payload.sourceName || ranking.sourceName,
    sourceUrl: payload.sourceUrl || ranking.sourceUrl,
    dataSource: ranking.dataSource || null,
    verificationStatus: "UNVERIFIED",
    createdBy: new mongoose.Types.ObjectId(adminUserId),
    updatedBy: new mongoose.Types.ObjectId(adminUserId),
  }));

  const createdEntries = await RankingEntry.insertMany(entriesPayload);
  ranking.calculationProvenance = {
    calculatedAt: new Date(),
    methodologyVersion: methodology.methodologyVersion,
    periodType,
    periodLabel: explicitPeriodLabel,
    indicatorSlugs,
    observationCount: observations.length,
    excludedEntitiesCount: excludedCount,
    notes: `Calculated using ${methodology.name} v${methodology.methodologyVersion} (${methodology.normalizationMethod}, ${methodology.missingDataPolicy}, ${methodology.tiePolicy})`,
  };
  ranking.methodologyVersion = methodology.methodologyVersion;
  ranking.coverage = createdEntries.length;
  ranking.updatedBy = adminUserId;
  await ranking.save();

  return {
    ranking: ranking.toObject(),
    entriesCreated: createdEntries.length,
    excludedEntitiesCount: excludedCount,
  };
}

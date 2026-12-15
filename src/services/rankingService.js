import mongoose from "mongoose";
import IndicatorObservation from "../models/IndicatorObservation.js";
import RankingCategory, { DEFAULT_RANKING_CATEGORIES } from "../models/RankingCategory.js";
import RankingEntry from "../models/RankingEntry.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";
import { roundMetric } from "../utils/indicatorCalculations.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function buildPagination(query = {}, defaultLimit = 10) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function extractEntityKey(e) {
  if (e.entityType === "STATE") return `STATE:${e.stateCode}`;
  if (e.entityType === "COUNTRY") return `COUNTRY:${e.countryCode}`;
  return `REGION:${e.regionName}`;
}

function normalizeUnit(u) {
  return String(u || "").trim().toLowerCase();
}

function normalizeProvenanceIndicators(ed) {
  const slugs = ed?.calculationProvenance?.indicatorSlugs;
  return Array.isArray(slugs) ? [...slugs].sort().join(",") : "";
}

function extractPeriodCadence(entry) {
  const rp = String(entry?.reportingPeriod || "").trim();
  if (!rp) return "";
  // Normalize e.g. "2023 (ANNUAL)" vs "2024 (ANNUAL)" to "ANNUAL", while keeping Q1/Q2 distinct
  const paren = rp.match(/\(([^)]+)\)$/);
  if (paren) return paren[1].trim().toUpperCase();
  return rp.replace(/\b(19|20)\d{2}\b/g, "").trim().toUpperCase();
}

function evaluateEditionComparability(prev, curr, prevEntry, currEntry, { cohortChanged = false } = {}) {
  const reasons = [];
  if (!prev || !curr) {
    return { comparable: false, reasons: ["Missing edition record"] };
  }
  if (prev.seriesKey !== curr.seriesKey) {
    reasons.push("Editions belong to different ranking series");
  }
  if (prev.rankingType !== curr.rankingType) {
    reasons.push(`Ranking type changed (${prev.rankingType} vs ${curr.rankingType})`);
  }
  if (prev.geographicScope !== curr.geographicScope) {
    reasons.push(`Geographic scope changed (${prev.geographicScope} vs ${curr.geographicScope})`);
  }
  if (String(prev.publisher || "").trim().toLowerCase() !== String(curr.publisher || "").trim().toLowerCase()) {
    reasons.push(`Publisher changed (${prev.publisher} vs ${curr.publisher})`);
  }
  if (curr.methodologyComparable === false) {
    reasons.push("Edition explicitly flagged as not methodology-comparable with prior edition");
  }
  if (prev.methodologyVersion !== curr.methodologyVersion) {
    reasons.push(`Methodology version changed (${prev.methodologyVersion} vs ${curr.methodologyVersion})`);
  }
  if (
    prev.methodologyRef &&
    curr.methodologyRef &&
    String(prev.methodologyRef) !== String(curr.methodologyRef)
  ) {
    reasons.push("Underlying formal methodology definition changed");
  }
  if (prev.rankingDirection !== curr.rankingDirection) {
    reasons.push(`Ranking direction changed (${prev.rankingDirection} vs ${curr.rankingDirection})`);
  } else if (curr.rankingDirection === "SOURCE_DEFINED") {
    reasons.push("Ranking direction is source-defined; directional movement is not inferred");
  }
  if (normalizeUnit(prev.unit) && normalizeUnit(curr.unit) && normalizeUnit(prev.unit) !== normalizeUnit(curr.unit)) {
    reasons.push(`Units changed (${prev.unit} vs ${curr.unit})`);
  }
  if ((prev.valuationBasis || "NONE") !== (curr.valuationBasis || "NONE")) {
    reasons.push(`Valuation basis changed (${prev.valuationBasis} vs ${curr.valuationBasis})`);
  }
  if ((prev.scaleBasis || "NONE") !== (curr.scaleBasis || "NONE")) {
    reasons.push(`Scale basis changed (${prev.scaleBasis} vs ${curr.scaleBasis})`);
  }
  const prevCoverageNull = prev.coverage === null || prev.coverage === undefined;
  const currCoverageNull = curr.coverage === null || curr.coverage === undefined;
  if (prevCoverageNull !== currCoverageNull || prev.coverage !== curr.coverage) {
    reasons.push(`Geographic coverage cohort changed (${prev.coverage ?? "unspecified"} vs ${curr.coverage ?? "unspecified"})`);
  }
  if (cohortChanged) {
    reasons.push("Participating countries/states cohort changed between editions");
  }
  if (
    curr.rankingType === "INDICATOR_DERIVED" &&
    normalizeProvenanceIndicators(prev) !== normalizeProvenanceIndicators(curr)
  ) {
    reasons.push("Underlying derived indicator definitions changed between editions");
  }
  const prevPType = prev.calculationProvenance?.periodType || extractPeriodCadence(prevEntry);
  const currPType = curr.calculationProvenance?.periodType || extractPeriodCadence(currEntry);
  if (prevPType && currPType && prevPType !== currPType) {
    reasons.push(`Reporting periods differ (${prevPType} vs ${currPType})`);
  }

  return {
    comparable: reasons.length === 0,
    reasons,
  };
}

export async function listPublicRankingCategories() {
  const categories = await RankingCategory.find({ isActive: true })
    .select(PUBLIC_PROJECTION)
    .sort({ displayOrder: 1, name: 1 })
    .lean();

  const counts = await RankingIndex.aggregate([
    { $match: { isActive: true, status: "PUBLISHED", verificationStatus: "VERIFIED" } },
    { $group: { _id: "$category", rankingCount: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.rankingCount]));

  return {
    categories: categories.map((cat) => ({
      ...cat,
      rankingCount: countMap.get(String(cat._id)) || 0,
    })),
  };
}

export async function listPublicRankings(query = {}) {
  const { page, limit, skip } = buildPagination(query, 10);
  const activeCats = await RankingCategory.find({ isActive: true }).select("_id").lean();

  const filter = {
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
    category: { $in: activeCats.map((c) => c._id) },
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const catDoc = mongoose.Types.ObjectId.isValid(rawCat)
      ? await RankingCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await RankingCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true }).select("_id").lean();
    if (!catDoc) return { rankings: [], dataAvailable: false, pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.category = catDoc._id;
  }

  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.edition) filter.edition = query.edition.trim();
  if (query.geographicScope) filter.geographicScope = query.geographicScope;
  if (query.rankingType) filter.rankingType = query.rankingType;
  if (query.seriesKey) filter.seriesKey = query.seriesKey.trim().toLowerCase();
  if (query.search) filter.$text = { $search: query.search.trim() };

  const sortOrder = query.sortOrder === "asc" ? 1 : -1;
  const sortField = ["reportingYear", "publicationDate", "name", "updatedAt"].includes(query.sortBy)
    ? query.sortBy
    : "reportingYear";

  const [rankings, total] = await Promise.all([
    RankingIndex.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ [sortField]: sortOrder, publicationDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RankingIndex.countDocuments(filter),
  ]);

  return {
    rankings,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicRankingBySlug(slug) {
  const ranking = await RankingIndex.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({ path: "methodologyRef", select: "-createdBy -updatedBy -approvedBy -__v" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!ranking || !ranking.category || ranking.category.isActive === false) {
    throw new ApiError(404, "Ranking index not found");
  }

  const verifiedEntryCount = await RankingEntry.countDocuments({
    rankingIndex: ranking._id,
    isActive: true,
    verificationStatus: "VERIFIED",
  });

  return { ranking, verifiedEntryCount, dataAvailable: verifiedEntryCount > 0 };
}

export async function getPublicRankingEntries(slug, query = {}) {
  const { ranking } = await getPublicRankingBySlug(slug);
  const { page, limit, skip } = buildPagination(query, 20);

  const filter = {
    rankingIndex: ranking._id,
    isActive: true,
    verificationStatus: "VERIFIED",
  };
  if (query.entityType) filter.entityType = query.entityType;
  if (query.country) filter.countryCode = query.country.trim().toUpperCase();
  if (query.state) filter.stateCode = query.state.trim().toUpperCase();

  const sortOrder = query.sortOrder === "desc" ? -1 : 1;
  const sortField = ["rank", "score", "value", "countryName", "stateName"].includes(query.sortBy)
    ? query.sortBy
    : "rank";

  const [entries, total] = await Promise.all([
    RankingEntry.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ [sortField]: sortOrder, countryName: 1, stateName: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RankingEntry.countDocuments(filter),
  ]);

  return {
    ranking: {
      _id: ranking._id,
      name: ranking.name,
      slug: ranking.slug,
      edition: ranking.edition,
      reportingYear: ranking.reportingYear,
      rankingType: ranking.rankingType,
      publisher: ranking.publisher,
      coverage: ranking.coverage ?? null,
    },
    entries,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicRankingMethodology(slug) {
  const { ranking } = await getPublicRankingBySlug(slug);
  return {
    ranking: {
      name: ranking.name,
      slug: ranking.slug,
      rankingType: ranking.rankingType,
      publisher: ranking.publisher,
      edition: ranking.edition,
      reportingYear: ranking.reportingYear,
    },
    methodology: ranking.methodology,
    methodologyUrl: ranking.methodologyUrl,
    methodologyVersion: ranking.methodologyVersion,
    rankingDirection: ranking.rankingDirection,
    allowTies: ranking.allowTies,
    methodologyDefinition:
      ranking.rankingType === "INDICATOR_DERIVED" ? ranking.methodologyRef || null : null,
    calculationProvenance:
      ranking.rankingType === "INDICATOR_DERIVED" ? ranking.calculationProvenance : null,
  };
}

export async function getPublicRankingHistory(slug, query = {}) {
  const target = await RankingIndex.findOne({
    $or: [{ slug: slug.toLowerCase() }, { seriesKey: slug.toLowerCase() }],
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon isActive" })
    .lean();

  if (!target || !target.category || target.category.isActive === false) {
    throw new ApiError(404, "Ranking series or edition not found");
  }

  const editions = await RankingIndex.find({
    seriesKey: target.seriesKey,
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .sort({ reportingYear: 1, publicationDate: 1, createdAt: 1 })
    .lean();

  const entityFilter = {};
  if (query.country) {
    entityFilter.entityType = "COUNTRY";
    entityFilter.countryCode = query.country.trim().toUpperCase();
  } else if (query.state) {
    entityFilter.entityType = "STATE";
    entityFilter.stateCode = query.state.trim().toUpperCase();
  } else if (target.geographicScope === "GLOBAL") {
    entityFilter.entityType = "COUNTRY";
    entityFilter.countryCode = "IND";
  }

  const entriesByEdition = new Map();
  if (Object.keys(entityFilter).length > 0) {
    const entries = await RankingEntry.find({
      rankingIndex: { $in: editions.map((e) => e._id) },
      isActive: true,
      verificationStatus: "VERIFIED",
      ...entityFilter,
    })
      .select(PUBLIC_PROJECTION)
      .lean();
    for (const entry of entries) {
      entriesByEdition.set(String(entry.rankingIndex), entry);
    }
  }

  const editionIds = editions.map((e) => e._id);
  const allEditionsVerifiedEntries = await RankingEntry.find({
    rankingIndex: { $in: editionIds },
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select("rankingIndex entityType countryCode stateCode regionName rank")
    .lean();

  const cohortByEdition = new Map();
  const rankTieCountByEdition = new Map();
  for (const row of allEditionsVerifiedEntries) {
    const eid = String(row.rankingIndex);
    if (!cohortByEdition.has(eid)) cohortByEdition.set(eid, new Set());
    cohortByEdition.get(eid).add(extractEntityKey(row));
    if (typeof row.rank === "number") {
      if (!rankTieCountByEdition.has(eid)) rankTieCountByEdition.set(eid, new Map());
      const rm = rankTieCountByEdition.get(eid);
      rm.set(row.rank, (rm.get(row.rank) || 0) + 1);
    }
  }

  const timeline = editions.map((ed, idx) => {
    const prevEd = idx > 0 ? editions[idx - 1] : null;
    const currEntry = entriesByEdition.get(String(ed._id)) || null;
    const prevEntry = prevEd ? entriesByEdition.get(String(prevEd._id)) || null : null;

    let cohortChanged = false;
    if (prevEd) {
      const prevSet = cohortByEdition.get(String(prevEd._id)) || new Set();
      const currSet = cohortByEdition.get(String(ed._id)) || new Set();
      if (prevSet.size >= 2 && currSet.size >= 2) {
        if (prevSet.size !== currSet.size || [...prevSet].some((k) => !currSet.has(k))) {
          cohortChanged = true;
        }
      }
    }

    let comparableWithPrevious = null;
    let comparabilityNote = null;
    let rankMovement = null;
    let scoreMovement = null;

    const currTieCount =
      currEntry && typeof currEntry.rank === "number"
        ? rankTieCountByEdition.get(String(ed._id))?.get(currEntry.rank) || 1
        : 0;
    const prevTieCount =
      prevEd && prevEntry && typeof prevEntry.rank === "number"
        ? rankTieCountByEdition.get(String(prevEd._id))?.get(prevEntry.rank) || 1
        : 0;
    const isTiedPosition = currTieCount > 1 || prevTieCount > 1;

    if (prevEd) {
      const check = evaluateEditionComparability(prevEd, ed, prevEntry, currEntry, { cohortChanged });
      comparableWithPrevious = check.comparable;
      if (!check.comparable) {
        comparabilityNote = check.reasons.join("; ");
      } else if (!currEntry || !prevEntry || typeof currEntry.rank !== "number" || typeof prevEntry.rank !== "number") {
        comparabilityNote = "Previous or current edition rank is unavailable; rankMovement withheld";
      } else {
        rankMovement = prevEntry.rank - currEntry.rank;
        if (typeof currEntry.score === "number" && typeof prevEntry.score === "number") {
          scoreMovement = roundMetric(currEntry.score - prevEntry.score, 4);
        }
        if (isTiedPosition) {
          comparabilityNote = "Rank includes tied cohort position(s)";
        }
      }
    }

    return {
      edition: ed.edition,
      slug: ed.slug,
      reportingYear: ed.reportingYear,
      publicationDate: ed.publicationDate,
      methodologyVersion: ed.methodologyVersion,
      rankingType: ed.rankingType,
      rankingDirection: ed.rankingDirection,
      coverage: ed.coverage ?? null,
      sourceName: ed.sourceName,
      sourceUrl: ed.sourceUrl,
      comparableWithPrevious,
      comparabilityNote,
      isTiedPosition,
      entry: currEntry
        ? {
            rank: currEntry.rank ?? null,
            score: currEntry.score ?? null,
            value: currEntry.value ?? null,
            unit: currEntry.unit || ed.unit || "",
          }
        : null,
      rankMovement,
      scoreMovement,
    };
  });

  return {
    seriesKey: target.seriesKey,
    name: target.name,
    publisher: target.publisher,
    entityFocus: Object.keys(entityFilter).length > 0 ? entityFilter : null,
    editionsCount: timeline.length,
    timeline,
  };
}

export async function getIndiaGlobalPosition(query = {}) {
  const activeCats = await RankingCategory.find({ isActive: true }).select("_id").lean();
  const rankFilter = {
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
    geographicScope: "GLOBAL",
    category: { $in: activeCats.map((c) => c._id) },
  };
  if (query.year) rankFilter.reportingYear = Number.parseInt(query.year, 10);
  if (query.category) {
    const catDoc = await RankingCategory.findOne({
      slug: query.category.trim().toLowerCase(),
      isActive: true,
    })
      .select("_id")
      .lean();
    if (!catDoc) return { dataAvailable: false, positions: [], totalPositions: 0 };
    rankFilter.category = catDoc._id;
  }

  const rankings = await RankingIndex.find(rankFilter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort({ reportingYear: -1, publicationDate: -1 })
    .lean();

  if (rankings.length === 0) {
    return { dataAvailable: false, positions: [], totalPositions: 0 };
  }

  const indiaEntries = await RankingEntry.find({
    rankingIndex: { $in: rankings.map((r) => r._id) },
    entityType: "COUNTRY",
    countryCode: "IND",
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .lean();

  const entryByRanking = new Map(indiaEntries.map((e) => [String(e.rankingIndex), e]));

  const positions = [];
  for (const ranking of rankings) {
    const entry = entryByRanking.get(String(ranking._id));
    if (!entry) continue;

    // Look for immediately prior comparable edition in the same series
    const prevEdition = await RankingIndex.findOne({
      seriesKey: ranking.seriesKey,
      reportingYear: { $lt: ranking.reportingYear },
      isActive: true,
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
    })
      .sort({ reportingYear: -1, publicationDate: -1 })
      .lean();

    let previousRank = entry.previousRank ?? null;
    let rankMovement = null;
    let movementNote = null;

    if (prevEdition) {
      const prevEntry = await RankingEntry.findOne({
        rankingIndex: prevEdition._id,
        entityType: "COUNTRY",
        countryCode: "IND",
        isActive: true,
        verificationStatus: "VERIFIED",
      }).lean();

      const check = evaluateEditionComparability(prevEdition, ranking, prevEntry, entry);
      if (check.comparable && prevEntry && typeof entry.rank === "number" && typeof prevEntry.rank === "number") {
        previousRank = prevEntry.rank ?? previousRank;
        rankMovement = prevEntry.rank - entry.rank;
      } else {
        movementNote = !check.comparable
          ? check.reasons.join("; ")
          : "Previous or current rank is unavailable; rankMovement withheld";
      }
    }

    positions.push({
      rankingName: ranking.name,
      slug: ranking.slug,
      rankingType: ranking.rankingType,
      publisher: ranking.publisher,
      category: ranking.category,
      rank: entry.rank ?? null,
      totalCountriesCovered: ranking.coverage ?? null,
      score: entry.score ?? null,
      value: entry.value ?? null,
      unit: entry.unit || ranking.unit || "",
      reportingYear: ranking.reportingYear,
      edition: ranking.edition,
      previousRank,
      rankMovement,
      movementNote,
      sourceUrl: entry.sourceUrl || ranking.sourceUrl,
      methodologyUrl: ranking.methodologyUrl || "",
      lastVerifiedAt: entry.verifiedAt || ranking.verifiedAt,
    });
  }

  return {
    dataAvailable: positions.length > 0,
    totalPositions: positions.length,
    positions,
  };
}

export async function getIndiaRankingOverview(query = {}) {
  const [globalPos, stateRankings] = await Promise.all([
    getIndiaGlobalPosition(query),
    listPublicRankings({ ...query, geographicScope: "STATE", limit: 10 }),
  ]);
  return {
    dataAvailable: globalPos.dataAvailable || stateRankings.dataAvailable,
    globalPositions: globalPos.positions,
    stateRankingIndices: stateRankings.rankings,
  };
}

export async function getCountryRankings(countryCode, query = {}) {
  const filter = {
    entityType: "COUNTRY",
    countryCode: countryCode.toUpperCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  };
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);

  const entries = await RankingEntry.find(filter)
    .select(PUBLIC_PROJECTION)
    .populate({
      path: "rankingIndex",
      select: "name slug publisher category edition reportingYear geographicScope rankingType sourceUrl status verificationStatus isActive coverage",
      populate: { path: "category", select: "name slug isActive" },
    })
    .sort({ reportingYear: -1, rank: 1 })
    .lean();

  const eligible = entries.filter(
    (e) =>
      e.rankingIndex &&
      e.rankingIndex.isActive !== false &&
      e.rankingIndex.status === "PUBLISHED" &&
      e.rankingIndex.verificationStatus === "VERIFIED" &&
      (!e.rankingIndex.category || e.rankingIndex.category.isActive !== false)
  );

  return {
    countryCode: countryCode.toUpperCase(),
    dataAvailable: eligible.length > 0,
    entries: eligible,
  };
}

export async function listPublicStatesWithRankings() {
  const [stateObsCodes, stateEntryCodes] = await Promise.all([
    IndicatorObservation.distinct("stateCode", {
      verificationStatus: "VERIFIED",
      geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
      stateCode: { $ne: "" },
    }),
    RankingEntry.distinct("stateCode", {
      entityType: "STATE",
      isActive: true,
      verificationStatus: "VERIFIED",
      stateCode: { $ne: "" },
    }),
  ]);
  const codes = [...new Set([...stateObsCodes, ...stateEntryCodes])].sort();
  return { states: codes, totalStates: codes.length };
}

export async function getStateRankingDetail(stateCode, query = {}) {
  const upper = stateCode.toUpperCase();
  const entries = await RankingEntry.find({
    entityType: "STATE",
    stateCode: upper,
    isActive: true,
    verificationStatus: "VERIFIED",
    ...(query.year ? { reportingYear: Number.parseInt(query.year, 10) } : {}),
  })
    .select(PUBLIC_PROJECTION)
    .populate({
      path: "rankingIndex",
      select: "name slug publisher category edition reportingYear rankingType sourceUrl status verificationStatus isActive coverage",
    })
    .sort({ reportingYear: -1, rank: 1 })
    .lean();

  const eligibleEntries = entries.filter(
    (e) =>
      e.rankingIndex &&
      e.rankingIndex.isActive !== false &&
      e.rankingIndex.status === "PUBLISHED" &&
      e.rankingIndex.verificationStatus === "VERIFIED"
  );

  return {
    stateCode: upper,
    dataAvailable: eligibleEntries.length > 0,
    entries: eligibleEntries,
  };
}

export async function getStateRankingHistory(stateCode) {
  const { entries } = await getStateRankingDetail(stateCode);
  return {
    stateCode: stateCode.toUpperCase(),
    dataAvailable: entries.length > 0,
    history: [...entries].sort((a, b) => (a.reportingYear || 0) - (b.reportingYear || 0)),
  };
}

export async function seedRankingReference() {
  const ops = DEFAULT_RANKING_CATEGORIES.map((category) => ({
    updateOne: {
      filter: { slug: category.slug },
      update: { $setOnInsert: { ...category, isActive: true } },
      upsert: true,
    },
  }));
  let categoriesSeeded = 0;
  if (ops.length > 0) {
    const bulkRes = await RankingCategory.bulkWrite(ops);
    categoriesSeeded = bulkRes.upsertedCount || 0;
  }

  const [categories, rankings, entries] = await Promise.all([
    RankingCategory.countDocuments({ isActive: true }),
    RankingIndex.countDocuments(),
    RankingEntry.countDocuments(),
  ]);

  return {
    categoriesSeeded,
    syntheticDataSeeded: false,
    existingCounts: { categories, rankings, entries },
  };
}

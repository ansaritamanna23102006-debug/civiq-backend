import GeographicRegion from "../models/GeographicRegion.js";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import KnowledgeArticle from "../models/KnowledgeArticle.js";
import MapLayer from "../models/MapLayer.js";
import News from "../models/News.js";
import RankingCategory from "../models/RankingCategory.js";
import RankingEntry from "../models/RankingEntry.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";
import { compareStates as compareStatesPhase4 } from "./stateComparisonService.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";
const ACTIVE_VERIFIED_REGION = { isActive: true, status: "ACTIVE", verificationStatus: "VERIFIED" };
const PUB_VERIFIED_LAYER = {
  isActive: true,
  publicationStatus: "PUBLISHED",
  verificationStatus: "VERIFIED",
};

function buildPagination(query = {}, defaultLimit = 20) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveActiveVerifiedRegion(code) {
  const normalized = String(code || "").trim().toUpperCase();
  const region = await GeographicRegion.findOne({ code: normalized, ...ACTIVE_VERIFIED_REGION })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "parentRegion", select: "name slug code regionType status verificationStatus isActive" })
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .lean();
  if (!region) throw new ApiError(404, `Verified geographic region '${normalized}' not found`);
  const parentOk =
    region.parentRegion &&
    region.parentRegion.isActive !== false &&
    region.parentRegion.status === "ACTIVE" &&
    region.parentRegion.verificationStatus === "VERIFIED";
  return { ...region, parentRegion: parentOk ? region.parentRegion : null };
}

export async function getMapOverview() {
  const [countsByType, layers, statesWithBoundaries, districtsCount, districtsWithGeometry] =
    await Promise.all([
      GeographicRegion.aggregate([
        { $match: ACTIVE_VERIFIED_REGION },
        { $group: { _id: "$regionType", count: { $sum: 1 } } },
      ]),
      listPublicMapLayers(),
      GeographicRegion.countDocuments({
        ...ACTIVE_VERIFIED_REGION,
        regionType: { $in: ["STATE", "UNION_TERRITORY"] },
        geometryStatus: "VERIFIED_BOUNDARY",
      }),
      GeographicRegion.countDocuments({ ...ACTIVE_VERIFIED_REGION, regionType: "DISTRICT" }),
      GeographicRegion.countDocuments({
        ...ACTIVE_VERIFIED_REGION,
        regionType: "DISTRICT",
        geometryStatus: "VERIFIED_BOUNDARY",
      }),
    ]);

  const byType = Object.fromEntries(countsByType.map((c) => [c._id, c.count]));
  const totalRegions = Object.values(byType).reduce((sum, n) => sum + n, 0);

  return {
    dataAvailable: totalRegions > 0 || layers.layers.length > 0,
    regionCounts: {
      COUNTRY: byType.COUNTRY || 0,
      STATE: byType.STATE || 0,
      UNION_TERRITORY: byType.UNION_TERRITORY || 0,
      DISTRICT: byType.DISTRICT || 0,
      total: totalRegions,
    },
    geometryCoverage: {
      statesWithVerifiedBoundaries: statesWithBoundaries,
      districtsCurated: districtsCount,
      districtsWithVerifiedBoundaries: districtsWithGeometry,
      districtGeometryNote:
        districtsWithGeometry === 0
          ? "Verified district boundary geometries are currently unavailable; district exploration will omit fabricated polygons."
          : "District polygons are exposed only for districts with curated, source-verified geometry.",
    },
    availableLayersCount: layers.layers.filter((l) => l.availabilityStatus !== "UNAVAILABLE").length,
    totalLayersCount: layers.layers.length,
  };
}

export async function listPublicMapLayers(query = {}) {
  const filter = { ...PUB_VERIFIED_LAYER };
  if (query.layerType) filter.layerType = query.layerType;
  if (query.geographicScope) filter.geographicScope = query.geographicScope;

  const layers = await MapLayer.find(filter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .populate({ path: "indicator", select: "name slug unit dataType isActive" })
    .populate({ path: "rankingIndex", select: "name slug edition reportingYear status verificationStatus isActive" })
    .sort({ layerType: 1, name: 1 })
    .lean();

  // Do not present layers backed by inactive/unpublished/unverified indicators or rankings as active AVAILABLE datasets
  const sanitized = layers.map((layer) => {
    let availabilityStatus = layer.availabilityStatus;
    let unavailableReason = layer.unavailableReason || "";
    if (layer.indicator && layer.indicator.isActive === false) {
      availabilityStatus = "UNAVAILABLE";
      unavailableReason = unavailableReason || "Linked indicator is currently inactive";
    }
    if (
      layer.rankingIndex &&
      (layer.rankingIndex.isActive === false ||
        layer.rankingIndex.status !== "PUBLISHED" ||
        layer.rankingIndex.verificationStatus !== "VERIFIED")
    ) {
      availabilityStatus = "UNAVAILABLE";
      unavailableReason = unavailableReason || "Linked ranking edition is not currently published/verified";
    }
    return {
      ...layer,
      indicator: layer.indicator && layer.indicator.isActive !== false ? layer.indicator : null,
      rankingIndex:
        layer.rankingIndex &&
        layer.rankingIndex.isActive !== false &&
        layer.rankingIndex.status === "PUBLISHED" &&
        layer.rankingIndex.verificationStatus === "VERIFIED"
          ? layer.rankingIndex
          : null,
      availabilityStatus,
      unavailableReason,
    };
  });

  return { layers: sanitized, dataAvailable: sanitized.length > 0 };
}

export async function getPublicMapLayerBySlug(slug) {
  const layer = await MapLayer.findOne({ slug: slug.toLowerCase(), ...PUB_VERIFIED_LAYER })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .populate({ path: "indicator", select: "name slug unit dataType value trend reportingYear sourceName sourceUrl isActive" })
    .populate({ path: "rankingIndex", select: "name slug publisher edition reportingYear rankingType status verificationStatus isActive sourceUrl" })
    .lean();
  if (!layer) throw new ApiError(404, "Map layer not found");
  const { layers } = await listPublicMapLayers({ layerType: layer.layerType });
  const matched = layers.find((l) => l.slug === layer.slug);
  return { layer: matched || layer };
}

export async function listPublicRegions(query = {}) {
  const { page, limit, skip } = buildPagination(query, 25);
  const filter = { ...ACTIVE_VERIFIED_REGION };
  if (query.regionType) filter.regionType = query.regionType;
  if (query.stateCode) filter.stateCode = query.stateCode.trim().toUpperCase();
  if (query.search || query.q) {
    const rx = new RegExp(escapeRegex(String(query.search || query.q).trim()), "i");
    filter.$or = [{ name: rx }, { code: rx }, { stateCode: rx }, { capital: rx }];
  }

  const [regions, total] = await Promise.all([
    GeographicRegion.find(filter)
      .select("-geometry -createdBy -updatedBy -verifiedBy -__v")
      .populate({ path: "parentRegion", select: "name slug code regionType" })
      .sort({ regionType: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GeographicRegion.countDocuments(filter),
  ]);

  return {
    regions,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicRegionByCode(code) {
  const region = await resolveActiveVerifiedRegion(code);
  const childCount = await GeographicRegion.countDocuments({
    parentRegion: region._id,
    ...ACTIVE_VERIFIED_REGION,
  });
  return { region, childRegionsCount: childCount };
}

export async function listPublicStatesAndUTs() {
  const regions = await GeographicRegion.find({
    ...ACTIVE_VERIFIED_REGION,
    regionType: { $in: ["STATE", "UNION_TERRITORY"] },
  })
    .select("-geometry -createdBy -updatedBy -verifiedBy -__v")
    .sort({ name: 1 })
    .lean();
  return { states: regions, total: regions.length, dataAvailable: regions.length > 0 };
}

export async function getPublicStateByCode(stateCode) {
  const normalized = stateCode.trim().toUpperCase();
  const region = await GeographicRegion.findOne({
    ...ACTIVE_VERIFIED_REGION,
    regionType: { $in: ["STATE", "UNION_TERRITORY"] },
    $or: [{ stateCode: normalized }, { code: normalized }],
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .lean();
  if (!region) throw new ApiError(404, `Verified state or UT '${normalized}' not found`);
  const districtsCount = await GeographicRegion.countDocuments({
    parentRegion: region._id,
    regionType: "DISTRICT",
    ...ACTIVE_VERIFIED_REGION,
  });
  return { state: region, curatedDistrictsCount: districtsCount };
}

export async function getPublicStateDistricts(stateCode, query = {}) {
  const { state } = await getPublicStateByCode(stateCode);
  const { page, limit, skip } = buildPagination(query, 30);
  const filter = {
    parentRegion: state._id,
    regionType: "DISTRICT",
    ...ACTIVE_VERIFIED_REGION,
  };
  const [districts, total] = await Promise.all([
    GeographicRegion.find(filter)
      .select(PUBLIC_PROJECTION)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GeographicRegion.countDocuments(filter),
  ]);
  return {
    state: { name: state.name, code: state.code, stateCode: state.stateCode },
    districts,
    dataAvailable: total > 0,
    geometryNote:
      total === 0
        ? "No verified district records are curated for this state yet."
        : "District boundary geometries are included only where verified against an official boundary source.",
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicDistrictByCode(districtCode) {
  const normalized = districtCode.trim().toUpperCase();
  const district = await GeographicRegion.findOne({
    code: normalized,
    regionType: "DISTRICT",
    ...ACTIVE_VERIFIED_REGION,
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "parentRegion", select: "name slug code stateCode regionType status verificationStatus isActive" })
    .populate({ path: "dataSources", select: "name organization website sourceType" })
    .lean();
  if (!district) throw new ApiError(404, `Verified district '${normalized}' not found`);
  const parentOk =
    district.parentRegion &&
    district.parentRegion.isActive !== false &&
    district.parentRegion.status === "ACTIVE" &&
    district.parentRegion.verificationStatus === "VERIFIED";
  if (!parentOk) throw new ApiError(404, `Parent region for district '${normalized}' is unavailable`);
  return { district };
}

export async function getRegionIndicators(code, query = {}) {
  const region = await resolveActiveVerifiedRegion(code);
  if (region.regionType === "DISTRICT") {
    return {
      region: { name: region.name, code: region.code, regionType: region.regionType },
      dataAvailable: false,
      indicators: [],
      notice:
        "Phase 4 canonical IndicatorObservation currently tracks NATIONAL, STATE, and UNION_TERRITORY series; district-level indicator series are unavailable.",
    };
  }

  const activeCats = await IndicatorCategory.find({ isActive: true }).select("_id").lean();
  const activeIndicators = await Indicator.find({
    isActive: true,
    category: { $in: activeCats.map((c) => c._id) },
  })
    .select("name slug unit dataType category")
    .populate({ path: "category", select: "name slug" })
    .lean();
  const indMap = new Map(activeIndicators.map((i) => [String(i._id), i]));

  const obsFilter = {
    indicator: { $in: activeIndicators.map((i) => i._id) },
    verificationStatus: "VERIFIED",
    ...(region.regionType === "COUNTRY"
      ? { geographyLevel: "NATIONAL" }
      : {
          geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
          stateCode: region.stateCode || region.code,
        }),
  };
  if (query.year) obsFilter.reportingYear = Number.parseInt(query.year, 10);

  const observations = await IndicatorObservation.find(obsFilter)
    .select("-createdBy -updatedBy -verifiedBy -__v")
    .sort({ reportingYear: -1, periodEnd: -1 })
    .limit(50)
    .lean();

  const items = observations.map((obs) => ({
    indicator: indMap.get(String(obs.indicator)) || null,
    value: obs.value,
    unit: obs.unit,
    reportingYear: obs.reportingYear,
    periodType: obs.periodType,
    periodLabel: obs.periodLabel,
    sourceName: obs.sourceName,
    sourceUrl: obs.sourceUrl,
  }));

  return {
    region: { name: region.name, code: region.code, regionType: region.regionType },
    dataAvailable: items.length > 0,
    indicators: items,
  };
}

export async function getRegionRankings(code, query = {}) {
  const region = await resolveActiveVerifiedRegion(code);
  if (region.regionType === "DISTRICT") {
    return {
      region: { name: region.name, code: region.code, regionType: region.regionType },
      dataAvailable: false,
      rankings: [],
      notice: "District-level ranking editions are not available.",
    };
  }

  const activeCats = await RankingCategory.find({ isActive: true }).select("_id").lean();
  const idxFilter = {
    isActive: true,
    status: "PUBLISHED",
    verificationStatus: "VERIFIED",
    category: { $in: activeCats.map((c) => c._id) },
  };
  if (query.year) idxFilter.reportingYear = Number.parseInt(query.year, 10);

  const indexes = await RankingIndex.find(idxFilter)
    .select("name slug publisher edition reportingYear rankingType geographicScope coverage sourceUrl")
    .lean();
  const idxMap = new Map(indexes.map((r) => [String(r._id), r]));

  const entryFilter = {
    rankingIndex: { $in: indexes.map((r) => r._id) },
    isActive: true,
    verificationStatus: "VERIFIED",
    ...(region.regionType === "COUNTRY"
      ? { entityType: "COUNTRY", countryCode: "IND" }
      : { entityType: "STATE", stateCode: region.stateCode || region.code }),
  };

  const entries = await RankingEntry.find(entryFilter)
    .select("-createdBy -updatedBy -verifiedBy -__v")
    .sort({ reportingYear: -1, rank: 1 })
    .lean();

  const rankings = entries.map((e) => ({
    rankingIndex: idxMap.get(String(e.rankingIndex)),
    rank: e.rank ?? null,
    score: e.score ?? null,
    value: e.value ?? null,
    unit: e.unit || "",
    reportingYear: e.reportingYear,
    sourceUrl: e.sourceUrl,
  }));

  return {
    region: { name: region.name, code: region.code, regionType: region.regionType },
    dataAvailable: rankings.length > 0,
    rankings,
  };
}

export async function getRegionNews(code, query = {}) {
  const region = await resolveActiveVerifiedRegion(code);
  const { page, limit, skip } = buildPagination(query, 10);
  const filter = { status: "PUBLISHED", verificationStatus: "VERIFIED" };
  if (region.regionType === "COUNTRY") {
    filter.region = "India";
  } else {
    const patterns = [region.name, region.stateCode || region.code]
      .filter(Boolean)
      .map((s) => new RegExp(`^${escapeRegex(s)}$`, "i"));
    filter.state = { $in: patterns };
  }

  const [articles, total] = await Promise.all([
    News.find(filter)
      .select("title slug summary region state publishedAt sourceName sourceUrl")
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    News.countDocuments(filter),
  ]);

  return {
    region: { name: region.name, code: region.code, regionType: region.regionType },
    news: articles,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getRegionKnowledge(code, query = {}) {
  const region = await resolveActiveVerifiedRegion(code);
  const { page, limit, skip } = buildPagination(query, 10);
  const filter = {
    isActive: true,
    publicationStatus: "PUBLISHED",
    verificationStatus: "VERIFIED",
  };
  if (region.regionType !== "COUNTRY") {
    filter.relatedStates = region.stateCode || region.code;
  }

  const [articles, total] = await Promise.all([
    KnowledgeArticle.find(filter)
      .select("title slug subtitle summary contentType difficultyLevel publishedAt")
      .populate({ path: "category", select: "name slug" })
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    KnowledgeArticle.countDocuments(filter),
  ]);

  return {
    region: { name: region.name, code: region.code, regionType: region.regionType },
    articles,
    dataAvailable: total > 0,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function compareMapRegions(query = {}) {
  if (query.indicator && query.states) {
    return compareStatesPhase4(query);
  }
  const rawCodes = String(query.regions || query.states || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (rawCodes.length < 2 || rawCodes.length > 10) {
    throw new ApiError(400, "Specify between 2 and 10 comma-separated region codes in 'regions' or 'states'");
  }
  const found = await GeographicRegion.find({
    code: { $in: rawCodes },
    ...ACTIVE_VERIFIED_REGION,
  })
    .select("-geometry -createdBy -updatedBy -verifiedBy -__v")
    .lean();
  const byCode = new Map(found.map((r) => [r.code, r]));
  const items = rawCodes.map((c) => {
    const r = byCode.get(c);
    if (!r) return { code: c, available: false, region: null };
    return { code: c, available: true, region: r };
  });
  return {
    dataAvailable: items.some((i) => i.available),
    regions: items,
  };
}

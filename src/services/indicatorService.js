import mongoose from "mongoose";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { ApiError } from "../utils/apiResponse.js";
import { sortObservationsChronologically } from "../utils/indicatorCalculations.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function buildPagination(query = {}, defaultLimit = 10) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

async function getActiveCategoryIds() {
  const active = await IndicatorCategory.find({ isActive: true }).select("_id").lean();
  return active.map((c) => c._id);
}

export async function listPublicIndicators(query = {}) {
  const { page, limit, skip } = buildPagination(query, 10);

  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const matchedCategory = mongoose.Types.ObjectId.isValid(rawCat)
      ? await IndicatorCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await IndicatorCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true })
          .select("_id")
          .lean();

    if (!matchedCategory) {
      return {
        indicators: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }
    filter.category = matchedCategory._id;
  } else {
    filter.category = { $in: await getActiveCategoryIds() };
  }

  if (query.geographyLevel) filter.geographyLevel = query.geographyLevel;
  if (query.dataType) filter.dataType = query.dataType;
  if (query.periodType) filter.periodType = query.periodType;
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);

  if (query.state) {
    const stateUpper = String(query.state).trim().toUpperCase();
    const matchingObsIds = await IndicatorObservation.distinct("indicator", {
      verificationStatus: "VERIFIED",
      $or: [{ stateCode: stateUpper }, { state: new RegExp(`^${stateUpper}$`, "i") }],
    });
    filter._id = { $in: matchingObsIds };
  }

  if (query.search) {
    filter.$text = { $search: query.search.trim() };
  }

  const sortField = ["name", "reportingYear", "updatedAt"].includes(query.sortBy)
    ? query.sortBy
    : "reportingYear";
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort =
    query.search && !query.sortBy
      ? { score: { $meta: "textScore" }, reportingYear: -1 }
      : { [sortField]: sortDirection };

  const indicators = await Indicator.find(filter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .lean();
  const total =
    skip === 0 && indicators.length < limit
      ? indicators.length
      : await Indicator.countDocuments(filter);

  return {
    indicators,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function listIndicatorCategoriesWithCounts() {
  const categories = await IndicatorCategory.find({ isActive: true })
    .sort({ name: 1 })
    .select("-__v")
    .lean();
  const counts = await Indicator.aggregate([
    { $match: { isActive: true, verificationStatus: "VERIFIED" } },
    { $group: { _id: "$category", indicatorCount: { $sum: 1 } } },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c.indicatorCount]));
  return categories.map((cat) => ({
    ...cat,
    indicatorCount: countMap.get(String(cat._id)) || 0,
  }));
}

export async function getIndicatorsByCategorySlug(slug, query = {}) {
  const category = await IndicatorCategory.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select("name slug description icon")
    .lean();

  if (!category) {
    throw new ApiError(404, "Indicator category not found");
  }

  const result = await listPublicIndicators({ ...query, category: category.slug });
  return { category, ...result };
}

async function findPublicIndicatorOrThrow(slug) {
  const indicator = await Indicator.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug description icon isActive" })
    .lean();

  if (!indicator || !indicator.category || indicator.category.isActive === false) {
    throw new ApiError(404, "Indicator not found");
  }

  const hasVerified = await IndicatorObservation.exists({
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
  });

  if (!hasVerified) {
    throw new ApiError(404, "No verified data available for this indicator");
  }

  return indicator;
}

export async function getIndicatorDetailBySlug(slug) {
  const indicator = await findPublicIndicatorOrThrow(slug);

  const verifiedObservations = await IndicatorObservation.find({
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .lean();

  const nationalObs = sortObservationsChronologically(
    verifiedObservations.filter((o) => o.geographyLevel === "NATIONAL"),
    "asc"
  );
  const latestObservation =
    nationalObs.length > 0
      ? nationalObs[nationalObs.length - 1]
      : sortObservationsChronologically(verifiedObservations, "desc")[0];

  return {
    indicator,
    latestObservation,
    historicalCount: nationalObs.length,
    historicalObservations: nationalObs,
  };
}

export async function getIndicatorHistory(slug, query = {}) {
  const indicator = await findPublicIndicatorOrThrow(slug);

  const filter = {
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
  };

  if (query.geographyLevel) filter.geographyLevel = query.geographyLevel;
  else filter.geographyLevel = "NATIONAL";

  if (query.state) {
    const upper = String(query.state).trim().toUpperCase();
    filter.$or = [{ stateCode: upper }, { state: new RegExp(`^${upper}$`, "i") }];
    if (!query.geographyLevel) delete filter.geographyLevel;
  }
  if (query.periodType) filter.periodType = query.periodType;
  if (query.fromYear || query.toYear) {
    filter.reportingYear = {};
    if (query.fromYear) filter.reportingYear.$gte = Number.parseInt(query.fromYear, 10);
    if (query.toYear) filter.reportingYear.$lte = Number.parseInt(query.toYear, 10);
  }

  const raw = await IndicatorObservation.find(filter).select(PUBLIC_PROJECTION).lean();
  const observations = sortObservationsChronologically(raw, "asc");

  return {
    indicator: {
      _id: indicator._id,
      name: indicator.name,
      slug: indicator.slug,
      unit: indicator.unit,
      dataType: indicator.dataType,
    },
    observations,
  };
}

export async function getIndicatorStateObservations(slug, query = {}) {
  const indicator = await findPublicIndicatorOrThrow(slug);

  const filter = {
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
    geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
  };
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.periodType) filter.periodType = query.periodType;

  const observations = await IndicatorObservation.find(filter)
    .select(PUBLIC_PROJECTION)
    .sort({ reportingYear: -1, state: 1 })
    .lean();

  return {
    indicator: {
      _id: indicator._id,
      name: indicator.name,
      slug: indicator.slug,
      unit: indicator.unit,
      dataType: indicator.dataType,
    },
    observations,
  };
}

export async function compareIndicatorNationalAndStates(slug, query = {}) {
  const indicator = await findPublicIndicatorOrThrow(slug);

  const verifiedAll = await IndicatorObservation.find({
    indicator: indicator._id,
    verificationStatus: "VERIFIED",
    unit: indicator.unit,
  })
    .select(PUBLIC_PROJECTION)
    .lean();

  if (verifiedAll.length === 0) {
    throw new ApiError(404, "No compatible verified observations available");
  }

  const nationalAll = sortObservationsChronologically(
    verifiedAll.filter((o) => o.geographyLevel === "NATIONAL"),
    "desc"
  );

  const targetYear = query.year
    ? Number.parseInt(query.year, 10)
    : nationalAll[0]?.reportingYear || sortObservationsChronologically(verifiedAll, "desc")[0].reportingYear;
  const targetPeriodType =
    query.periodType ||
    nationalAll.find((o) => o.reportingYear === targetYear)?.periodType ||
    verifiedAll.find((o) => o.reportingYear === targetYear)?.periodType;

  const yearTypeMatched = sortObservationsChronologically(
    verifiedAll.filter((o) => o.reportingYear === targetYear && o.periodType === targetPeriodType),
    "desc"
  );
  const targetPeriodLabel = query.periodLabel
    ? String(query.periodLabel).trim().replace(/\s+/g, " ")
    : yearTypeMatched.find((o) => o.geographyLevel === "NATIONAL")?.periodLabel ||
      yearTypeMatched[0]?.periodLabel ||
      "";

  const periodMatched = yearTypeMatched.filter((o) => o.periodLabel === targetPeriodLabel);

  const nationalObs = periodMatched.find((o) => o.geographyLevel === "NATIONAL") || null;
  const stateObsList = periodMatched.filter(
    (o) => o.geographyLevel === "STATE" || o.geographyLevel === "UNION_TERRITORY"
  );

  const requestedStateCodes = query.states
    ? String(query.states)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    : null;

  let stateComparisons;
  if (requestedStateCodes && requestedStateCodes.length > 0) {
    const byCode = new Map(stateObsList.map((o) => [o.stateCode, o]));
    stateComparisons = requestedStateCodes.map((code) => {
      const obs = byCode.get(code);
      if (!obs) {
        return {
          stateCode: code,
          available: false,
          value: null,
          reason: "No verified observation for this reporting period",
        };
      }
      return {
        stateCode: obs.stateCode,
        state: obs.state,
        geographyLevel: obs.geographyLevel,
        available: true,
        value: obs.value,
        unit: obs.unit,
        periodLabel: obs.periodLabel,
        sourceName: obs.sourceName,
        sourceUrl: obs.sourceUrl,
      };
    });
  } else {
    stateComparisons = stateObsList.map((obs) => ({
      stateCode: obs.stateCode,
      state: obs.state,
      geographyLevel: obs.geographyLevel,
      available: true,
      value: obs.value,
      unit: obs.unit,
      periodLabel: obs.periodLabel,
      sourceName: obs.sourceName,
      sourceUrl: obs.sourceUrl,
    }));
  }

  return {
    indicator: {
      _id: indicator._id,
      name: indicator.name,
      slug: indicator.slug,
      unit: indicator.unit,
      dataType: indicator.dataType,
      methodology: indicator.methodology,
    },
    reportingYear: targetYear,
    periodType: targetPeriodType,
    periodLabel: targetPeriodLabel,
    national: nationalObs
      ? {
          available: true,
          value: nationalObs.value,
          unit: nationalObs.unit,
          periodLabel: nationalObs.periodLabel,
          sourceName: nationalObs.sourceName,
          sourceUrl: nationalObs.sourceUrl,
        }
      : {
          available: false,
          value: null,
          reason: "No verified national observation for this reporting period",
        },
    states: stateComparisons,
  };
}

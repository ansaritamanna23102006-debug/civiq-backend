import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { computeTrend, sortObservationsChronologically } from "../utils/indicatorCalculations.js";

const PUBLIC_INDICATOR_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";
const PUBLIC_OBS_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

async function getActiveCategoryMap() {
  const categories = await IndicatorCategory.find({ isActive: true })
    .sort({ name: 1 })
    .select("-__v")
    .lean();
  return {
    categories,
    activeIds: categories.map((c) => c._id),
  };
}

export async function getDashboardCategories() {
  const { categories, activeIds } = await getActiveCategoryMap();
  const counts = await Indicator.aggregate([
    {
      $match: {
        isActive: true,
        verificationStatus: "VERIFIED",
        category: { $in: activeIds },
      },
    },
    {
      $group: {
        _id: "$category",
        indicatorCount: { $sum: 1 },
        latestReportingYear: { $max: "$reportingYear" },
      },
    },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c]));
  return categories.map((cat) => {
    const stats = countMap.get(String(cat._id));
    return {
      ...cat,
      indicatorCount: stats?.indicatorCount || 0,
      latestReportingYear: stats?.latestReportingYear || null,
    };
  });
}

export async function getDashboardHighlights(limit = 6) {
  const { activeIds } = await getActiveCategoryMap();
  return Indicator.find({
    isActive: true,
    isFeatured: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeIds },
  })
    .select(PUBLIC_INDICATOR_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort({ reportingYear: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
}

export async function getRecentVerifiedUpdates(limit = 10) {
  const { activeIds } = await getActiveCategoryMap();
  const activeIndicators = await Indicator.find({
    isActive: true,
    category: { $in: activeIds },
  })
    .select("_id")
    .lean();
  const activeIndicatorIds = activeIndicators.map((i) => i._id);

  return IndicatorObservation.find({
    verificationStatus: "VERIFIED",
    indicator: { $in: activeIndicatorIds },
  })
    .select(PUBLIC_OBS_PROJECTION)
    .populate({ path: "indicator", select: "name slug unit dataType category" })
    .sort({ verifiedAt: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
}

export async function getDashboardSummary() {
  const categories = await getDashboardCategories();
  const totalVerifiedIndicators = categories.reduce((sum, c) => sum + c.indicatorCount, 0);

  return {
    totalCategories: categories.length,
    totalVerifiedIndicators,
    categories: categories.map((c) => ({
      id: c._id,
      name: c.name,
      slug: c.slug,
      icon: c.icon,
      indicatorCount: c.indicatorCount,
      latestReportingYear: c.latestReportingYear,
      hasVerifiedData: c.indicatorCount > 0,
    })),
  };
}

export async function getDashboardTrends(limit = 6) {
  const { activeIds } = await getActiveCategoryMap();
  const indicators = await Indicator.find({
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeIds },
  })
    .select(PUBLIC_INDICATOR_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .limit(20)
    .lean();

  const trends = [];
  for (const ind of indicators) {
    const obs = await IndicatorObservation.find({
      indicator: ind._id,
      geographyLevel: "NATIONAL",
      verificationStatus: "VERIFIED",
    })
      .select(PUBLIC_OBS_PROJECTION)
      .lean();

    if (obs.length < 2) continue;

    const latestPeriodType = sortObservationsChronologically(obs, "desc")[0].periodType;
    const compatibleObs = sortObservationsChronologically(
      obs.filter((o) => o.periodType === latestPeriodType && o.unit === ind.unit),
      "asc"
    );

    const trendAnalysis = computeTrend(compatibleObs);
    if (!trendAnalysis.sufficientData) continue;

    trends.push({
      indicator: {
        _id: ind._id,
        name: ind.name,
        slug: ind.slug,
        unit: ind.unit,
        dataType: ind.dataType,
        category: ind.category,
      },
      periodType: latestPeriodType,
      trend: trendAnalysis,
      observations: compatibleObs.map((o) => ({
        reportingYear: o.reportingYear,
        periodLabel: o.periodLabel,
        periodStart: o.periodStart,
        periodEnd: o.periodEnd,
        value: o.value,
        sourceName: o.sourceName,
        sourceUrl: o.sourceUrl,
      })),
    });

    if (trends.length >= limit) break;
  }

  return trends;
}

export async function getAvailableStatesFromDashboard() {
  const { activeIds } = await getActiveCategoryMap();
  const activeIndicators = await Indicator.find({
    isActive: true,
    category: { $in: activeIds },
  })
    .select("_id")
    .lean();
  const activeIndicatorIds = activeIndicators.map((i) => i._id);

  return IndicatorObservation.aggregate([
    {
      $match: {
        verificationStatus: "VERIFIED",
        geographyLevel: { $in: ["STATE", "UNION_TERRITORY"] },
        indicator: { $in: activeIndicatorIds },
        stateCode: { $ne: "" },
      },
    },
    {
      $group: {
        _id: "$stateCode",
        state: { $first: "$state" },
        geographyLevel: { $first: "$geographyLevel" },
        indicators: { $addToSet: "$indicator" },
        observationCount: { $sum: 1 },
        latestReportingYear: { $max: "$reportingYear" },
      },
    },
    {
      $project: {
        _id: 0,
        stateCode: "$_id",
        state: 1,
        geographyLevel: 1,
        indicatorCount: { $size: "$indicators" },
        observationCount: 1,
        latestReportingYear: 1,
      },
    },
    { $sort: { state: 1 } },
  ]);
}

export async function getDashboardOverview() {
  const [featuredIndicators, latestObservations, categorySummaries] = await Promise.all([
    getDashboardHighlights(6),
    getRecentVerifiedUpdates(8),
    getDashboardCategories(),
  ]);

  const lastUpdatedAt =
    latestObservations.length > 0
      ? latestObservations[0].verifiedAt || latestObservations[0].updatedAt
      : null;

  return {
    featuredIndicators,
    latestObservations,
    categorySummaries,
    dataAvailable: featuredIndicators.length > 0 || latestObservations.length > 0,
    lastUpdatedAt,
  };
}

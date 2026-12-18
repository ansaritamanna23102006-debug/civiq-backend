import EconomicReport from "../models/EconomicReport.js";
import EconomyCategory from "../models/EconomyCategory.js";
import Indicator from "../models/Indicator.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import TradeRecord from "../models/TradeRecord.js";
import {
  ECONOMY_INDICATOR_CATEGORY_MAP,
  listVerifiedEconomicIndicators,
} from "./economyIndicatorService.js";
import IndicatorCategory from "../models/IndicatorCategory.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function getEconomyCategoriesWithCounts() {
  const [categories, reportCounts, indicatorCatDocs] = await Promise.all([
    EconomyCategory.find({ isActive: true }).sort({ name: 1 }).select("-__v").lean(),
    EconomicReport.aggregate([
      { $match: { status: NEWS_STATUSES.PUBLISHED } },
      { $group: { _id: "$category", reportCount: { $sum: 1 } } },
    ]),
    IndicatorCategory.find({ isActive: true }).select("_id slug").lean(),
  ]);

  const reportCountMap = new Map(reportCounts.map((c) => [String(c._id), c.reportCount]));
  const indCatIdBySlug = new Map(indicatorCatDocs.map((c) => [c.slug, c._id]));

  const indicatorCounts = await Indicator.aggregate([
    { $match: { isActive: true, verificationStatus: "VERIFIED" } },
    { $group: { _id: "$category", indicatorCount: { $sum: 1 } } },
  ]);
  const indCountMap = new Map(indicatorCounts.map((c) => [String(c._id), c.indicatorCount]));

  return categories.map((cat) => {
    const mappedIndSlug = ECONOMY_INDICATOR_CATEGORY_MAP[cat.slug];
    const mappedIndId = mappedIndSlug ? indCatIdBySlug.get(mappedIndSlug) : null;
    return {
      ...cat,
      reportCount: reportCountMap.get(String(cat._id)) || 0,
      indicatorCount: mappedIndId ? indCountMap.get(String(mappedIndId)) || 0 : 0,
    };
  });
}

export async function getEconomyHighlights(limit = 6) {
  const catSlugs = [...new Set(Object.values(ECONOMY_INDICATOR_CATEGORY_MAP))];
  const cats = await IndicatorCategory.find({ slug: { $in: catSlugs }, isActive: true })
    .select("_id")
    .lean();

  return Indicator.find({
    isActive: true,
    isFeatured: true,
    verificationStatus: "VERIFIED",
    category: { $in: cats.map((c) => c._id) },
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort({ reportingYear: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
}

export async function getRecentEconomyUpdates(limit = 10) {
  const catSlugs = [...new Set(Object.values(ECONOMY_INDICATOR_CATEGORY_MAP))];
  const cats = await IndicatorCategory.find({ slug: { $in: catSlugs }, isActive: true })
    .select("_id")
    .lean();
  const inds = await Indicator.find({
    isActive: true,
    category: { $in: cats.map((c) => c._id) },
  })
    .select("_id")
    .lean();

  return IndicatorObservation.find({
    verificationStatus: "VERIFIED",
    indicator: { $in: inds.map((i) => i._id) },
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "indicator", select: "name slug unit dataType category" })
    .sort({ verifiedAt: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
}

export async function getEconomyOverview() {
  const [featuredIndicators, allIndicatorsResult, recentObservations, tradeHighlights] =
    await Promise.all([
      getEconomyHighlights(6),
      listVerifiedEconomicIndicators({ page: 1, limit: 25 }),
      getRecentEconomyUpdates(8),
      TradeRecord.find({ verificationStatus: "VERIFIED" })
        .select(PUBLIC_PROJECTION)
        .sort({ reportingYear: -1, periodEnd: -1 })
        .limit(4)
        .lean(),
    ]);

  const allIndicators = allIndicatorsResult.indicators;
  const pickBySlug = (slugs) => allIndicators.filter((i) => slugs.includes(i.slug));

  const gdp = pickBySlug(["nominal-gdp", "real-gdp-growth-rate", "gdp-growth-rate"]);
  const inflation = pickBySlug(["cpi-retail-inflation", "wpi-inflation", "retail-inflation"]);
  const banking = pickBySlug(["rbi-policy-repo-rate", "bank-credit-growth", "forex-reserves"]);
  const employment = pickBySlug(["unemployment-rate-plfs", "labour-force-participation-rate"]);

  const lastUpdatedAt =
    recentObservations.length > 0
      ? recentObservations[0].verifiedAt || recentObservations[0].updatedAt
      : null;

  return {
    featuredIndicators,
    latestObservations: recentObservations,
    highlights: {
      gdp: gdp.length > 0 ? gdp : null,
      inflation: inflation.length > 0 ? inflation : null,
      banking: banking.length > 0 ? banking : null,
      trade: tradeHighlights.length > 0 ? tradeHighlights : null,
      employment: employment.length > 0 ? employment : null,
    },
    dataAvailable: featuredIndicators.length > 0 || recentObservations.length > 0 || tradeHighlights.length > 0,
    lastUpdatedAt,
  };
}

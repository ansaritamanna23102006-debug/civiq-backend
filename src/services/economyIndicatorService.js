import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { ApiError } from "../utils/apiResponse.js";
import { computeTrend, sortObservationsChronologically } from "../utils/indicatorCalculations.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export const ECONOMY_INDICATOR_CATEGORY_MAP = Object.freeze({
  "gdp-economic-growth": "economy-gdp",
  "inflation-cost-of-living": "economy-gdp",
  "banking-finance": "economy-gdp",
  "imports-exports": "international-position",
  "government-budget": "economy-gdp",
  "taxation-revenue": "economy-gdp",
  "industry-manufacturing": "infrastructure",
  "employment-labour": "employment-labour",
  "foreign-investment": "international-position",
  "infrastructure-investment": "infrastructure",
  "international-trade": "international-position",
});

export const SUPPORTED_ECONOMIC_INDICATORS = Object.freeze([
  {
    name: "Nominal GDP",
    slug: "nominal-gdp",
    description: "India's Gross Domestic Product at current market prices.",
    indicatorCategorySlug: "economy-gdp",
    unit: "INR Crore",
    dataType: "CURRENCY",
  },
  {
    name: "Real GDP Growth Rate",
    slug: "real-gdp-growth-rate",
    description: "Annual or quarterly percentage change in constant-price GDP.",
    indicatorCategorySlug: "economy-gdp",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Consumer Price Index (CPI) Inflation",
    slug: "cpi-retail-inflation",
    description: "Headline year-on-year retail consumer price inflation.",
    indicatorCategorySlug: "economy-gdp",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "RBI Policy Repo Rate",
    slug: "rbi-policy-repo-rate",
    description: "Reserve Bank of India benchmark policy repo rate.",
    indicatorCategorySlug: "economy-gdp",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Fiscal Deficit (% of GDP)",
    slug: "fiscal-deficit-pct-gdp",
    description: "Central government fiscal deficit as a share of nominal GDP.",
    indicatorCategorySlug: "economy-gdp",
    unit: "% of GDP",
    dataType: "PERCENTAGE",
  },
  {
    name: "Unemployment Rate (PLFS)",
    slug: "unemployment-rate-plfs",
    description: "Unemployment rate measured under Periodic Labour Force Survey.",
    indicatorCategorySlug: "employment-labour",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Foreign Direct Investment (FDI) Inflows",
    slug: "fdi-equity-inflows",
    description: "Foreign direct investment inflows into India.",
    indicatorCategorySlug: "international-position",
    unit: "USD Million",
    dataType: "CURRENCY",
  },
]);

export async function initializeEconomyIndicators(adminUserId) {
  if (!adminUserId) {
    throw new ApiError(400, "Admin user ID is required to initialize indicator definitions");
  }

  const categories = await IndicatorCategory.find({ isActive: true }).lean();
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  const results = { created: 0, existing: 0, indicators: [] };

  for (const def of SUPPORTED_ECONOMIC_INDICATORS) {
    const existing = await Indicator.findOne({ slug: def.slug }).lean();
    if (existing) {
      results.existing += 1;
      results.indicators.push(existing);
      continue;
    }

    const targetCategory = catBySlug.get(def.indicatorCategorySlug);
    if (!targetCategory) {
      throw new ApiError(
        400,
        `Required Phase 4 indicator category '${def.indicatorCategorySlug}' is missing; seed indicator categories first`
      );
    }

    const created = await Indicator.create({
      name: def.name,
      slug: def.slug,
      description: def.description,
      category: targetCategory._id,
      unit: def.unit,
      dataType: def.dataType,
      geographyLevel: "NATIONAL",
      value: null,
      verificationStatus: "UNVERIFIED",
      createdBy: adminUserId,
      updatedBy: adminUserId,
    });
    results.created += 1;
    results.indicators.push(created.toObject());
  }

  return results;
}

async function getEconomyLinkedIndicatorCategoryIds(economyCategorySlug) {
  if (economyCategorySlug) {
    const mappedSlug = ECONOMY_INDICATOR_CATEGORY_MAP[economyCategorySlug.toLowerCase()];
    if (!mappedSlug) return [];
    const cat = await IndicatorCategory.findOne({ slug: mappedSlug, isActive: true })
      .select("_id")
      .lean();
    return cat ? [cat._id] : [];
  }

  const targetSlugs = [...new Set(Object.values(ECONOMY_INDICATOR_CATEGORY_MAP))];
  const cats = await IndicatorCategory.find({ slug: { $in: targetSlugs }, isActive: true })
    .select("_id")
    .lean();
  return cats.map((c) => c._id);
}

export async function listVerifiedEconomicIndicators(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const catIds = await getEconomyLinkedIndicatorCategoryIds(query.category);
  if (catIds.length === 0) {
    return { indicators: [], pagination: { page, limit, total: 0, totalPages: 0 } };
  }

  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: catIds },
  };
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.periodType) filter.periodType = query.periodType;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const sortField = ["name", "reportingYear", "updatedAt"].includes(query.sortBy)
    ? query.sortBy
    : "reportingYear";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;

  const [indicators, total] = await Promise.all([
    Indicator.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Indicator.countDocuments(filter),
  ]);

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

export async function getEconomicIndicatorDetailBySlug(slug) {
  const catIds = await getEconomyLinkedIndicatorCategoryIds();
  const indicator = await Indicator.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: catIds },
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug description icon" })
    .lean();

  if (!indicator) {
    throw new ApiError(404, "Verified economic indicator not found");
  }

  const observations = sortObservationsChronologically(
    await IndicatorObservation.find({
      indicator: indicator._id,
      verificationStatus: "VERIFIED",
      geographyLevel: "NATIONAL",
    })
      .select(PUBLIC_PROJECTION)
      .lean(),
    "asc"
  );

  return {
    indicator,
    latestObservation: observations[observations.length - 1] || null,
    historicalObservations: observations,
  };
}

export async function getEconomicTrends(query = {}) {
  const catIds = await getEconomyLinkedIndicatorCategoryIds(query.category);
  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: catIds },
  };
  if (query.indicator) {
    filter.slug = String(query.indicator).trim().toLowerCase();
  }

  const indicators = await Indicator.find(filter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .limit(20)
    .lean();

  const trends = [];
  for (const ind of indicators) {
    const obsFilter = {
      indicator: ind._id,
      geographyLevel: "NATIONAL",
      verificationStatus: "VERIFIED",
    };
    if (query.periodType) obsFilter.periodType = query.periodType;
    if (query.fromYear || query.toYear) {
      obsFilter.reportingYear = {};
      if (query.fromYear) obsFilter.reportingYear.$gte = Number.parseInt(query.fromYear, 10);
      if (query.toYear) obsFilter.reportingYear.$lte = Number.parseInt(query.toYear, 10);
    }

    const rawObs = await IndicatorObservation.find(obsFilter).select(PUBLIC_PROJECTION).lean();
    if (rawObs.length < 2) continue;

    const targetPeriodType =
      query.periodType || sortObservationsChronologically(rawObs, "desc")[0].periodType;
    const compatible = sortObservationsChronologically(
      rawObs.filter((o) => o.periodType === targetPeriodType && o.unit === ind.unit),
      "asc"
    );

    const trend = computeTrend(compatible);
    if (!trend.sufficientData) continue;

    trends.push({
      indicator: {
        _id: ind._id,
        name: ind.name,
        slug: ind.slug,
        unit: ind.unit,
        dataType: ind.dataType,
        category: ind.category,
      },
      periodType: targetPeriodType,
      trend,
      observations: compatible.map((o) => ({
        reportingYear: o.reportingYear,
        periodLabel: o.periodLabel,
        periodStart: o.periodStart,
        periodEnd: o.periodEnd,
        value: o.value,
        sourceName: o.sourceName,
        sourceUrl: o.sourceUrl,
      })),
    });
  }

  return trends;
}

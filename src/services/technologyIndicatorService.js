import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  getIndicatorDetailBySlug,
  getIndicatorHistory,
  listPublicIndicators,
} from "./indicatorService.js";

export const TECHNOLOGY_INDICATOR_CATEGORY_SLUGS = Object.freeze([
  "technology-innovation",
  "energy",
]);

export const SUPPORTED_TECHNOLOGY_INDICATORS = Object.freeze([
  {
    name: "Research and Development Expenditure (Total)",
    slug: "rd-expenditure-total",
    description: "National gross expenditure on research and development (GERD).",
    indicatorCategorySlug: "technology-innovation",
    unit: "INR Crore",
    dataType: "CURRENCY",
  },
  {
    name: "R&D Expenditure (% of GDP)",
    slug: "rd-expenditure-pct-gdp",
    description: "Gross expenditure on research and development expressed as a percentage of GDP.",
    indicatorCategorySlug: "technology-innovation",
    unit: "% of GDP",
    dataType: "PERCENTAGE",
  },
  {
    name: "Patent Applications Filed",
    slug: "patent-applications-filed",
    description: "Total annual patent applications filed in India.",
    indicatorCategorySlug: "technology-innovation",
    unit: "Applications",
    dataType: "COUNT",
  },
  {
    name: "Patent Grants Issued",
    slug: "patent-grants-issued",
    description: "Total annual patents granted.",
    indicatorCategorySlug: "technology-innovation",
    unit: "Grants",
    dataType: "COUNT",
  },
  {
    name: "Scientific & Engineering Research Publications",
    slug: "scientific-research-publications",
    description: "Annual peer-reviewed scientific and engineering publications count.",
    indicatorCategorySlug: "technology-innovation",
    unit: "Publications",
    dataType: "COUNT",
  },
  {
    name: "Internet Penetration Rate",
    slug: "internet-penetration-pct",
    description: "Share of population or subscribers with internet access.",
    indicatorCategorySlug: "technology-innovation",
    unit: "%",
    dataType: "PERCENTAGE",
  },
  {
    name: "Domestic Electronics Production",
    slug: "electronics-production-value",
    description: "Annual value of domestic electronics and hardware production in India.",
    indicatorCategorySlug: "technology-innovation",
    unit: "INR Crore",
    dataType: "CURRENCY",
  },
  {
    name: "Installed Renewable Energy Capacity",
    slug: "renewable-energy-capacity-gw",
    description: "Grid-connected renewable clean-technology generation capacity.",
    indicatorCategorySlug: "energy",
    unit: "GW",
    dataType: "NUMBER",
  },
]);

export async function initializeTechnologyIndicators(adminUserId) {
  if (!adminUserId) {
    throw new ApiError(400, "Admin user ID is required to initialize indicator definitions");
  }

  const categories = await IndicatorCategory.find({
    slug: { $in: TECHNOLOGY_INDICATOR_CATEGORY_SLUGS },
    isActive: true,
  }).lean();
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  const results = { created: 0, existing: 0, indicators: [] };

  for (const def of SUPPORTED_TECHNOLOGY_INDICATORS) {
    const targetCategory = catBySlug.get(def.indicatorCategorySlug);
    if (!targetCategory) {
      throw new ApiError(
        400,
        `Required Phase 4 indicator category '${def.indicatorCategorySlug}' is missing; seed indicator categories first`
      );
    }

    const existing = await Indicator.findOne({ slug: def.slug }).lean();
    if (existing) {
      results.existing += 1;
      results.indicators.push(existing);
      continue;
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

export async function listVerifiedTechnologyIndicators(query = {}) {
  if (query.category) {
    const requested = String(query.category).trim().toLowerCase();
    if (!TECHNOLOGY_INDICATOR_CATEGORY_SLUGS.includes(requested)) {
      const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
      const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
      return { indicators: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    return listPublicIndicators({ ...query, category: requested });
  }

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const cats = await IndicatorCategory.find({
    slug: { $in: TECHNOLOGY_INDICATOR_CATEGORY_SLUGS },
    isActive: true,
  })
    .select("_id")
    .lean();

  if (cats.length === 0) {
    return { indicators: [], pagination: { page, limit, total: 0, totalPages: 0 } };
  }

  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: cats.map((c) => c._id) },
  };
  if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [indicators, total] = await Promise.all([
    Indicator.find(filter)
      .select("-createdBy -updatedBy -verifiedBy -__v")
      .populate({ path: "category", select: "name slug icon" })
      .sort({ reportingYear: -1, updatedAt: -1 })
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

async function assertTechnologyScopedIndicator(slug) {
  const cats = await IndicatorCategory.find({
    slug: { $in: TECHNOLOGY_INDICATOR_CATEGORY_SLUGS },
    isActive: true,
  })
    .select("_id")
    .lean();

  const match = await Indicator.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    category: { $in: cats.map((c) => c._id) },
  })
    .select("_id")
    .lean();

  if (!match) {
    throw new ApiError(404, "Technology indicator not found");
  }
}

export async function getTechnologyIndicatorDetailBySlug(slug) {
  await assertTechnologyScopedIndicator(slug);
  return getIndicatorDetailBySlug(slug);
}

export async function getTechnologyIndicatorHistoryBySlug(slug, query = {}) {
  await assertTechnologyScopedIndicator(slug);
  return getIndicatorHistory(slug, query);
}

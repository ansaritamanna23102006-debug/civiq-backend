import { NEWS_STATUSES } from "../utils/statusConstants.js";
import TechnologyCategory, { DEFAULT_TECHNOLOGY_CATEGORIES } from "../models/TechnologyCategory.js";
import TechnologyInitiative from "../models/TechnologyInitiative.js";
import TechnologyOrganization from "../models/TechnologyOrganization.js";
import TechnologyReport from "../models/TechnologyReport.js";
import { ApiError } from "../utils/apiResponse.js";
import { listVerifiedTechnologyIndicators } from "./technologyIndicatorService.js";
import { getFeaturedInitiatives, listPublicInitiatives } from "./technologyInitiativeService.js";
import { listPublicOrganizations } from "./technologyOrganizationService.js";
import { listPublicTechReports } from "./technologyReportService.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function seedTechnologyCategories() {
  const ops = DEFAULT_TECHNOLOGY_CATEGORIES.map((category) => ({
    updateOne: {
      filter: { slug: category.slug },
      update: { $setOnInsert: { ...category, isActive: true } },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await TechnologyCategory.bulkWrite(ops);
  }
  return TechnologyCategory.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).lean();
}

export async function getTechnologyCategoriesWithCounts() {
  const [categories, orgCounts, initCounts, reportCounts] = await Promise.all([
    TechnologyCategory.find({ isActive: true })
      .sort({ displayOrder: 1, name: 1 })
      .select("-__v")
      .lean(),
    TechnologyOrganization.aggregate([
      { $match: { isActive: true, verificationStatus: "VERIFIED" } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]),
    TechnologyInitiative.aggregate([
      { $match: { isActive: true, verificationStatus: "VERIFIED" } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]),
    TechnologyReport.aggregate([
      { $match: { status: NEWS_STATUSES.PUBLISHED } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]),
  ]);

  const orgMap = new Map(orgCounts.map((c) => [String(c._id), c.count]));
  const initMap = new Map(initCounts.map((c) => [String(c._id), c.count]));
  const reportMap = new Map(reportCounts.map((c) => [String(c._id), c.count]));

  return categories.map((cat) => {
    const id = String(cat._id);
    return {
      ...cat,
      organizationCount: orgMap.get(id) || 0,
      initiativeCount: initMap.get(id) || 0,
      reportCount: reportMap.get(id) || 0,
    };
  });
}

export async function getPublicTechCategoryBySlug(slug, query = {}) {
  const category = await TechnologyCategory.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select("-__v")
    .lean();

  if (!category) {
    throw new ApiError(404, "Technology category not found");
  }

  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const [orgRes, initRes, reportRes] = await Promise.all([
    listPublicOrganizations({ category: String(category._id), page: 1, limit }),
    listPublicInitiatives({ category: String(category._id), page: 1, limit }),
    listPublicTechReports({ category: String(category._id), page: 1, limit }),
  ]);

  return {
    category,
    organizations: orgRes.organizations,
    initiatives: initRes.initiatives,
    reports: reportRes.reports,
  };
}

export async function getTechnologyOverview() {
  const [
    categories,
    featuredInitiatives,
    featuredOrgRes,
    recentInitRes,
    indicatorsRes,
    reportsRes,
  ] = await Promise.all([
    getTechnologyCategoriesWithCounts(),
    getFeaturedInitiatives(6),
    listPublicOrganizations({ featured: "true", page: 1, limit: 6 }),
    listPublicInitiatives({ page: 1, limit: 6, sortBy: "updatedAt", sortOrder: "desc" }),
    listVerifiedTechnologyIndicators({ page: 1, limit: 10 }),
    listPublicTechReports({ page: 1, limit: 6 }),
  ]);

  const featuredOrganizations = featuredOrgRes.organizations;
  const recentDevelopments = recentInitRes.initiatives;
  const indicators = indicatorsRes.indicators;
  const latestReports = reportsRes.reports;

  const dataAvailable =
    featuredInitiatives.length > 0 ||
    featuredOrganizations.length > 0 ||
    recentDevelopments.length > 0 ||
    indicators.length > 0 ||
    latestReports.length > 0;

  return {
    categories,
    featuredInitiatives,
    featuredOrganizations,
    recentDevelopments,
    indicators,
    latestReports,
    dataAvailable,
  };
}

export async function searchPublicTechnology(query = {}) {
  const raw = String(query.q ?? query.search ?? "").trim();
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;
  const regex = new RegExp(escapeRegex(raw), "i");

  const [activeCategories, activeVerifiedOrgs] = await Promise.all([
    TechnologyCategory.find({ isActive: true }).select("_id").lean(),
    TechnologyOrganization.find({ isActive: true, verificationStatus: "VERIFIED" })
      .select("_id")
      .lean(),
  ]);
  const activeCatIds = activeCategories.map((c) => c._id);
  const verifiedOrgIds = activeVerifiedOrgs.map((o) => o._id);

  const windowLimit = skip + limit;
  const catFilter = {
    isActive: true,
    $or: [{ name: regex }, { description: regex }],
  };
  const orgFilter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeCatIds },
    $or: [{ name: regex }, { description: regex }, { headquarters: regex }],
  };
  const initFilter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeCatIds },
    organization: { $in: verifiedOrgIds },
    $or: [{ title: regex }, { shortDescription: regex }, { technologiesUsed: regex }],
  };
  const repFilter = {
    status: NEWS_STATUSES.PUBLISHED,
    category: { $in: activeCatIds },
    $or: [{ title: regex }, { summary: regex }, { content: regex }],
  };

  const [cats, catTotal, orgs, orgTotal, inits, initTotal, reports, repTotal] = await Promise.all([
    TechnologyCategory.find(catFilter)
      .select("name slug description icon")
      .sort({ displayOrder: 1, name: 1 })
      .limit(windowLimit)
      .lean(),
    TechnologyCategory.countDocuments(catFilter),
    TechnologyOrganization.find(orgFilter)
      .select("name slug description organizationType category headquarters sourceName sourceUrl")
      .populate({ path: "category", select: "name slug" })
      .sort({ isFeatured: -1, name: 1 })
      .limit(windowLimit)
      .lean(),
    TechnologyOrganization.countDocuments(orgFilter),
    TechnologyInitiative.find(initFilter)
      .select("title slug shortDescription initiativeType status category organization sourceName sourceUrl")
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "organization", select: "name slug" })
      .sort({ isFeatured: -1, updatedAt: -1 })
      .limit(windowLimit)
      .lean(),
    TechnologyInitiative.countDocuments(initFilter),
    TechnologyReport.find(repFilter)
      .select("title slug summary reportType category publishedAt sources")
      .populate({ path: "category", select: "name slug" })
      .sort({ publishedAt: -1 })
      .limit(windowLimit)
      .lean(),
    TechnologyReport.countDocuments(repFilter),
  ]);

  const combined = [
    ...cats.map((item) => ({ contentType: "CATEGORY", ...item })),
    ...orgs.map((item) => ({ contentType: "ORGANIZATION", ...item })),
    ...inits.map((item) => ({ contentType: "INITIATIVE", ...item })),
    ...reports.map((item) => ({ contentType: "REPORT", ...item })),
  ];

  const total = catTotal + orgTotal + initTotal + repTotal;
  const results = combined.slice(skip, skip + limit);

  return {
    query: raw,
    results,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

import mongoose from "mongoose";
import TechnologyCategory from "../models/TechnologyCategory.js";
import TechnologyOrganization from "../models/TechnologyOrganization.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function listPublicOrganizations(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const activeCategories = await TechnologyCategory.find({ isActive: true }).select("_id").lean();
  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeCategories.map((c) => c._id) },
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const matchedCat = mongoose.Types.ObjectId.isValid(rawCat)
      ? await TechnologyCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await TechnologyCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matchedCat) {
      return { organizations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = matchedCat._id;
  }

  if (query.organizationType) filter.organizationType = query.organizationType;
  if (query.featured === "true") filter.isFeatured = true;
  if (query.featured === "false") filter.isFeatured = false;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const allowedSorts = ["name", "establishedYear", "updatedAt"];
  const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : null;
  const sortDir = query.sortOrder === "asc" ? 1 : -1;
  const sort = sortField ? { [sortField]: sortDir } : { isFeatured: -1, name: 1 };

  const [organizations, total] = await Promise.all([
    TechnologyOrganization.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyOrganization.countDocuments(filter),
  ]);

  return {
    organizations,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getPublicOrganizationBySlug(slug) {
  const organization = await TechnologyOrganization.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!organization || !organization.category || organization.category.isActive === false) {
    throw new ApiError(404, "Technology organization not found");
  }

  return organization;
}

import mongoose from "mongoose";
import TechnologyCategory from "../models/TechnologyCategory.js";
import TechnologyInitiative from "../models/TechnologyInitiative.js";
import TechnologyOrganization from "../models/TechnologyOrganization.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function listPublicInitiatives(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const [activeCategories, activeVerifiedOrgs] = await Promise.all([
    TechnologyCategory.find({ isActive: true }).select("_id").lean(),
    TechnologyOrganization.find({ isActive: true, verificationStatus: "VERIFIED" })
      .select("_id")
      .lean(),
  ]);

  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    category: { $in: activeCategories.map((c) => c._id) },
    organization: { $in: activeVerifiedOrgs.map((o) => o._id) },
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const matchedCat = mongoose.Types.ObjectId.isValid(rawCat)
      ? await TechnologyCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await TechnologyCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matchedCat) {
      return { initiatives: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = matchedCat._id;
  }

  if (query.organization) {
    const rawOrg = String(query.organization).trim();
    const matchedOrg = mongoose.Types.ObjectId.isValid(rawOrg)
      ? await TechnologyOrganization.findOne({
          _id: rawOrg,
          isActive: true,
          verificationStatus: "VERIFIED",
        })
          .select("_id")
          .lean()
      : await TechnologyOrganization.findOne({
          slug: rawOrg.toLowerCase(),
          isActive: true,
          verificationStatus: "VERIFIED",
        })
          .select("_id")
          .lean();
    if (!matchedOrg) {
      return { initiatives: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.organization = matchedOrg._id;
  }

  if (query.initiativeType) filter.initiativeType = query.initiativeType;
  if (query.status) filter.status = query.status;
  if (query.featured === "true") filter.isFeatured = true;
  if (query.featured === "false") filter.isFeatured = false;
  if (query.fromDate || query.toDate) {
    filter.launchDate = {};
    if (query.fromDate) filter.launchDate.$gte = new Date(query.fromDate);
    if (query.toDate) filter.launchDate.$lte = new Date(query.toDate);
  }
  if (query.search) filter.$text = { $search: query.search.trim() };

  const allowedSorts = ["launchDate", "announcementDate", "title", "updatedAt"];
  const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : null;
  const sortDir = query.sortOrder === "asc" ? 1 : -1;
  const sort = sortField ? { [sortField]: sortDir } : { isFeatured: -1, launchDate: -1, updatedAt: -1 };

  const [initiatives, total] = await Promise.all([
    TechnologyInitiative.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "organization", select: "name slug organizationType" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyInitiative.countDocuments(filter),
  ]);

  return {
    initiatives,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getFeaturedInitiatives(limit = 6) {
  const result = await listPublicInitiatives({ featured: "true", page: 1, limit });
  return result.initiatives;
}

export async function getPublicInitiativeBySlug(slug) {
  const initiative = await TechnologyInitiative.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({
      path: "organization",
      select: "name slug organizationType headquarters website isActive verificationStatus",
    })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (
    !initiative ||
    !initiative.category ||
    initiative.category.isActive === false ||
    !initiative.organization ||
    initiative.organization.isActive === false ||
    initiative.organization.verificationStatus !== "VERIFIED"
  ) {
    throw new ApiError(404, "Technology initiative not found");
  }

  return initiative;
}

import mongoose from "mongoose";
import BusinessProfile from "../models/BusinessProfile.js";
import IndustrySector from "../models/IndustrySector.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listVerifiedBusinesses(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const activeSectors = await IndustrySector.find({ isActive: true }).select("_id").lean();
  const filter = {
    isActive: true,
    verificationStatus: "VERIFIED",
    industrySector: { $in: activeSectors.map((s) => s._id) },
  };

  if (query.industry) {
    const rawInd = String(query.industry).trim();
    const matched = mongoose.Types.ObjectId.isValid(rawInd)
      ? await IndustrySector.findOne({ _id: rawInd, isActive: true }).select("_id").lean()
      : await IndustrySector.findOne({ slug: rawInd.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matched) {
      return { businesses: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.industrySector = matched._id;
  }

  if (query.businessType) filter.businessType = query.businessType;
  if (query.featured === "true") filter.isFeatured = true;
  if (query.featured === "false") filter.isFeatured = false;
  if (query.headquarters) {
    filter.headquarters = new RegExp(escapeRegex(query.headquarters.trim()), "i");
  }
  if (query.search) {
    filter.$text = { $search: query.search.trim() };
  }

  const [businesses, total] = await Promise.all([
    BusinessProfile.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "industrySector", select: "name slug" })
      .sort({ isFeatured: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    BusinessProfile.countDocuments(filter),
  ]);

  return {
    businesses,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getFeaturedBusinesses(limit = 6) {
  const result = await listVerifiedBusinesses({ featured: "true", page: 1, limit });
  return result.businesses;
}

export async function getVerifiedBusinessBySlug(slug) {
  const business = await BusinessProfile.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "industrySector", select: "name slug isActive" })
    .lean();

  if (!business || !business.industrySector || business.industrySector.isActive === false) {
    throw new ApiError(404, "Business profile not found");
  }

  return business;
}

import GovernmentPolicy from "../models/GovernmentPolicy.js";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPublicPolicies(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = { isActive: true, verificationStatus: "VERIFIED" };
  if (query.ministry) {
    filter.implementingMinistry = new RegExp(escapeRegex(query.ministry.trim()), "i");
  }
  if (query.department) filter.department = new RegExp(escapeRegex(query.department.trim()), "i");
  if (query.governmentLevel) filter.governmentLevel = query.governmentLevel;
  if (query.policyType) filter.policyType = query.policyType;
  if (query.status) filter.policyStatus = query.status;
  if (query.year) {
    const y = Number.parseInt(query.year, 10);
    filter.launchDate = {
      $gte: new Date(Date.UTC(y, 0, 1)),
      $lte: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)),
    };
  }
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [policies, total] = await Promise.all([
    GovernmentPolicy.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ launchDate: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GovernmentPolicy.countDocuments(filter),
  ]);

  return {
    policies,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicPolicyBySlug(slug) {
  const policy = await GovernmentPolicy.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!policy) throw new ApiError(404, "Government policy not found");

  let linkedIndicators = [];
  if (Array.isArray(policy.relatedIndicators) && policy.relatedIndicators.length > 0) {
    const activeCats = await IndicatorCategory.find({ isActive: true }).select("_id").lean();
    linkedIndicators = await Indicator.find({
      slug: { $in: policy.relatedIndicators },
      isActive: true,
      verificationStatus: "VERIFIED",
      category: { $in: activeCats.map((c) => c._id) },
    })
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .lean();
  }

  return { policy, linkedIndicators };
}

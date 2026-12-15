import EconomyCategory, { DEFAULT_ECONOMY_CATEGORIES } from "../models/EconomyCategory.js";
import Indicator from "../models/Indicator.js";
import IndustrySector, { DEFAULT_INDUSTRY_SECTORS } from "../models/IndustrySector.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function seedEconomyCategories() {
  const ops = DEFAULT_ECONOMY_CATEGORIES.map((category) => ({
    updateOne: {
      filter: { slug: category.slug },
      update: { $setOnInsert: { ...category, isActive: true } },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await EconomyCategory.bulkWrite(ops);
  }
  return EconomyCategory.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function seedIndustrySectors() {
  const ops = DEFAULT_INDUSTRY_SECTORS.map((sector) => ({
    updateOne: {
      filter: { slug: sector.slug },
      update: { $setOnInsert: { ...sector, isActive: true } },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await IndustrySector.bulkWrite(ops);
  }
  return IndustrySector.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function listActiveSectors(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const filter = { isActive: true };
  if (query.search && typeof query.search === "string" && query.search.trim()) {
    filter.$text = { $search: query.search.trim() };
  }

  const [sectors, total] = await Promise.all([
    IndustrySector.find(filter)
      .select("-createdBy -updatedBy -__v")
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    IndustrySector.countDocuments(filter),
  ]);

  return {
    sectors,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getActiveSectorBySlug(slug) {
  const sector = await IndustrySector.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select("-createdBy -updatedBy -__v")
    .lean();

  if (!sector) {
    throw new ApiError(404, "Industry sector not found");
  }

  let linkedIndicators = [];
  if (Array.isArray(sector.relatedIndicatorSlugs) && sector.relatedIndicatorSlugs.length > 0) {
    linkedIndicators = await Indicator.find({
      slug: { $in: sector.relatedIndicatorSlugs },
      isActive: true,
      verificationStatus: "VERIFIED",
    })
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon" })
      .lean();
  }

  return { sector, linkedIndicators };
}

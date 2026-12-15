import NewsCategory, { DEFAULT_NEWS_CATEGORIES } from "../models/NewsCategory.js";
import News, { NEWS_STATUSES } from "../models/News.js";
import { ApiError } from "../utils/apiResponse.js";
import { slugify } from "../utils/slugUtils.js";

export async function seedNewsCategories() {
  const operations = DEFAULT_NEWS_CATEGORIES.map((category) => ({
    updateOne: {
      filter: { slug: category.slug },
      update: { $setOnInsert: { ...category, isActive: true } },
      upsert: true,
    },
  }));

  if (operations.length > 0) {
    await NewsCategory.bulkWrite(operations);
  }
  return NewsCategory.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function listActiveCategoriesWithCounts() {
  const [categories, counts] = await Promise.all([
    NewsCategory.find({ isActive: true }).sort({ name: 1 }).select("-__v").lean(),
    News.aggregate([
      { $match: { status: NEWS_STATUSES.PUBLISHED } },
      { $group: { _id: "$category", articleCount: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((entry) => [String(entry._id), entry.articleCount]));

  return categories.map((cat) => ({
    ...cat,
    articleCount: countMap.get(String(cat._id)) || 0,
  }));
}

export async function getActiveCategoryBySlug(slug) {
  const category = await NewsCategory.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select("-__v")
    .lean();

  if (!category) {
    throw new ApiError(404, "News category not found");
  }

  const articleCount = await News.countDocuments({
    category: category._id,
    status: NEWS_STATUSES.PUBLISHED,
  });

  return { ...category, articleCount };
}

export async function createCategory(payload) {
  const resolvedSlug = (payload.slug ? payload.slug.trim() : slugify(payload.name)).toLowerCase();
  if (!resolvedSlug) {
    throw new ApiError(400, "Could not derive a valid slug from category name");
  }

  const existing = await NewsCategory.findOne({ slug: resolvedSlug }).lean();
  if (existing) {
    throw new ApiError(409, "Category slug already exists");
  }

  return NewsCategory.create({
    name: payload.name.trim(),
    slug: resolvedSlug,
    description: typeof payload.description === "string" ? payload.description.trim() : "",
    icon: typeof payload.icon === "string" && payload.icon.trim() ? payload.icon.trim() : "newspaper",
    isActive: typeof payload.isActive === "boolean" ? payload.isActive : true,
  });
}

export async function updateCategory(id, payload) {
  const category = await NewsCategory.findById(id);
  if (!category) {
    throw new ApiError(404, "News category not found");
  }

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    const conflict = await NewsCategory.findOne({ slug: nextSlug, _id: { $ne: id } }).lean();
    if (conflict) {
      throw new ApiError(409, "Category slug already exists");
    }
    category.slug = nextSlug;
  }

  if (payload.name !== undefined) category.name = payload.name.trim();
  if (payload.description !== undefined) category.description = String(payload.description).trim();
  if (payload.icon !== undefined) category.icon = String(payload.icon).trim();
  if (payload.isActive !== undefined) category.isActive = payload.isActive;

  await category.save();
  return category.toObject();
}

export async function deleteCategory(id) {
  const category = await NewsCategory.findById(id).lean();
  if (!category) {
    throw new ApiError(404, "News category not found");
  }

  const inUse = await News.exists({ category: id });
  if (inUse) {
    throw new ApiError(409, "Cannot delete category referenced by existing articles");
  }

  await NewsCategory.findByIdAndDelete(id);
  return { deleted: true };
}

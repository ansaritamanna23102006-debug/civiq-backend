import mongoose from "mongoose";
import News, { NEWS_STATUSES } from "../models/News.js";
import NewsCategory from "../models/NewsCategory.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPagination(query = {}, defaultLimit = 10) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

async function getActiveCategoryIds() {
  const active = await NewsCategory.find({ isActive: true }).select("_id").lean();
  return active.map((c) => c._id);
}

export async function listPublishedNews(query = {}) {
  const { page, limit, skip } = buildPagination(query, 10);

  const filter = {
    status: NEWS_STATUSES.PUBLISHED,
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const matchedCategory = mongoose.Types.ObjectId.isValid(rawCat)
      ? await NewsCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await NewsCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matchedCategory) {
      return {
        articles: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }
    filter.category = matchedCategory._id;
  } else {
    filter.category = { $in: await getActiveCategoryIds() };
  }

  if (query.tag) {
    filter.tags = String(query.tag).trim().toLowerCase();
  }
  if (query.region) {
    filter.region = query.region;
  }
  if (query.state) {
    filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
  }
  if (query.featured === "true") {
    filter.isFeatured = true;
  } else if (query.featured === "false") {
    filter.isFeatured = false;
  }

  if (query.fromDate || query.toDate) {
    filter.publishedAt = {};
    if (query.fromDate) filter.publishedAt.$gte = new Date(query.fromDate);
    if (query.toDate) filter.publishedAt.$lte = new Date(query.toDate);
  }

  if (query.search) {
    filter.$text = { $search: query.search.trim() };
  }

  const sortField = ["publishedAt", "createdAt", "title"].includes(query.sortBy)
    ? query.sortBy
    : "publishedAt";
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = query.search && !query.sortBy
    ? { score: { $meta: "textScore" }, publishedAt: -1 }
    : { [sortField]: sortDirection };

  const queryBuilder = News.find(filter)
    .select(query.search ? `${PUBLIC_PROJECTION}` : PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .lean();

  const articles = await queryBuilder;
  const total =
    skip === 0 && articles.length < limit ? articles.length : await News.countDocuments(filter);

  return {
    articles,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getFeaturedPublishedNews(query = {}) {
  return listPublishedNews({ ...query, featured: "true" });
}

export async function getLatestPublishedNews(query = {}) {
  return listPublishedNews({ ...query, sortBy: "publishedAt", sortOrder: "desc" });
}

export async function getPublishedNewsByCategorySlug(slug, query = {}) {
  const category = await NewsCategory.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
  })
    .select("name slug description icon")
    .lean();

  if (!category) {
    throw new ApiError(404, "News category not found");
  }

  const result = await listPublishedNews({ ...query, category: category.slug });
  return { category, ...result };
}

export async function getPublishedArticleBySlug(slug) {
  const article = await News.findOne({
    slug: slug.toLowerCase(),
    status: NEWS_STATUSES.PUBLISHED,
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug description icon isActive" })
    .lean();

  if (!article || !article.category || article.category.isActive === false) {
    throw new ApiError(404, "News article not found");
  }

  return article;
}

export async function getRelatedPublishedArticles(slug, limit = 4) {
  const current = await getPublishedArticleBySlug(slug);
  const activeCategoryIds = await getActiveCategoryIds();

  const orClauses = [{ category: current.category._id }];
  if (Array.isArray(current.tags) && current.tags.length > 0) {
    orClauses.push({ tags: { $in: current.tags } });
  }
  if (Array.isArray(current.relatedTopics) && current.relatedTopics.length > 0) {
    orClauses.push({ relatedTopics: { $in: current.relatedTopics } });
  }

  const related = await News.find({
    _id: { $ne: current._id },
    status: NEWS_STATUSES.PUBLISHED,
    category: { $in: activeCategoryIds },
    $or: orClauses,
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "category", select: "name slug icon" })
    .sort({ publishedAt: -1 })
    .limit(limit)
    .lean();

  return related;
}

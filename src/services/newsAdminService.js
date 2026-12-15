import mongoose from "mongoose";
import News, { NEWS_STATUSES, VERIFICATION_STATUSES } from "../models/News.js";
import NewsCategory from "../models/NewsCategory.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/newsValidator.js";

const ALLOWED_MUTABLE_FIELDS = [
  "title",
  "summary",
  "content",
  "featuredImage",
  "imageAltText",
  "category",
  "tags",
  "region",
  "state",
  "isFeatured",
  "sourceName",
  "sourceUrl",
  "originalPublishedAt",
  "additionalSources",
  "background",
  "whyItMatters",
  "whoIsAffected",
  "keyTakeaways",
  "importantFacts",
  "relatedTopics",
  "metaTitle",
  "metaDescription",
];

const VERIFICATION_SENSITIVE_FIELDS = [
  "title",
  "summary",
  "content",
  "sourceName",
  "sourceUrl",
  "originalPublishedAt",
  "additionalSources",
  "background",
  "whyItMatters",
  "whoIsAffected",
  "keyTakeaways",
  "importantFacts",
];

function populateAdminNews(query) {
  return query
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" });
}

function pickAllowedNewsFields(payload) {
  const picked = {};
  for (const key of ALLOWED_MUTABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, key) && payload[key] !== undefined) {
      picked[key] = payload[key];
    }
  }
  return picked;
}

export async function createDraftArticle(payload, adminUserId) {
  const category = await NewsCategory.findById(payload.category).lean();
  if (!category) {
    throw new ApiError(404, "Referenced news category not found");
  }

  let slug;
  if (payload.slug) {
    slug = payload.slug.trim().toLowerCase();
    const duplicate = await News.exists({ slug });
    if (duplicate) {
      throw new ApiError(409, "Article slug already exists");
    }
  } else {
    slug = await generateUniqueSlug(payload.title, (candidate) => News.exists({ slug: candidate }));
  }

  const safeData = pickAllowedNewsFields(payload);
  const article = await News.create({
    ...safeData,
    slug,
    status: NEWS_STATUSES.DRAFT,
    verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
    publishedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return populateAdminNews(News.findById(article._id)).lean();
}

export async function updateArticle(id, payload, adminUserId) {
  const article = await News.findById(id);
  if (!article) {
    throw new ApiError(404, "News article not found");
  }

  if (payload.category !== undefined) {
    const category = await NewsCategory.findById(payload.category).lean();
    if (!category) {
      throw new ApiError(404, "Referenced news category not found");
    }
    if (article.status === NEWS_STATUSES.PUBLISHED && !category.isActive) {
      throw new ApiError(400, "Published articles cannot use an inactive category");
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    const conflict = await News.exists({ slug: nextSlug, _id: { $ne: id } });
    if (conflict) {
      throw new ApiError(409, "Article slug already exists");
    }
    article.slug = nextSlug;
  }

  const safeUpdates = pickAllowedNewsFields(payload);

  if (article.status === NEWS_STATUSES.PUBLISHED) {
    const nextSourceName =
      safeUpdates.sourceName !== undefined ? String(safeUpdates.sourceName).trim() : article.sourceName;
    const nextSourceUrl =
      safeUpdates.sourceUrl !== undefined ? String(safeUpdates.sourceUrl).trim() : article.sourceUrl;

    if (!nextSourceName || !isSafeHttpUrl(nextSourceUrl)) {
      throw new ApiError(400, "Published articles must retain valid sourceName and sourceUrl");
    }
  }

  const hasSubstantiveChange =
    article.status === NEWS_STATUSES.PUBLISHED &&
    VERIFICATION_SENSITIVE_FIELDS.some(
      (field) =>
        Object.prototype.hasOwnProperty.call(safeUpdates, field) &&
        JSON.stringify(safeUpdates[field]) !== JSON.stringify(article[field])
    );

  Object.assign(article, safeUpdates);

  if (
    hasSubstantiveChange &&
    (article.verificationStatus === VERIFICATION_STATUSES.VERIFIED ||
      article.verificationStatus === VERIFICATION_STATUSES.DISPUTED)
  ) {
    article.verificationStatus = VERIFICATION_STATUSES.PENDING;
    article.verifiedAt = null;
    article.verifiedBy = null;
  }

  article.updatedBy = adminUserId;
  await article.save();

  return populateAdminNews(News.findById(article._id)).lean();
}

export async function publishArticle(id, adminUserId) {
  const article = await News.findById(id);
  if (!article) {
    throw new ApiError(404, "News article not found");
  }

  const missingFields = [];
  if (!article.title || article.title.trim().length < 5) missingFields.push("title");
  if (!article.summary || article.summary.trim().length === 0) missingFields.push("summary");
  if (!article.content || article.content.trim().length === 0) missingFields.push("content");
  if (!article.category) missingFields.push("category");
  if (!article.sourceName || article.sourceName.trim().length === 0) missingFields.push("sourceName");
  if (!isSafeHttpUrl(article.sourceUrl)) missingFields.push("valid sourceUrl");

  if (missingFields.length > 0) {
    throw new ApiError(400, `Cannot publish incomplete article; missing: ${missingFields.join(", ")}`);
  }

  const category = await NewsCategory.findById(article.category).lean();
  if (!category || !category.isActive) {
    throw new ApiError(400, "Article cannot be published under a missing or inactive category");
  }

  article.status = NEWS_STATUSES.PUBLISHED;
  if (!article.publishedAt) {
    article.publishedAt = new Date();
  }
  if (article.verificationStatus === VERIFICATION_STATUSES.UNVERIFIED) {
    article.verificationStatus = VERIFICATION_STATUSES.PENDING;
  }
  article.updatedBy = adminUserId;
  await article.save();

  return populateAdminNews(News.findById(article._id)).lean();
}

export async function verifyArticle(id, verificationStatus, adminUserId) {
  const article = await News.findById(id);
  if (!article) {
    throw new ApiError(404, "News article not found");
  }

  const isReviewed =
    verificationStatus === VERIFICATION_STATUSES.VERIFIED ||
    verificationStatus === VERIFICATION_STATUSES.DISPUTED;

  article.verificationStatus = verificationStatus;
  article.verifiedAt = isReviewed ? new Date() : null;
  article.verifiedBy = isReviewed ? adminUserId : null;
  article.updatedBy = adminUserId;
  await article.save();

  return populateAdminNews(News.findById(article._id)).lean();
}

export async function archiveArticle(id, adminUserId) {
  const article = await News.findById(id);
  if (!article) {
    throw new ApiError(404, "News article not found");
  }

  article.status = NEWS_STATUSES.ARCHIVED;
  article.updatedBy = adminUserId;
  await article.save();

  return populateAdminNews(News.findById(article._id)).lean();
}

export async function deleteArticle(id, adminUserId) {
  const article = await News.findById(id);
  if (!article) {
    throw new ApiError(404, "News article not found");
  }

  if (article.status === NEWS_STATUSES.PUBLISHED) {
    article.status = NEWS_STATUSES.ARCHIVED;
    article.updatedBy = adminUserId;
    await article.save();
    return {
      archived: true,
      deleted: false,
      article: article.toObject(),
    };
  }

  await News.findByIdAndDelete(id);
  return {
    archived: false,
    deleted: true,
  };
}

export async function listAdminArticles(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.status && Object.values(NEWS_STATUSES).includes(query.status)) {
    filter.status = query.status;
  }
  if (query.category) {
    const rawCat = String(query.category).trim();
    if (mongoose.Types.ObjectId.isValid(rawCat)) {
      filter.category = rawCat;
    } else {
      const cat = await NewsCategory.findOne({ slug: rawCat.toLowerCase() }).select("_id").lean();
      if (!cat) {
        return { articles: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      filter.category = cat._id;
    }
  }
  if (query.search && typeof query.search === "string" && query.search.trim()) {
    filter.$text = { $search: query.search.trim() };
  }

  const [articles, total] = await Promise.all([
    populateAdminNews(News.find(filter))
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    News.countDocuments(filter),
  ]);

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

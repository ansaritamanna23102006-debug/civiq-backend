import mongoose from "mongoose";

export const NEWS_STATUSES = Object.freeze({
  DRAFT: "DRAFT",
  PUBLISHED: "PUBLISHED",
  ARCHIVED: "ARCHIVED",
});

export const NEWS_REGIONS = Object.freeze(["India", "International", "State", "Local"]);

export const VERIFICATION_STATUSES = Object.freeze({
  UNVERIFIED: "UNVERIFIED",
  PENDING: "PENDING",
  VERIFIED: "VERIFIED",
  DISPUTED: "DISPUTED",
});

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: {
      type: String,
      required: [true, "Additional source name is required"],
      trim: true,
      maxlength: [120, "Source name must not exceed 120 characters"],
    },
    sourceUrl: {
      type: String,
      required: [true, "Additional source URL is required"],
      trim: true,
    },
  },
  { _id: false }
);

const newsSchema = new mongoose.Schema(
  {
    // Basic information
    title: {
      type: String,
      required: [true, "Article title is required"],
      trim: true,
      minlength: [5, "Title must be at least 5 characters"],
      maxlength: [200, "Title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Article slug is required"],
      lowercase: true,
      trim: true,
    },
    summary: {
      type: String,
      required: [true, "Article summary is required"],
      trim: true,
      maxlength: [600, "Summary must not exceed 600 characters"],
    },
    content: {
      type: String,
      required: [true, "Article content is required"],
      trim: true,
    },
    featuredImage: {
      type: String,
      trim: true,
      default: "",
    },
    imageAltText: {
      type: String,
      trim: true,
      maxlength: [200, "Image alt text must not exceed 200 characters"],
      default: "",
    },

    // Classification
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewsCategory",
      required: [true, "News category is required"],
    },
    tags: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
    region: {
      type: String,
      enum: NEWS_REGIONS,
      default: "India",
    },
    state: {
      type: String,
      trim: true,
      maxlength: [80, "State must not exceed 80 characters"],
      default: "",
    },

    // Publishing information
    status: {
      type: String,
      enum: Object.values(NEWS_STATUSES),
      default: NEWS_STATUSES.DRAFT,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Author reference is required"],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Editor reference is required"],
    },

    // Source information
    sourceName: {
      type: String,
      trim: true,
      maxlength: [120, "Source name must not exceed 120 characters"],
      default: "",
    },
    sourceUrl: {
      type: String,
      trim: true,
      default: "",
    },
    originalPublishedAt: {
      type: Date,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUSES),
      default: VERIFICATION_STATUSES.UNVERIFIED,
    },
    additionalSources: {
      type: [additionalSourceSchema],
      default: [],
    },

    // Context and explanation
    background: {
      type: String,
      trim: true,
      default: "",
    },
    whyItMatters: {
      type: String,
      trim: true,
      default: "",
    },
    whoIsAffected: {
      type: String,
      trim: true,
      default: "",
    },
    keyTakeaways: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    importantFacts: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    relatedTopics: {
      type: [{ type: String, trim: true }],
      default: [],
    },

    // SEO
    metaTitle: {
      type: String,
      trim: true,
      maxlength: [160, "Meta title must not exceed 160 characters"],
      default: "",
    },
    metaDescription: {
      type: String,
      trim: true,
      maxlength: [320, "Meta description must not exceed 320 characters"],
      default: "",
    },
  },
  { timestamps: true }
);

newsSchema.index({ slug: 1 }, { unique: true });
newsSchema.index({ status: 1, publishedAt: -1 });
newsSchema.index({ category: 1, status: 1, publishedAt: -1 });
newsSchema.index({ tags: 1 });
newsSchema.index({ region: 1, state: 1, status: 1 });
newsSchema.index(
  { title: "text", summary: "text", content: "text", tags: "text" },
  { name: "news_search_text_idx" }
);

const News = mongoose.models.News || mongoose.model("News", newsSchema);

export default News;

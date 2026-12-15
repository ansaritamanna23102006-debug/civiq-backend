import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "./News.js";

export const KNOWLEDGE_CONTENT_TYPES = Object.freeze([
  "EXPLAINER",
  "EDUCATIONAL_ARTICLE",
  "FACT_SHEET",
  "TIMELINE",
  "FAQ",
  "GLOSSARY",
  "INSTITUTION_PROFILE",
  "CONSTITUTIONAL_GUIDE",
]);

export const DIFFICULTY_LEVELS = Object.freeze(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);

export const sourceRefSchema = new mongoose.Schema(
  {
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [160, "sourceName must not exceed 160 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    publishedAt: { type: Date, default: null },
  },
  { _id: false }
);

const articleVersionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    title: { type: String, trim: true, default: "" },
    subtitle: { type: String, trim: true, default: "" },
    summary: { type: String, trim: true, default: "" },
    content: { type: String, trim: true, default: "" },
    contentType: { type: String, enum: KNOWLEDGE_CONTENT_TYPES },
    difficultyLevel: { type: String, enum: DIFFICULTY_LEVELS },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeCategory", default: null },
    tags: { type: [{ type: String }], default: [] },
    relatedStates: { type: [{ type: String }], default: [] },
    publicationStatus: {
      type: String,
      enum: [NEWS_STATUSES.DRAFT, NEWS_STATUSES.PUBLISHED, NEWS_STATUSES.ARCHIVED],
    },
    verificationStatus: { type: String, enum: OBSERVATION_VERIFICATION_STATUSES },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    recordedAt: { type: Date, default: Date.now },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const knowledgeArticleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Article title is required"],
      trim: true,
      minlength: [5, "Title must be at least 5 characters"],
      maxlength: [200, "Title must not exceed 200 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    subtitle: { type: String, trim: true, maxlength: 260, default: "" },
    summary: {
      type: String,
      required: [true, "Summary is required"],
      trim: true,
      maxlength: [800, "Summary must not exceed 800 characters"],
    },
    content: { type: String, required: [true, "Content is required"], trim: true },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeCategory",
      required: [true, "Knowledge category is required"],
    },
    subCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeCategory",
      default: null,
    },
    contentType: {
      type: String,
      enum: KNOWLEDGE_CONTENT_TYPES,
      default: "EDUCATIONAL_ARTICLE",
    },
    glossaryTerm: { type: String, trim: true, maxlength: 140, default: "" },
    glossaryDefinition: { type: String, trim: true, maxlength: 1000, default: "" },
    featuredImage: { type: String, trim: true, default: "" },
    tags: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
    readingTime: { type: Number, min: 1, max: 240, default: null },
    difficultyLevel: {
      type: String,
      enum: DIFFICULTY_LEVELS,
      default: "BEGINNER",
    },
    language: { type: String, trim: true, lowercase: true, maxlength: 16, default: "en" },
    isFeatured: { type: Boolean, default: false },
    publicationStatus: {
      type: String,
      enum: [NEWS_STATUSES.DRAFT, NEWS_STATUSES.PUBLISHED, NEWS_STATUSES.ARCHIVED],
      default: NEWS_STATUSES.DRAFT,
    },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    dataSources: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DataSource" }],
      default: [],
    },
    relatedArticles: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeArticle" }],
      default: [],
    },
    relatedIndicators: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Indicator" }],
      default: [],
    },
    relatedNews: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "News" }],
      default: [],
    },
    relatedPolicies: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "GovernmentPolicy" }],
      default: [],
    },
    relatedRankings: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "RankingIndex" }],
      default: [],
    },
    relatedPromises: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "ManifestoPromise" }],
      default: [],
    },
    relatedStates: {
      type: [{ type: String, trim: true, uppercase: true }],
      default: [],
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    versionNumber: { type: Number, default: 1, min: 1 },
    versionHistory: { type: [articleVersionSchema], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

knowledgeArticleSchema.index({ slug: 1 }, { unique: true });
knowledgeArticleSchema.index({
  isActive: 1,
  publicationStatus: 1,
  verificationStatus: 1,
  category: 1,
  contentType: 1,
});
knowledgeArticleSchema.index({ tags: 1, difficultyLevel: 1, language: 1 });
knowledgeArticleSchema.index({ relatedStates: 1, publicationStatus: 1, verificationStatus: 1 });
knowledgeArticleSchema.index(
  { title: "text", subtitle: "text", summary: "text", content: "text", glossaryTerm: "text" },
  { name: "knowledge_article_search_idx" }
);

const KnowledgeArticle =
  mongoose.models.KnowledgeArticle || mongoose.model("KnowledgeArticle", knowledgeArticleSchema);

export default KnowledgeArticle;

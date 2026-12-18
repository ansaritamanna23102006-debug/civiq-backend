import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";

export const RANKING_GEO_SCOPES = Object.freeze(["GLOBAL", "NATIONAL", "STATE", "REGIONAL"]);
export const RANKING_TYPES = Object.freeze(["OFFICIAL_PUBLISHED", "INDICATOR_DERIVED"]);
export const RANKING_DIRECTIONS = Object.freeze([
  "HIGHER_IS_BETTER",
  "LOWER_IS_BETTER",
  "SOURCE_DEFINED",
]);
export const VALUATION_BASES = Object.freeze([
  "NONE",
  "NOMINAL",
  "PPP",
  "CONSTANT_PRICES",
  "OTHER",
]);
export const SCALE_BASES = Object.freeze([
  "NONE",
  "PER_CAPITA",
  "TOTAL",
  "RATE_OR_INDEX",
  "OTHER",
]);

const calculationProvenanceSchema = new mongoose.Schema(
  {
    calculatedAt: { type: Date, default: null },
    methodologyVersion: { type: String, default: "" },
    periodType: { type: String, default: "" },
    periodLabel: { type: String, default: "" },
    indicatorSlugs: { type: [{ type: String }], default: [] },
    observationCount: { type: Number, default: 0 },
    excludedEntitiesCount: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const rankingIndexSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Ranking name is required"],
      trim: true,
      minlength: [3, "Ranking name must be at least 3 characters"],
      maxlength: [180, "Ranking name must not exceed 180 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    seriesKey: { type: String, required: true, lowercase: true, trim: true },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      maxlength: [2000, "Description must not exceed 2000 characters"],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RankingCategory",
      required: [true, "Ranking category is required"],
    },
    publisher: {
      type: String,
      required: [true, "Publisher is required"],
      trim: true,
      maxlength: [160, "Publisher must not exceed 160 characters"],
    },
    methodology: { type: String, trim: true, maxlength: 2000, default: "" },
    methodologyUrl: { type: String, trim: true, default: "" },
    methodologyRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RankingMethodology",
      default: null,
    },
    methodologyVersion: { type: String, trim: true, maxlength: 40, default: "1.0" },
    methodologyComparable: { type: Boolean, default: true },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    geographicScope: { type: String, enum: RANKING_GEO_SCOPES, required: true },
    rankingType: { type: String, enum: RANKING_TYPES, required: true },
    rankingDirection: {
      type: String,
      enum: RANKING_DIRECTIONS,
      default: "HIGHER_IS_BETTER",
    },
    unit: { type: String, trim: true, maxlength: 60, default: "" },
    valuationBasis: { type: String, enum: VALUATION_BASES, default: "NONE" },
    scaleBasis: { type: String, enum: SCALE_BASES, default: "NONE" },
    edition: {
      type: String,
      required: [true, "Edition is required"],
      trim: true,
      maxlength: [60, "Edition must not exceed 60 characters"],
    },
    reportingYear: { type: Number, required: [true, "reportingYear is required"] },
    publicationDate: { type: Date, default: null },
    coverage: { type: Number, min: 1, default: null },
    allowTies: { type: Boolean, default: false },
    calculationProvenance: { type: calculationProvenanceSchema, default: null },
    status: {
      type: String,
      enum: [NEWS_STATUSES.DRAFT, NEWS_STATUSES.PUBLISHED, NEWS_STATUSES.ARCHIVED],
      default: NEWS_STATUSES.DRAFT,
    },
    publishedAt: { type: Date, default: null },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

rankingIndexSchema.index({ slug: 1 }, { unique: true });
rankingIndexSchema.index(
  { seriesKey: 1, edition: 1, reportingYear: 1 },
  {
    unique: true,
    name: "unique_ranking_series_edition_year",
    collation: { locale: "en", strength: 2 },
  }
);
rankingIndexSchema.index({
  isActive: 1,
  status: 1,
  verificationStatus: 1,
  category: 1,
  geographicScope: 1,
  reportingYear: -1,
});
rankingIndexSchema.index(
  { name: "text", publisher: "text", description: "text", edition: "text" },
  { name: "ranking_index_search_idx" }
);

const RankingIndex =
  mongoose.models.RankingIndex || mongoose.model("RankingIndex", rankingIndexSchema);

export default RankingIndex;

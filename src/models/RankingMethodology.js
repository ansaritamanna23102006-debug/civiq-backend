import mongoose from "mongoose";

export const NORMALIZATION_METHODS = Object.freeze(["MIN_MAX", "Z_SCORE"]);
export const MISSING_DATA_POLICIES = Object.freeze([
  "EXCLUDE_ENTITY",
  "REQUIRE_ALL_INDICATORS",
  "EXPLICIT_ZERO_JUSTIFIED",
]);
export const TIE_POLICIES = Object.freeze([
  "COMPETITION_1224",
  "DENSE_1223",
  "FRACTIONAL",
]);
export const METHODOLOGY_APPROVAL_STATUSES = Object.freeze([
  "DRAFT",
  "APPROVED",
  "ARCHIVED",
]);
export const METHODOLOGY_SCOPES = Object.freeze(["GLOBAL", "NATIONAL", "STATE", "REGIONAL"]);

const methodologyIndicatorSchema = new mongoose.Schema(
  {
    indicatorSlug: { type: String, required: true, lowercase: true, trim: true },
    weight: { type: Number, required: true, min: 0.0001, max: 1 },
    direction: {
      type: String,
      enum: ["HIGHER_IS_BETTER", "LOWER_IS_BETTER"],
      default: "HIGHER_IS_BETTER",
    },
  },
  { _id: false }
);

const sourceRefSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const rankingMethodologySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Methodology name is required"],
      trim: true,
      minlength: [5, "Methodology name must be at least 5 characters"],
      maxlength: [180, "Methodology name must not exceed 180 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: {
      type: String,
      required: [true, "Methodology description is required"],
      trim: true,
      maxlength: [2000, "Description must not exceed 2000 characters"],
    },
    formulaDescription: {
      type: String,
      required: [true, "formulaDescription is required"],
      trim: true,
      maxlength: [1500, "formulaDescription must not exceed 1500 characters"],
    },
    indicators: {
      type: [methodologyIndicatorSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: "At least one indicator must be defined in methodology",
      },
      required: true,
    },
    normalizationMethod: { type: String, enum: NORMALIZATION_METHODS, required: true },
    missingDataPolicy: { type: String, enum: MISSING_DATA_POLICIES, required: true },
    tiePolicy: { type: String, enum: TIE_POLICIES, default: "COMPETITION_1224" },
    geographicScope: { type: String, enum: METHODOLOGY_SCOPES, required: true },
    methodologyVersion: { type: String, trim: true, maxlength: 40, default: "1.0" },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    effectiveFrom: { type: Date, default: null },
    effectiveTo: { type: Date, default: null },
    approvalStatus: {
      type: String,
      enum: METHODOLOGY_APPROVAL_STATUSES,
      default: "DRAFT",
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

rankingMethodologySchema.index({ slug: 1 }, { unique: true });
rankingMethodologySchema.index({ approvalStatus: 1, isActive: 1, geographicScope: 1 });

const RankingMethodology =
  mongoose.models.RankingMethodology ||
  mongoose.model("RankingMethodology", rankingMethodologySchema);

export default RankingMethodology;

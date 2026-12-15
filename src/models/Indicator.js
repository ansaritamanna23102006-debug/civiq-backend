import mongoose from "mongoose";

export const INDICATOR_DATA_TYPES = Object.freeze([
  "NUMBER",
  "PERCENTAGE",
  "CURRENCY",
  "RATIO",
  "INDEX",
  "COUNT",
]);

export const GEOGRAPHY_LEVELS = Object.freeze(["NATIONAL", "STATE", "UNION_TERRITORY"]);
export const PERIOD_TYPES = Object.freeze(["ANNUAL", "QUARTERLY", "MONTHLY", "OTHER"]);
export const INDICATOR_TRENDS = Object.freeze(["INCREASING", "DECREASING", "STABLE", "UNKNOWN"]);
export const OBSERVATION_VERIFICATION_STATUSES = Object.freeze([
  "UNVERIFIED",
  "PENDING",
  "VERIFIED",
  "DISPUTED",
]);

const indicatorSchema = new mongoose.Schema(
  {
    // Basic information
    name: {
      type: String,
      required: [true, "Indicator name is required"],
      trim: true,
      minlength: [3, "Indicator name must be at least 3 characters"],
      maxlength: [160, "Indicator name must not exceed 160 characters"],
    },
    slug: {
      type: String,
      required: [true, "Indicator slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Indicator description is required"],
      trim: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: [300, "Short description must not exceed 300 characters"],
      default: "",
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "IndicatorCategory",
      required: [true, "Indicator category is required"],
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      trim: true,
      maxlength: [60, "Unit must not exceed 60 characters"],
    },
    dataType: {
      type: String,
      enum: INDICATOR_DATA_TYPES,
      required: [true, "dataType is required"],
    },

    // Geographic information
    geographyLevel: {
      type: String,
      enum: GEOGRAPHY_LEVELS,
      default: "NATIONAL",
    },
    country: {
      type: String,
      trim: true,
      default: "India",
    },
    state: {
      type: String,
      trim: true,
      default: "",
    },
    stateCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    // Latest verified national snapshot (derived strictly from verified observations)
    value: { type: Number, default: null },
    previousValue: { type: Number, default: null },
    changeValue: { type: Number, default: null },
    changePercentage: { type: Number, default: null },
    trend: {
      type: String,
      enum: INDICATOR_TRENDS,
      default: "UNKNOWN",
    },

    // Latest verified reporting period
    reportingYear: { type: Number, default: null },
    periodType: {
      type: String,
      enum: [...PERIOD_TYPES, null],
      default: null,
    },
    periodLabel: { type: String, trim: true, default: "" },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    publishedAt: { type: Date, default: null },

    // Latest verified source & verification metadata
    sourceName: { type: String, trim: true, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    sourceOrganization: { type: String, trim: true, default: "" },
    sourcePublishedAt: { type: Date, default: null },
    dataCollectedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Additional information
    methodology: { type: String, trim: true, default: "" },
    limitations: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

indicatorSchema.index({ slug: 1 }, { unique: true });
indicatorSchema.index({ category: 1, isActive: 1, verificationStatus: 1 });
indicatorSchema.index({ isFeatured: 1, isActive: 1, verificationStatus: 1 });
indicatorSchema.index({ geographyLevel: 1, dataType: 1, isActive: 1 });
indicatorSchema.index(
  { name: "text", shortDescription: "text", description: "text", methodology: "text" },
  { name: "indicator_search_text_idx" }
);

const Indicator = mongoose.models.Indicator || mongoose.model("Indicator", indicatorSchema);

export default Indicator;

import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { SCALE_BASES, VALUATION_BASES } from "./RankingIndex.js";

export const RANKING_ENTITY_TYPES = Object.freeze(["COUNTRY", "STATE", "REGION"]);

const rankingEntrySchema = new mongoose.Schema(
  {
    rankingIndex: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RankingIndex",
      required: [true, "rankingIndex reference is required"],
    },
    entityType: { type: String, enum: RANKING_ENTITY_TYPES, required: true },
    countryCode: { type: String, uppercase: true, trim: true, default: "" },
    countryName: { type: String, trim: true, maxlength: 120, default: "" },
    stateCode: { type: String, uppercase: true, trim: true, default: "" },
    stateName: { type: String, trim: true, maxlength: 120, default: "" },
    regionName: { type: String, trim: true, maxlength: 120, default: "" },
    indicator: { type: mongoose.Schema.Types.ObjectId, ref: "Indicator", default: null },
    indicatorSlug: { type: String, lowercase: true, trim: true, default: "" },
    rank: { type: Number, min: [1, "rank must be a positive integer"], default: null },
    score: { type: Number, default: null },
    value: { type: Number, default: null },
    unit: { type: String, trim: true, maxlength: 60, default: "" },
    valuationBasis: { type: String, enum: VALUATION_BASES, default: "NONE" },
    scaleBasis: { type: String, enum: SCALE_BASES, default: "NONE" },
    previousRank: { type: Number, min: [1, "previousRank must be a positive integer"], default: null },
    rankChange: { type: Number, default: null },
    reportingPeriod: { type: String, trim: true, maxlength: 80, default: "" },
    reportingYear: { type: Number, default: null },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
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

rankingEntrySchema.index(
  { rankingIndex: 1, countryCode: 1 },
  {
    unique: true,
    name: "unique_ranking_country_entry",
    partialFilterExpression: { entityType: "COUNTRY" },
  }
);
rankingEntrySchema.index(
  { rankingIndex: 1, stateCode: 1 },
  {
    unique: true,
    name: "unique_ranking_state_entry",
    partialFilterExpression: { entityType: "STATE" },
  }
);
rankingEntrySchema.index(
  { rankingIndex: 1, regionName: 1 },
  {
    unique: true,
    name: "unique_ranking_region_entry",
    partialFilterExpression: { entityType: "REGION" },
  }
);
rankingEntrySchema.index({ rankingIndex: 1, isActive: 1, verificationStatus: 1, rank: 1 });
rankingEntrySchema.index({ entityType: 1, countryCode: 1, verificationStatus: 1 });
rankingEntrySchema.index({ entityType: 1, stateCode: 1, verificationStatus: 1 });
rankingEntrySchema.index({ indicatorSlug: 1, entityType: 1, verificationStatus: 1 });

const RankingEntry =
  mongoose.models.RankingEntry || mongoose.model("RankingEntry", rankingEntrySchema);

export default RankingEntry;

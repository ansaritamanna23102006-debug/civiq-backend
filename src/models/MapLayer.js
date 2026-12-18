import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { sourceRefSchema } from "./KnowledgeArticle.js";

export const MAP_LAYER_TYPES = Object.freeze([
  "POLITICAL_BOUNDARIES",
  "STATES",
  "UNION_TERRITORIES",
  "DISTRICTS",
  "POPULATION",
  "ECONOMY",
  "EDUCATION",
  "HEALTHCARE",
  "AGRICULTURE",
  "ENVIRONMENT",
  "INFRASTRUCTURE",
  "RANKINGS",
]);

export const MAP_LAYER_SCOPES = Object.freeze([
  "NATIONAL",
  "STATE",
  "UNION_TERRITORY",
  "DISTRICT",
]);

export const LAYER_AVAILABILITY_STATUSES = Object.freeze([
  "AVAILABLE",
  "PARTIAL",
  "UNAVAILABLE",
]);

const mapLayerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Map layer name is required"],
      trim: true,
      minlength: [3, "Layer name must be at least 3 characters"],
      maxlength: [160, "Layer name must not exceed 160 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: {
      type: String,
      required: [true, "Layer description is required"],
      trim: true,
      maxlength: [1500, "Description must not exceed 1500 characters"],
    },
    layerType: { type: String, enum: MAP_LAYER_TYPES, required: true },
    geographicScope: { type: String, enum: MAP_LAYER_SCOPES, required: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    indicator: { type: mongoose.Schema.Types.ObjectId, ref: "Indicator", default: null },
    rankingIndex: { type: mongoose.Schema.Types.ObjectId, ref: "RankingIndex", default: null },
    styleMetadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    availabilityStatus: {
      type: String,
      enum: LAYER_AVAILABILITY_STATUSES,
      default: "UNAVAILABLE",
    },
    unavailableReason: { type: String, trim: true, maxlength: 400, default: "" },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    reportingPeriod: { type: String, trim: true, maxlength: 80, default: "" },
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
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

mapLayerSchema.index({ slug: 1 }, { unique: true });
mapLayerSchema.index({
  isActive: 1,
  publicationStatus: 1,
  verificationStatus: 1,
  layerType: 1,
  geographicScope: 1,
});

const MapLayer = mongoose.models.MapLayer || mongoose.model("MapLayer", mapLayerSchema);

export default MapLayer;

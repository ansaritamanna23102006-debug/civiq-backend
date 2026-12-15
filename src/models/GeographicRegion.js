import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { sourceRefSchema } from "./KnowledgeArticle.js";

export const REGION_TYPES = Object.freeze(["COUNTRY", "STATE", "UNION_TERRITORY", "DISTRICT"]);
export const GEOMETRY_STATUSES = Object.freeze([
  "VERIFIED_BOUNDARY",
  "CENTROID_ONLY",
  "UNAVAILABLE",
]);
export const REGION_LIFECYCLE_STATUSES = Object.freeze(["DRAFT", "ACTIVE", "ARCHIVED"]);

const geoJsonGeometrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["Point", "Polygon", "MultiPolygon"],
      required: true,
    },
    coordinates: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false }
);

const boundaryHistorySchema = new mongoose.Schema(
  {
    geometryStatus: { type: String, enum: GEOMETRY_STATUSES },
    geometrySource: { type: String, trim: true, default: "" },
    geometryVersion: { type: String, trim: true, default: "" },
    boundaryEffectiveDate: { type: Date, default: null },
    historicalBoundaryNote: { type: String, trim: true, default: "" },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const geographicRegionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Region name is required"],
      trim: true,
      minlength: [2, "Region name must be at least 2 characters"],
      maxlength: [160, "Region name must not exceed 160 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    // Unique stable identifier (e.g. IND, MH, DL, or LGD/Census district code)
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 40 },
    officialIdentifier: { type: String, trim: true, maxlength: 60, default: "" },
    regionType: { type: String, enum: REGION_TYPES, required: true },
    parentRegion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GeographicRegion",
      default: null,
    },
    countryCode: { type: String, uppercase: true, trim: true, default: "IND" },
    stateCode: { type: String, uppercase: true, trim: true, default: "" },
    capital: { type: String, trim: true, maxlength: 120, default: "" },
    areaSqKm: { type: Number, min: 0, default: null },
    population: { type: Number, min: 0, default: null },
    populationCensusYear: { type: Number, min: 1950, max: 2100, default: null },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    geometryStatus: {
      type: String,
      enum: GEOMETRY_STATUSES,
      default: "UNAVAILABLE",
    },
    geometry: { type: geoJsonGeometrySchema, default: null },
    geometrySource: { type: String, trim: true, maxlength: 200, default: "" },
    geometryVersion: { type: String, trim: true, maxlength: 60, default: "" },
    boundaryEffectiveDate: { type: Date, default: null },
    historicalBoundaryNote: { type: String, trim: true, maxlength: 500, default: "" },
    boundaryHistory: { type: [boundaryHistorySchema], default: [] },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    dataSources: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DataSource" }],
      default: [],
    },
    status: {
      type: String,
      enum: REGION_LIFECYCLE_STATUSES,
      default: "ACTIVE",
    },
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

geographicRegionSchema.index({ slug: 1 }, { unique: true });
geographicRegionSchema.index({ code: 1 }, { unique: true });
geographicRegionSchema.index(
  { regionType: 1, stateCode: 1 },
  {
    unique: true,
    name: "unique_active_state_ut_region",
    partialFilterExpression: { status: "ACTIVE", regionType: { $in: ["STATE", "UNION_TERRITORY"] } },
  }
);
geographicRegionSchema.index({ regionType: 1, parentRegion: 1, status: 1, verificationStatus: 1 });
geographicRegionSchema.index({ stateCode: 1, regionType: 1, isActive: 1 });
geographicRegionSchema.index(
  { name: "text", code: "text", stateCode: "text", capital: "text" },
  { name: "geographic_region_search_idx" }
);

const GeographicRegion =
  mongoose.models.GeographicRegion ||
  mongoose.model("GeographicRegion", geographicRegionSchema);

export default GeographicRegion;

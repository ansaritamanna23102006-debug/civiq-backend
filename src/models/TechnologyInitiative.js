import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const INITIATIVE_TYPES = Object.freeze([
  "SPACE_MISSION",
  "RESEARCH_PROJECT",
  "GOVERNMENT_PROGRAMME",
  "TECHNOLOGY_DEVELOPMENT",
  "INNOVATION_PROJECT",
  "STARTUP_INITIATIVE",
  "SCIENTIFIC_DISCOVERY",
  "OTHER",
]);

export const INITIATIVE_STATUSES = Object.freeze([
  "ANNOUNCED",
  "PLANNED",
  "IN_PROGRESS",
  "COMPLETED",
  "ON_HOLD",
  "CANCELLED",
]);

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: {
      type: String,
      required: [true, "Source name is required"],
      trim: true,
      maxlength: [120, "Source name must not exceed 120 characters"],
    },
    sourceUrl: {
      type: String,
      required: [true, "Source URL is required"],
      trim: true,
    },
  },
  { _id: false }
);

const technologyInitiativeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Initiative title is required"],
      trim: true,
      minlength: [3, "Initiative title must be at least 3 characters"],
      maxlength: [200, "Initiative title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Initiative slug is required"],
      lowercase: true,
      trim: true,
    },
    shortDescription: {
      type: String,
      required: [true, "shortDescription is required"],
      trim: true,
      maxlength: [500, "shortDescription must not exceed 500 characters"],
    },
    detailedDescription: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TechnologyCategory",
      required: [true, "Technology category reference is required"],
    },
    initiativeType: {
      type: String,
      enum: INITIATIVE_TYPES,
      default: "OTHER",
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TechnologyOrganization",
      required: [true, "Technology organization reference is required"],
    },
    status: {
      type: String,
      enum: INITIATIVE_STATUSES,
      default: "ANNOUNCED",
    },
    announcementDate: { type: Date, default: null },
    launchDate: { type: Date, default: null },
    completionDate: { type: Date, default: null },
    location: {
      type: String,
      trim: true,
      maxlength: [140, "Location must not exceed 140 characters"],
      default: "",
    },
    objectives: { type: [{ type: String, trim: true }], default: [] },
    outcomes: { type: [{ type: String, trim: true }], default: [] },
    technologiesUsed: { type: [{ type: String, trim: true }], default: [] },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: {
      type: String,
      required: [true, "sourceUrl is required"],
      trim: true,
    },
    additionalSources: { type: [additionalSourceSchema], default: [] },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

technologyInitiativeSchema.index({ slug: 1 }, { unique: true });
technologyInitiativeSchema.index({
  isActive: 1,
  verificationStatus: 1,
  isFeatured: 1,
  launchDate: -1,
});
technologyInitiativeSchema.index({
  category: 1,
  initiativeType: 1,
  status: 1,
  verificationStatus: 1,
});
technologyInitiativeSchema.index({ organization: 1, verificationStatus: 1 });
technologyInitiativeSchema.index(
  { title: "text", shortDescription: "text", detailedDescription: "text", technologiesUsed: "text" },
  { name: "technology_initiative_search_idx" }
);

const TechnologyInitiative =
  mongoose.models.TechnologyInitiative ||
  mongoose.model("TechnologyInitiative", technologyInitiativeSchema);

export default TechnologyInitiative;

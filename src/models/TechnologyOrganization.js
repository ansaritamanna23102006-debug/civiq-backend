import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const TECHNOLOGY_ORG_TYPES = Object.freeze([
  "GOVERNMENT",
  "RESEARCH_INSTITUTE",
  "SPACE_ORGANIZATION",
  "UNIVERSITY",
  "PRIVATE_COMPANY",
  "STARTUP",
  "AUTONOMOUS_INSTITUTION",
  "OTHER",
]);

const technologyOrganizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      minlength: [2, "Organization name must be at least 2 characters"],
      maxlength: [140, "Organization name must not exceed 140 characters"],
    },
    slug: {
      type: String,
      required: [true, "Organization slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Organization description is required"],
      trim: true,
      maxlength: [1200, "Description must not exceed 1200 characters"],
    },
    organizationType: {
      type: String,
      enum: TECHNOLOGY_ORG_TYPES,
      default: "OTHER",
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TechnologyCategory",
      required: [true, "Technology category reference is required"],
    },
    headquarters: {
      type: String,
      trim: true,
      maxlength: [120, "Headquarters must not exceed 120 characters"],
      default: "",
    },
    website: { type: String, trim: true, default: "" },
    officialSourceUrl: { type: String, trim: true, default: "" },
    establishedYear: { type: Number, default: null },
    logo: { type: String, trim: true, default: "" },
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

technologyOrganizationSchema.index({ slug: 1 }, { unique: true });
technologyOrganizationSchema.index(
  { name: 1 },
  { unique: true, name: "unique_tech_org_name", collation: { locale: "en", strength: 2 } }
);
technologyOrganizationSchema.index({ isActive: 1, verificationStatus: 1, isFeatured: 1 });
technologyOrganizationSchema.index({ category: 1, organizationType: 1, verificationStatus: 1 });
technologyOrganizationSchema.index(
  { name: "text", description: "text", headquarters: "text" },
  { name: "technology_org_search_idx" }
);

const TechnologyOrganization =
  mongoose.models.TechnologyOrganization ||
  mongoose.model("TechnologyOrganization", technologyOrganizationSchema);

export default TechnologyOrganization;

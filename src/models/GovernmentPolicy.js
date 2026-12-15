import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const POLICY_TYPES = Object.freeze([
  "NATIONAL_POLICY",
  "STATE_POLICY",
  "GOVERNMENT_SCHEME",
  "LEGISLATION",
  "ADMINISTRATIVE_REFORM",
  "PUBLIC_PROGRAMME",
  "OTHER",
]);

export const GOVERNMENT_LEVELS = Object.freeze(["CENTRAL", "STATE", "LOCAL", "OTHER"]);

export const POLICY_STATUSES = Object.freeze([
  "PROPOSED",
  "ANNOUNCED",
  "ENACTED",
  "IN_IMPLEMENTATION",
  "COMPLETED",
  "SUPERSEDED",
  "WITHDRAWN",
]);

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const policyVersionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    summary: { type: String, trim: true, default: "" },
    policyStatus: { type: String, enum: POLICY_STATUSES },
    effectiveDate: { type: Date, default: null },
    officialDocumentUrl: { type: String, trim: true, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const governmentPolicySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Policy title is required"],
      trim: true,
      minlength: [5, "Policy title must be at least 5 characters"],
      maxlength: [200, "Policy title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Policy slug is required"],
      lowercase: true,
      trim: true,
    },
    summary: {
      type: String,
      required: [true, "Policy summary is required"],
      trim: true,
      maxlength: [600, "Summary must not exceed 600 characters"],
    },
    detailedDescription: { type: String, trim: true, default: "" },
    policyType: { type: String, enum: POLICY_TYPES, default: "OTHER" },
    implementingMinistry: {
      type: String,
      required: [true, "implementingMinistry is required"],
      trim: true,
      maxlength: [160, "implementingMinistry too long"],
    },
    department: { type: String, trim: true, maxlength: 160, default: "" },
    governmentLevel: { type: String, enum: GOVERNMENT_LEVELS, default: "CENTRAL" },
    launchDate: { type: Date, default: null },
    effectiveDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    objectives: { type: [{ type: String, trim: true }], default: [] },
    targetBeneficiaries: { type: String, trim: true, maxlength: 400, default: "" },
    policyStatus: { type: String, enum: POLICY_STATUSES, default: "ANNOUNCED" },
    eligibilitySummary: { type: String, trim: true, maxlength: 600, default: "" },
    implementationDetails: { type: String, trim: true, default: "" },
    officialDocumentUrl: { type: String, trim: true, default: "" },
    versionNumber: { type: Number, default: 1, min: 1 },
    versionHistory: { type: [policyVersionSchema], default: [] },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    additionalSources: { type: [additionalSourceSchema], default: [] },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    relatedIndicators: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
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

governmentPolicySchema.index({ slug: 1 }, { unique: true });
governmentPolicySchema.index({
  isActive: 1,
  verificationStatus: 1,
  governmentLevel: 1,
  policyType: 1,
  policyStatus: 1,
});
governmentPolicySchema.index(
  { title: "text", summary: "text", implementingMinistry: "text", department: "text" },
  { name: "government_policy_search_idx" }
);

const GovernmentPolicy =
  mongoose.models.GovernmentPolicy || mongoose.model("GovernmentPolicy", governmentPolicySchema);

export default GovernmentPolicy;

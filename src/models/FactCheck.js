import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const FACT_CHECK_VERDICTS = Object.freeze([
  "TRUE",
  "MOSTLY_TRUE",
  "PARTLY_TRUE",
  "MISLEADING",
  "MOSTLY_FALSE",
  "FALSE",
  "UNVERIFIABLE",
  "OUT_OF_CONTEXT",
]);

export const FACT_CHECK_WORKFLOW_STATUSES = Object.freeze([
  "DRAFT",
  "UNDER_REVIEW",
  "VERIFIED",
  "PUBLISHED",
  "NEEDS_REVISION",
  "REJECTED",
  "ARCHIVED",
]);

export const CLAIM_CATEGORIES = Object.freeze([
  "ECONOMY",
  "EMPLOYMENT",
  "EDUCATION",
  "HEALTHCARE",
  "AGRICULTURE",
  "INFRASTRUCTURE",
  "ENVIRONMENT",
  "WELFARE",
  "ELECTIONS",
  "GOVERNANCE",
  "SECURITY",
  "SCIENCE_TECHNOLOGY",
  "OTHER",
]);

const sourceReferenceSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const factCheckReviewHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["SUBMIT_REVIEW", "VERIFY", "PUBLISH", "REJECT", "NEEDS_REVISION", "ARCHIVE", "EDIT_RESET"],
      required: true,
    },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    previousWorkflowStatus: { type: String, enum: FACT_CHECK_WORKFLOW_STATUSES, required: true },
    newWorkflowStatus: { type: String, enum: FACT_CHECK_WORKFLOW_STATUSES, required: true },
    previousVerdict: { type: String, enum: [...FACT_CHECK_VERDICTS, null], default: null },
    newVerdict: { type: String, enum: [...FACT_CHECK_VERDICTS, null], default: null },
    reason: { type: String, trim: true, maxlength: 800, default: "" },
    evidenceConsidered: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PromiseEvidence" }],
      default: [],
    },
    reviewedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const publishedFactCheckSnapshotSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true, min: 1 },
    claim: { type: String, required: true, trim: true },
    claimDescription: { type: String, required: true, trim: true },
    verdict: { type: String, enum: [...FACT_CHECK_VERDICTS, null], default: null },
    verdictExplanation: { type: String, trim: true, default: "" },
    investigationSummary: { type: String, trim: true, default: "" },
    methodology: { type: String, trim: true, default: "" },
    evidence: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PromiseEvidence" }], default: [] },
    sourceReferences: { type: [sourceReferenceSchema], default: [] },
    publishedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    supersededAt: { type: Date, default: Date.now },
    supersededBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const factCheckSchema = new mongoose.Schema(
  {
    claim: {
      type: String,
      required: [true, "Claim text is required"],
      trim: true,
      minlength: [8, "Claim must be at least 8 characters"],
      maxlength: [600, "Claim must not exceed 600 characters"],
    },
    slug: {
      type: String,
      required: [true, "FactCheck slug is required"],
      lowercase: true,
      trim: true,
    },
    claimDescription: {
      type: String,
      required: [true, "claimDescription is required"],
      trim: true,
      maxlength: [2000, "claimDescription must not exceed 2000 characters"],
    },
    claimantName: {
      type: String,
      required: [true, "claimantName is required"],
      trim: true,
      maxlength: [140, "claimantName must not exceed 140 characters"],
    },
    claimantRole: { type: String, trim: true, maxlength: 140, default: "" },
    politicalParty: { type: mongoose.Schema.Types.ObjectId, ref: "PoliticalParty", default: null },
    claimDate: { type: Date, default: null },
    claimSourceUrl: {
      type: String,
      required: [true, "claimSourceUrl is required"],
      trim: true,
    },
    claimCategory: { type: String, enum: CLAIM_CATEGORIES, default: "OTHER" },
    context: { type: String, trim: true, maxlength: 2000, default: "" },
    investigationSummary: { type: String, trim: true, maxlength: 4000, default: "" },
    methodology: { type: String, trim: true, maxlength: 1200, default: "" },
    verdict: { type: String, enum: [...FACT_CHECK_VERDICTS, null], default: null },
    verdictExplanation: { type: String, trim: true, maxlength: 3000, default: "" },
    evidence: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PromiseEvidence" }],
      default: [],
    },
    relatedManifestoPromises: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "ManifestoPromise" }],
      default: [],
    },
    sourceReferences: { type: [sourceReferenceSchema], default: [] },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    workflowStatus: { type: String, enum: FACT_CHECK_WORKFLOW_STATUSES, default: "DRAFT" },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    versionNumber: { type: Number, default: 1, min: 1 },
    publishedVersions: { type: [publishedFactCheckSnapshotSchema], default: [] },
    reviewHistory: { type: [factCheckReviewHistorySchema], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

factCheckSchema.index({ slug: 1 }, { unique: true });
factCheckSchema.index({
  isActive: 1,
  workflowStatus: 1,
  verificationStatus: 1,
  claimCategory: 1,
  verdict: 1,
  publishedAt: -1,
});
factCheckSchema.index({ politicalParty: 1, workflowStatus: 1, verificationStatus: 1 });
factCheckSchema.index(
  { claim: "text", claimDescription: "text", verdictExplanation: "text", claimantName: "text" },
  { name: "fact_check_search_idx" }
);

const FactCheck = mongoose.models.FactCheck || mongoose.model("FactCheck", factCheckSchema);

export default FactCheck;

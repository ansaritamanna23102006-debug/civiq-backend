import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const PROMISE_CATEGORIES = Object.freeze([
  "ECONOMY",
  "EMPLOYMENT",
  "EDUCATION",
  "HEALTHCARE",
  "AGRICULTURE",
  "INFRASTRUCTURE",
  "ENVIRONMENT",
  "WOMEN_EMPOWERMENT",
  "SOCIAL_WELFARE",
  "NATIONAL_SECURITY",
  "TECHNOLOGY",
  "GOVERNANCE",
  "OTHER",
]);

export const PROMISE_IMPLEMENTATION_STATUSES = Object.freeze([
  "NOT_STARTED",
  "IN_PROGRESS",
  "PARTIALLY_COMPLETED",
  "COMPLETED",
  "DELAYED",
  "NOT_FULFILLED",
  "UNDER_REVIEW",
  "UNABLE_TO_ASSESS",
]);

export const PROMISE_EVIDENCE_STATUSES = Object.freeze([
  "NO_EVIDENCE",
  "INSUFFICIENT_EVIDENCE",
  "SUPPORTING_EVIDENCE",
  "CONTRADICTING_EVIDENCE",
  "MIXED_EVIDENCE",
]);

export const PROMISE_GEOGRAPHICAL_SCOPES = Object.freeze([
  "NATIONAL",
  "STATE",
  "REGIONAL",
  "LOCAL",
  "OTHER",
]);

const promiseStatusHistorySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, enum: PROMISE_IMPLEMENTATION_STATUSES, required: true },
    newStatus: { type: String, enum: PROMISE_IMPLEMENTATION_STATUSES, required: true },
    previousProgress: { type: Number, default: null },
    newProgress: { type: Number, default: null },
    reason: { type: String, required: true, trim: true, maxlength: 600 },
    evidenceIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PromiseEvidence" }], default: [] },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const manifestoPromiseSchema = new mongoose.Schema(
  {
    manifesto: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PartyManifesto",
      required: [true, "manifesto reference is required"],
    },
    politicalParty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PoliticalParty",
      required: true,
    },
    election: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Election",
      required: true,
    },
    title: {
      type: String,
      required: [true, "Promise title is required"],
      trim: true,
      minlength: [5, "Promise title must be at least 5 characters"],
      maxlength: [200, "Promise title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Promise slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Promise description is required"],
      trim: true,
      maxlength: [2500, "Description must not exceed 2500 characters"],
    },
    category: { type: String, enum: PROMISE_CATEGORIES, required: true },
    sector: { type: String, trim: true, maxlength: 120, default: "" },
    geographicalScope: { type: String, enum: PROMISE_GEOGRAPHICAL_SCOPES, default: "NATIONAL" },
    state: { type: String, trim: true, maxlength: 80, default: "" },
    targetGroup: { type: String, trim: true, maxlength: 200, default: "" },
    promisedOutcome: { type: String, trim: true, maxlength: 800, default: "" },
    measurableTarget: { type: String, trim: true, maxlength: 400, default: "" },
    targetValue: { type: Number, default: null },
    targetUnit: { type: String, trim: true, maxlength: 60, default: "" },
    baselineValue: { type: Number, default: null },
    baselineYear: { type: Number, default: null },
    targetDate: { type: Date, default: null },
    sourcePage: { type: String, trim: true, maxlength: 40, default: "" },
    sourceQuote: {
      type: String,
      required: [true, "Original manifesto sourceQuote is required"],
      trim: true,
      maxlength: [1500, "sourceQuote must not exceed 1500 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    implementationStatus: {
      type: String,
      enum: PROMISE_IMPLEMENTATION_STATUSES,
      default: "UNABLE_TO_ASSESS",
    },
    evidenceStatus: {
      type: String,
      enum: PROMISE_EVIDENCE_STATUSES,
      default: "NO_EVIDENCE",
    },
    evidenceSyncStatus: {
      type: String,
      enum: ["SYNCED", "PENDING_SYNC", "SYNC_FAILED"],
      default: "SYNCED",
    },
    evidenceSyncError: { type: String, trim: true, maxlength: 400, default: "" },
    evidenceSyncedAt: { type: Date, default: null },
    progressPercentage: { type: Number, min: 0, max: 100, default: null },
    progressMethodology: { type: String, trim: true, maxlength: 600, default: "" },
    statusHistory: { type: [promiseStatusHistorySchema], default: [] },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    lastReviewedAt: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

manifestoPromiseSchema.index({ slug: 1 }, { unique: true });
manifestoPromiseSchema.index({
  manifesto: 1,
  isArchived: 1,
  isActive: 1,
  verificationStatus: 1,
  category: 1,
});
manifestoPromiseSchema.index({
  politicalParty: 1,
  category: 1,
  implementationStatus: 1,
  verificationStatus: 1,
});
manifestoPromiseSchema.index(
  { title: "text", description: "text", sourceQuote: "text", sector: "text" },
  { name: "manifesto_promise_search_idx" }
);

const ManifestoPromise =
  mongoose.models.ManifestoPromise || mongoose.model("ManifestoPromise", manifestoPromiseSchema);

export default ManifestoPromise;

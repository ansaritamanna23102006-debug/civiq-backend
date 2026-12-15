import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { PROMISE_GEOGRAPHICAL_SCOPES } from "./ManifestoPromise.js";

export const EVIDENCE_TYPES = Object.freeze([
  "GOVERNMENT_REPORT",
  "OFFICIAL_STATISTICS",
  "PARLIAMENTARY_RECORD",
  "AUDIT_REPORT",
  "COURT_DOCUMENT",
  "RESEARCH_PAPER",
  "NEWS_REPORT",
  "OTHER",
]);

export const EVIDENCE_DIRECTIONS = Object.freeze([
  "SUPPORTS",
  "CONTRADICTS",
  "PARTIALLY_SUPPORTS",
  "CONTEXTUAL",
]);

const promiseEvidenceSchema = new mongoose.Schema(
  {
    promise: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ManifestoPromise",
      default: null,
    },
    evidenceType: { type: String, enum: EVIDENCE_TYPES, required: true },
    title: {
      type: String,
      required: [true, "Evidence title is required"],
      trim: true,
      minlength: [5, "Evidence title must be at least 5 characters"],
      maxlength: [200, "Evidence title must not exceed 200 characters"],
    },
    description: {
      type: String,
      required: [true, "Evidence description is required"],
      trim: true,
      maxlength: [2000, "Description must not exceed 2000 characters"],
    },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    publicationDate: { type: Date, default: null },
    reportingPeriod: { type: String, trim: true, maxlength: 100, default: "" },
    geographicalScope: { type: String, enum: PROMISE_GEOGRAPHICAL_SCOPES, default: "NATIONAL" },
    state: { type: String, trim: true, maxlength: 80, default: "" },
    evidenceDirection: { type: String, enum: EVIDENCE_DIRECTIONS, required: true },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    reliabilityNotes: { type: String, trim: true, maxlength: 800, default: "" },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

promiseEvidenceSchema.index({ promise: 1, isActive: 1, verificationStatus: 1, evidenceDirection: 1 });
promiseEvidenceSchema.index({ evidenceType: 1, verificationStatus: 1 });

const PromiseEvidence =
  mongoose.models.PromiseEvidence || mongoose.model("PromiseEvidence", promiseEvidenceSchema);

export default PromiseEvidence;

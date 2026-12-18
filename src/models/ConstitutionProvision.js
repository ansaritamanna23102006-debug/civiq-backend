import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { sourceRefSchema } from "./KnowledgeArticle.js";

export const PROVISION_TYPES = Object.freeze([
  "PREAMBLE",
  "PART",
  "ARTICLE",
  "CLAUSE",
  "SUB_CLAUSE",
  "SCHEDULE",
  "AMENDMENT_ACT",
  "APPENDIX",
]);

export const CONSTITUTION_LEGAL_STATUSES = Object.freeze([
  "IN_FORCE",
  "AMENDED",
  "INSERTED",
  "REPEALED",
  "OMITTED",
  "TRANSITIONAL",
]);

const amendmentRecordSchema = new mongoose.Schema(
  {
    amendmentNumber: { type: String, required: true, trim: true, maxlength: 40 },
    amendmentTitle: { type: String, trim: true, maxlength: 200, default: "" },
    amendmentYear: { type: Number, required: true, min: 1950, max: 2100 },
    effectiveDate: { type: Date, default: null },
    changeType: {
      type: String,
      enum: ["INSERTED", "SUBSTITUTED", "AMENDED", "REPEALED", "OMITTED", "OTHER"],
      default: "AMENDED",
    },
    summary: { type: String, required: true, trim: true, maxlength: 1000 },
    sourceName: { type: String, required: true, trim: true, maxlength: 160 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const provisionVersionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    originalText: { type: String, trim: true, default: "" },
    simplifiedExplanation: { type: String, trim: true, default: "" },
    legalStatus: { type: String, enum: CONSTITUTION_LEGAL_STATUSES },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    recordedAt: { type: Date, default: Date.now },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const constitutionProvisionSchema = new mongoose.Schema(
  {
    provisionType: { type: String, enum: PROVISION_TYPES, required: true },
    // Stable unique lookup key e.g. "article:21a", "article:239aa", "schedule:viii", "part:iii"
    provisionKey: { type: String, required: true, lowercase: true, trim: true },
    partNumber: { type: String, trim: true, uppercase: true, maxlength: 24, default: "" },
    partTitle: { type: String, trim: true, maxlength: 200, default: "" },
    articleNumber: { type: String, trim: true, uppercase: true, maxlength: 32, default: "" },
    articleTitle: { type: String, trim: true, maxlength: 260, default: "" },
    clauseNumber: { type: String, trim: true, maxlength: 24, default: "" },
    subClauseNumber: { type: String, trim: true, maxlength: 24, default: "" },
    scheduleNumber: { type: String, trim: true, uppercase: true, maxlength: 24, default: "" },
    scheduleTitle: { type: String, trim: true, maxlength: 260, default: "" },
    legalStatus: {
      type: String,
      enum: CONSTITUTION_LEGAL_STATUSES,
      default: "IN_FORCE",
    },
    commencementDate: { type: Date, default: null },
    repealedDate: { type: Date, default: null },
    repealingActReference: { type: String, trim: true, maxlength: 200, default: "" },
    // Verbatim official legal wording kept strictly separate from editorial explanation
    originalText: {
      type: String,
      required: [true, "Official constitutional originalText is required"],
      trim: true,
    },
    simplifiedExplanation: { type: String, trim: true, default: "" },
    legalContext: { type: String, trim: true, default: "" },
    amendmentHistory: { type: [amendmentRecordSchema], default: [] },
    amendmentReferences: { type: [{ type: String, trim: true }], default: [] },
    relatedProvisions: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "ConstitutionProvision" }],
      default: [],
    },
    relatedInstitutions: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Institution" }],
      default: [],
    },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    dataSources: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DataSource" }],
      default: [],
    },
    language: { type: String, trim: true, lowercase: true, maxlength: 16, default: "en" },
    displayOrder: { type: Number, default: 0 },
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
    versionNumber: { type: Number, default: 1, min: 1 },
    versionHistory: { type: [provisionVersionSchema], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

constitutionProvisionSchema.index({ provisionKey: 1 }, { unique: true });
constitutionProvisionSchema.index({
  provisionType: 1,
  partNumber: 1,
  articleNumber: 1,
  scheduleNumber: 1,
});
constitutionProvisionSchema.index({
  isActive: 1,
  publicationStatus: 1,
  verificationStatus: 1,
  legalStatus: 1,
});
constitutionProvisionSchema.index(
  {
    partTitle: "text",
    articleNumber: "text",
    articleTitle: "text",
    scheduleTitle: "text",
    originalText: "text",
    simplifiedExplanation: "text",
  },
  { name: "constitution_search_idx" }
);

const ConstitutionProvision =
  mongoose.models.ConstitutionProvision ||
  mongoose.model("ConstitutionProvision", constitutionProvisionSchema);

export default ConstitutionProvision;

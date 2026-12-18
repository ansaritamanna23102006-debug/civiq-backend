import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { sourceRefSchema } from "./KnowledgeArticle.js";

export const INSTITUTION_TYPES = Object.freeze([
  "CONSTITUTIONAL_BODY",
  "STATUTORY_BODY",
  "REGULATORY_AUTHORITY",
  "JUDICIAL_BODY",
  "PARLIAMENTARY_BODY",
  "EXECUTIVE_MINISTRY",
  "RESEARCH_ADVISORY_BODY",
  "FINANCIAL_INSTITUTION",
  "PUBLIC_COMMISSION",
  "OTHER",
]);

const institutionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Institution name is required"],
      trim: true,
      minlength: [3, "Name must be at least 3 characters"],
      maxlength: [180, "Name must not exceed 180 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    shortName: { type: String, trim: true, maxlength: 40, default: "" },
    institutionType: { type: String, enum: INSTITUTION_TYPES, required: true },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeCategory",
      default: null,
    },
    description: { type: String, required: [true, "Description is required"], trim: true },
    establishmentDate: { type: Date, default: null },
    establishmentYear: { type: Number, min: 1800, max: 2100, default: null },
    legalBasis: { type: String, trim: true, maxlength: 400, default: "" },
    constitutionalArticles: { type: [{ type: String, trim: true, uppercase: true }], default: [] },
    responsibilities: { type: [{ type: String, trim: true }], default: [] },
    headquarters: { type: String, trim: true, maxlength: 160, default: "" },
    officialWebsite: { type: String, trim: true, default: "" },
    parentInstitution: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Institution",
      default: null,
    },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    dataSources: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DataSource" }],
      default: [],
    },
    relatedArticles: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeArticle" }],
      default: [],
    },
    relatedPolicies: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "GovernmentPolicy" }],
      default: [],
    },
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

institutionSchema.index({ slug: 1 }, { unique: true });
institutionSchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });
institutionSchema.index({
  isActive: 1,
  publicationStatus: 1,
  verificationStatus: 1,
  institutionType: 1,
});
institutionSchema.index(
  { name: "text", shortName: "text", description: "text", legalBasis: "text" },
  { name: "institution_search_idx" }
);

const Institution =
  mongoose.models.Institution || mongoose.model("Institution", institutionSchema);

export default Institution;

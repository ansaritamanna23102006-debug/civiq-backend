import mongoose from "mongoose";
import { NEWS_STATUSES } from "../utils/statusConstants.js";

export const TECHNOLOGY_REPORT_TYPES = Object.freeze([
  "EXPLAINER",
  "RESEARCH_SUMMARY",
  "TECHNOLOGY_OVERVIEW",
  "POLICY_ANALYSIS",
  "ACHIEVEMENT_REPORT",
  "INDUSTRY_ANALYSIS",
]);

const reportSourceSchema = new mongoose.Schema(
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

const technologyReportSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Report title is required"],
      trim: true,
      minlength: [5, "Title must be at least 5 characters"],
      maxlength: [200, "Title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Report slug is required"],
      lowercase: true,
      trim: true,
    },
    summary: {
      type: String,
      required: [true, "Report summary is required"],
      trim: true,
      maxlength: [600, "Summary must not exceed 600 characters"],
    },
    content: {
      type: String,
      required: [true, "Report content is required"],
      trim: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TechnologyCategory",
      required: [true, "Technology category reference is required"],
    },
    reportType: {
      type: String,
      enum: TECHNOLOGY_REPORT_TYPES,
      default: "EXPLAINER",
    },
    keyFindings: { type: [{ type: String, trim: true }], default: [] },
    background: { type: String, trim: true, default: "" },
    importance: { type: String, trim: true, default: "" },
    impact: { type: String, trim: true, default: "" },
    relatedOrganizations: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "TechnologyOrganization" }],
      default: [],
    },
    relatedInitiatives: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "TechnologyInitiative" }],
      default: [],
    },
    relatedIndicators: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
    sources: {
      type: [reportSourceSchema],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(NEWS_STATUSES),
      default: NEWS_STATUSES.DRAFT,
    },
    publishedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

technologyReportSchema.index({ slug: 1 }, { unique: true });
technologyReportSchema.index({ status: 1, publishedAt: -1 });
technologyReportSchema.index({ category: 1, status: 1, reportType: 1 });
technologyReportSchema.index(
  { title: "text", summary: "text", content: "text" },
  { name: "technology_report_search_idx" }
);

const TechnologyReport =
  mongoose.models.TechnologyReport || mongoose.model("TechnologyReport", technologyReportSchema);

export default TechnologyReport;

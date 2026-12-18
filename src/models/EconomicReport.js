import mongoose from "mongoose";
import { NEWS_STATUSES } from "../utils/statusConstants.js";

export const ECONOMIC_REPORT_TYPES = Object.freeze([
  "EXPLAINER",
  "ANALYSIS",
  "ECONOMIC_OVERVIEW",
  "POLICY_EXPLANATION",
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

const economicReportSchema = new mongoose.Schema(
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
      ref: "EconomyCategory",
      required: [true, "Economy category is required"],
    },
    reportType: {
      type: String,
      enum: ECONOMIC_REPORT_TYPES,
      default: "EXPLAINER",
    },
    keyTakeaways: { type: [{ type: String, trim: true }], default: [] },
    background: { type: String, trim: true, default: "" },
    whyItMatters: { type: String, trim: true, default: "" },
    relatedIndicators: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
    relatedSectors: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "IndustrySector" }],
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

economicReportSchema.index({ slug: 1 }, { unique: true });
economicReportSchema.index({ status: 1, publishedAt: -1 });
economicReportSchema.index({ category: 1, status: 1, reportType: 1 });
economicReportSchema.index(
  { title: "text", summary: "text", content: "text" },
  { name: "economic_report_search_idx" }
);

const EconomicReport =
  mongoose.models.EconomicReport || mongoose.model("EconomicReport", economicReportSchema);

export default EconomicReport;

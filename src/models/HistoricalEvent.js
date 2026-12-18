import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { sourceRefSchema } from "./KnowledgeArticle.js";

export const HISTORICAL_PERIODS = Object.freeze([
  "ANCIENT_INDIA",
  "MEDIEVAL_INDIA",
  "MODERN_INDIA",
  "FREEDOM_MOVEMENT",
  "POST_INDEPENDENCE",
  "CONTEMPORARY_INDIA",
]);

export const DATE_PRECISIONS = Object.freeze([
  "EXACT",
  "YEAR_ONLY",
  "MONTH_YEAR",
  "DECADE",
  "CENTURY",
  "APPROXIMATE",
  "UNCERTAIN",
]);

const scholarlyInterpretationSchema = new mongoose.Schema(
  {
    viewpoint: { type: String, required: true, trim: true, maxlength: 1000 },
    attribution: { type: String, required: true, trim: true, maxlength: 200 },
    notes: { type: String, trim: true, maxlength: 600, default: "" },
  },
  { _id: false }
);

const historicalEventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Event title is required"],
      trim: true,
      minlength: [3, "Title must be at least 3 characters"],
      maxlength: [200, "Title must not exceed 200 characters"],
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, required: [true, "Description is required"], trim: true },
    // Explicit precision flags avoid manufacturing exact dates when uncertain
    eventDate: { type: Date, default: null },
    eventEndDate: { type: Date, default: null },
    startYear: { type: Number, default: null },
    endYear: { type: Number, default: null },
    datePrecision: { type: String, enum: DATE_PRECISIONS, required: true },
    displayDateLabel: {
      type: String,
      required: [true, "displayDateLabel is required"],
      trim: true,
      maxlength: [120, "displayDateLabel must not exceed 120 characters"],
    },
    isDateApproximate: { type: Boolean, default: false },
    isDateUncertain: { type: Boolean, default: false },
    dateUncertaintyNotes: { type: String, trim: true, maxlength: 600, default: "" },
    period: { type: String, enum: HISTORICAL_PERIODS, required: true },
    historicalEra: { type: String, trim: true, maxlength: 140, default: "" },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeCategory",
      default: null,
    },
    location: { type: String, trim: true, maxlength: 160, default: "" },
    stateCode: { type: String, trim: true, uppercase: true, default: "" },
    relatedPeople: { type: [{ type: String, trim: true }], default: [] },
    relatedPoliticians: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PoliticianProfile" }],
      default: [],
    },
    relatedInstitutions: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Institution" }],
      default: [],
    },
    relatedEvents: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "HistoricalEvent" }],
      default: [],
    },
    sourceEvidenceNotes: { type: String, trim: true, maxlength: 1500, default: "" },
    scholarlyInterpretations: { type: [scholarlyInterpretationSchema], default: [] },
    sourceReferences: { type: [sourceRefSchema], default: [] },
    dataSources: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "DataSource" }],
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

historicalEventSchema.index({ slug: 1 }, { unique: true });
historicalEventSchema.index({
  isActive: 1,
  publicationStatus: 1,
  verificationStatus: 1,
  period: 1,
  startYear: 1,
});
historicalEventSchema.index({ isDateUncertain: 1, eventDate: 1 });
historicalEventSchema.index(
  { title: "text", description: "text", location: "text", historicalEra: "text" },
  { name: "historical_event_search_idx" }
);

const HistoricalEvent =
  mongoose.models.HistoricalEvent || mongoose.model("HistoricalEvent", historicalEventSchema);

export default HistoricalEvent;

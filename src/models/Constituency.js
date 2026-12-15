import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const CONSTITUENCY_TYPES = Object.freeze([
  "LOK_SABHA",
  "VIDHAN_SABHA",
  "RAJYA_SABHA_REPRESENTATION",
  "OTHER",
]);

export const RESERVATION_TYPES = Object.freeze(["GENERAL", "SC", "ST", "OTHER"]);

const boundaryHistorySchema = new mongoose.Schema(
  {
    delimitationYear: { type: Number, required: true },
    notes: { type: String, trim: true, maxlength: 400, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    effectiveFrom: { type: Date, default: null },
    effectiveTo: { type: Date, default: null },
  },
  { _id: false }
);

const constituencySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Constituency name is required"],
      trim: true,
      minlength: [2, "Constituency name must be at least 2 characters"],
      maxlength: [140, "Constituency name must not exceed 140 characters"],
    },
    slug: {
      type: String,
      required: [true, "Constituency slug is required"],
      lowercase: true,
      trim: true,
    },
    constituencyCode: {
      type: String,
      required: [true, "constituencyCode is required"],
      trim: true,
      uppercase: true,
      maxlength: [40, "constituencyCode must not exceed 40 characters"],
    },
    constituencyType: {
      type: String,
      enum: CONSTITUENCY_TYPES,
      required: [true, "constituencyType is required"],
    },
    state: {
      type: String,
      required: [true, "State is required"],
      trim: true,
      maxlength: [80, "State must not exceed 80 characters"],
    },
    district: { type: String, trim: true, maxlength: 100, default: "" },
    reservationType: { type: String, enum: RESERVATION_TYPES, default: "GENERAL" },
    parliamentaryConstituency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Constituency",
      default: null,
    },
    assemblyConstituencies: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Constituency" }],
      default: [],
    },
    geographicDescription: { type: String, trim: true, maxlength: 1000, default: "" },
    boundaryHistory: { type: [boundaryHistorySchema], default: [] },
    officialSourceUrl: { type: String, trim: true, default: "" },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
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

constituencySchema.index({ slug: 1 }, { unique: true });
constituencySchema.index(
  { constituencyType: 1, state: 1, constituencyCode: 1 },
  {
    unique: true,
    name: "unique_constituency_type_state_code",
    collation: { locale: "en", strength: 2 },
  }
);
constituencySchema.index({
  isActive: 1,
  verificationStatus: 1,
  state: 1,
  constituencyType: 1,
  reservationType: 1,
});
constituencySchema.index(
  { name: "text", state: "text", district: "text", constituencyCode: "text" },
  { name: "constituency_search_idx" }
);

const Constituency =
  mongoose.models.Constituency || mongoose.model("Constituency", constituencySchema);

export default Constituency;

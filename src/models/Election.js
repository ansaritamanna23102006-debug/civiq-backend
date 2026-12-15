import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const ELECTION_TYPES = Object.freeze([
  "LOK_SABHA",
  "STATE_ASSEMBLY",
  "RAJYA_SABHA",
  "LOCAL_BODY",
  "PRESIDENTIAL",
  "OTHER",
]);

export const ELECTION_STATUSES = Object.freeze([
  "ANNOUNCED",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const electionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Election name is required"],
      trim: true,
      minlength: [3, "Election name must be at least 3 characters"],
      maxlength: [180, "Election name must not exceed 180 characters"],
    },
    slug: {
      type: String,
      required: [true, "Election slug is required"],
      lowercase: true,
      trim: true,
    },
    electionType: { type: String, enum: ELECTION_TYPES, required: true },
    state: { type: String, trim: true, maxlength: 80, default: "" },
    electionYear: { type: Number, required: true },
    phase: { type: String, trim: true, maxlength: 60, default: "" },
    announcementDate: { type: Date, default: null },
    pollingStartDate: { type: Date, default: null },
    pollingEndDate: { type: Date, default: null },
    countingDate: { type: Date, default: null },
    resultPublicationDate: { type: Date, default: null },
    totalConstituencies: { type: Number, min: 1, default: null },
    totalSeats: { type: Number, min: 1, default: null },
    status: { type: String, enum: ELECTION_STATUSES, default: "ANNOUNCED" },
    officialSourceUrl: { type: String, trim: true, default: "" },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    additionalSources: { type: [additionalSourceSchema], default: [] },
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

electionSchema.index({ slug: 1 }, { unique: true });
electionSchema.index(
  { electionType: 1, state: 1, electionYear: 1, name: 1 },
  {
    unique: true,
    name: "unique_election_type_state_year_name",
    collation: { locale: "en", strength: 2 },
  }
);
electionSchema.index({ verificationStatus: 1, electionYear: -1, electionType: 1, status: 1 });
electionSchema.index({ name: "text", state: "text" }, { name: "election_search_idx" });

const Election = mongoose.models.Election || mongoose.model("Election", electionSchema);

export default Election;

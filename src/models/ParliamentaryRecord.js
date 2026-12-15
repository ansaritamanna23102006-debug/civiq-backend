import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { LEGISLATIVE_HOUSES } from "./PoliticianProfile.js";

export const PARLIAMENTARY_RECORD_TYPES = Object.freeze([
  "ATTENDANCE",
  "QUESTION",
  "BILL_INTRODUCED",
  "BILL_PARTICIPATION",
  "DEBATE",
  "COMMITTEE_ACTIVITY",
  "OTHER",
]);

const parliamentaryRecordSchema = new mongoose.Schema(
  {
    politician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PoliticianProfile",
      required: [true, "Politician reference is required"],
    },
    politicianNameSnapshot: {
      type: String,
      required: [true, "politicianNameSnapshot is required"],
      trim: true,
      maxlength: [140, "politicianNameSnapshot too long"],
    },
    house: { type: String, enum: LEGISLATIVE_HOUSES, required: true },
    session: {
      type: String,
      required: [true, "Session is required"],
      trim: true,
      maxlength: [120, "Session name too long"],
    },
    parliamentaryTerm: { type: String, trim: true, maxlength: 80, default: "" },
    recordType: { type: String, enum: PARLIAMENTARY_RECORD_TYPES, required: true },
    subject: {
      type: String,
      required: [true, "Subject is required"],
      trim: true,
      maxlength: [240, "Subject must not exceed 240 characters"],
    },
    description: { type: String, trim: true, maxlength: 1500, default: "" },
    date: { type: Date, default: null },
    billReference: { type: String, trim: true, maxlength: 140, default: "" },
    debateReference: { type: String, trim: true, maxlength: 140, default: "" },
    attendanceValue: { type: Number, min: 0, max: 100, default: null },
    attendanceUnit: { type: String, trim: true, maxlength: 40, default: null },
    questionsAsked: { type: Number, min: 0, default: null },
    billsIntroduced: { type: Number, min: 0, default: null },
    billsParticipatedIn: { type: Number, min: 0, default: null },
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
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

parliamentaryRecordSchema.index({ verificationStatus: 1, politician: 1, date: -1 });
parliamentaryRecordSchema.index({ verificationStatus: 1, house: 1, session: 1, recordType: 1 });
parliamentaryRecordSchema.index(
  { subject: "text", description: "text", session: "text", politicianNameSnapshot: "text" },
  { name: "parliamentary_record_search_idx" }
);

const ParliamentaryRecord =
  mongoose.models.ParliamentaryRecord ||
  mongoose.model("ParliamentaryRecord", parliamentaryRecordSchema);

export default ParliamentaryRecord;

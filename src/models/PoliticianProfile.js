import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const LEGISLATIVE_HOUSES = Object.freeze([
  "LOK_SABHA",
  "RAJYA_SABHA",
  "STATE_LEGISLATIVE_ASSEMBLY",
  "STATE_LEGISLATIVE_COUNCIL",
  "OTHER",
]);

export const MEMBER_TYPES = Object.freeze(["MP", "MLA", "MLC", "MINISTER", "OTHER"]);

const partyAffiliationSchema = new mongoose.Schema(
  {
    politicalParty: { type: mongoose.Schema.Types.ObjectId, ref: "PoliticalParty", default: null },
    partyNameSnapshot: { type: String, required: true, trim: true, maxlength: 160 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

const positionHistorySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    house: { type: String, enum: LEGISLATIVE_HOUSES, default: "OTHER" },
    constituency: { type: mongoose.Schema.Types.ObjectId, ref: "Constituency", default: null },
    constituencyNameSnapshot: { type: String, trim: true, maxlength: 140, default: "" },
    state: { type: String, trim: true, maxlength: 80, default: "" },
    ministry: { type: String, trim: true, maxlength: 140, default: "" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    isExclusive: { type: Boolean, default: true },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { _id: false }
);

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const politicianProfileSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Politician fullName is required"],
      trim: true,
      minlength: [2, "fullName must be at least 2 characters"],
      maxlength: [140, "fullName must not exceed 140 characters"],
    },
    slug: {
      type: String,
      required: [true, "Politician slug is required"],
      lowercase: true,
      trim: true,
    },
    displayName: { type: String, trim: true, maxlength: 140, default: "" },
    dateOfBirth: { type: Date, default: null },
    biography: {
      type: String,
      required: [true, "Biography is required"],
      trim: true,
      maxlength: [2000, "Biography must not exceed 2000 characters"],
    },
    photo: { type: String, trim: true, default: "" },
    politicalParty: { type: mongoose.Schema.Types.ObjectId, ref: "PoliticalParty", default: null },
    partyHistory: { type: [partyAffiliationSchema], default: [] },
    currentPosition: { type: String, trim: true, maxlength: 160, default: "" },
    isCurrentlyServing: { type: Boolean, default: false },
    previousPositions: { type: [positionHistorySchema], default: [] },
    constituency: { type: mongoose.Schema.Types.ObjectId, ref: "Constituency", default: null },
    state: { type: String, trim: true, maxlength: 80, default: "" },
    house: { type: String, enum: LEGISLATIVE_HOUSES, default: "OTHER" },
    memberType: { type: String, enum: MEMBER_TYPES, default: "OTHER" },
    firstElectedYear: { type: Number, default: null },
    termStartDate: { type: Date, default: null },
    termEndDate: { type: Date, default: null },
    officialProfileUrl: { type: String, trim: true, default: "" },
    officialWebsite: { type: String, trim: true, default: "" },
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

politicianProfileSchema.index({ slug: 1 }, { unique: true });
politicianProfileSchema.index({
  isActive: 1,
  verificationStatus: 1,
  state: 1,
  house: 1,
  memberType: 1,
});
politicianProfileSchema.index({ politicalParty: 1, verificationStatus: 1 });
politicianProfileSchema.index({ constituency: 1, verificationStatus: 1 });
politicianProfileSchema.index(
  {
    fullName: "text",
    displayName: "text",
    biography: "text",
    currentPosition: "text",
    state: "text",
  },
  { name: "politician_profile_search_idx" }
);

const PoliticianProfile =
  mongoose.models.PoliticianProfile || mongoose.model("PoliticianProfile", politicianProfileSchema);

export default PoliticianProfile;

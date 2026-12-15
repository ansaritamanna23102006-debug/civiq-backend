import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const PARTY_TYPES = Object.freeze(["NATIONAL", "STATE", "REGISTERED_UNRECOGNIZED", "OTHER"]);
export const PARTY_REGISTRATION_STATUSES = Object.freeze([
  "REGISTERED",
  "DEREGISTERED",
  "PENDING",
  "UNKNOWN",
]);
export const PARTY_RECOGNITION_STATUSES = Object.freeze([
  "RECOGNIZED_NATIONAL",
  "RECOGNIZED_STATE",
  "UNRECOGNIZED",
  "UNKNOWN",
]);

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const politicalPartySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Political party name is required"],
      trim: true,
      minlength: [2, "Party name must be at least 2 characters"],
      maxlength: [160, "Party name must not exceed 160 characters"],
    },
    slug: {
      type: String,
      required: [true, "Party slug is required"],
      lowercase: true,
      trim: true,
    },
    abbreviation: { type: String, trim: true, uppercase: true, maxlength: 24, default: "" },
    description: {
      type: String,
      required: [true, "Party description is required"],
      trim: true,
      maxlength: [1200, "Description must not exceed 1200 characters"],
    },
    partyType: { type: String, enum: PARTY_TYPES, default: "OTHER" },
    foundingDate: { type: Date, default: null },
    headquarters: { type: String, trim: true, maxlength: 160, default: "" },
    officialWebsite: { type: String, trim: true, default: "" },
    officialSourceUrl: { type: String, trim: true, default: "" },
    symbolName: { type: String, trim: true, maxlength: 100, default: "" },
    symbolImage: { type: String, trim: true, default: "" },
    registrationStatus: { type: String, enum: PARTY_REGISTRATION_STATUSES, default: "UNKNOWN" },
    recognitionStatus: { type: String, enum: PARTY_RECOGNITION_STATUSES, default: "UNKNOWN" },
    nationalOrStateParty: { type: String, enum: PARTY_TYPES, default: "OTHER" },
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

politicalPartySchema.index({ slug: 1 }, { unique: true });
politicalPartySchema.index(
  { name: 1 },
  { unique: true, name: "unique_political_party_name", collation: { locale: "en", strength: 2 } }
);
politicalPartySchema.index({ isActive: 1, verificationStatus: 1, partyType: 1, recognitionStatus: 1 });
politicalPartySchema.index(
  { name: "text", abbreviation: "text", description: "text" },
  { name: "political_party_search_idx" }
);

const PoliticalParty =
  mongoose.models.PoliticalParty || mongoose.model("PoliticalParty", politicalPartySchema);

export default PoliticalParty;

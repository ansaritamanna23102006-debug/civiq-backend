import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";

export const MANIFESTO_STATUSES = Object.freeze([
  NEWS_STATUSES.DRAFT,
  NEWS_STATUSES.PUBLISHED,
  NEWS_STATUSES.ARCHIVED,
]);

const manifestoVersionSchema = new mongoose.Schema(
  {
    manifestoVersion: { type: String, required: true, trim: true },
    summary: { type: String, trim: true, default: "" },
    documentUrl: { type: String, trim: true, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const partyManifestoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Manifesto title is required"],
      trim: true,
      minlength: [5, "Manifesto title must be at least 5 characters"],
      maxlength: [200, "Manifesto title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Manifesto slug is required"],
      lowercase: true,
      trim: true,
    },
    politicalParty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PoliticalParty",
      required: [true, "politicalParty reference is required"],
    },
    election: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Election",
      required: [true, "election reference is required"],
    },
    electionYear: { type: Number, required: true },
    manifestoVersion: {
      type: String,
      trim: true,
      maxlength: [40, "manifestoVersion must not exceed 40 characters"],
      default: "v1",
    },
    versionHistory: { type: [manifestoVersionSchema], default: [] },
    summary: {
      type: String,
      required: [true, "Manifesto summary is required"],
      trim: true,
      maxlength: [1000, "Summary must not exceed 1000 characters"],
    },
    description: { type: String, trim: true, maxlength: 4000, default: "" },
    documentUrl: { type: String, trim: true, default: "" },
    documentSource: { type: String, trim: true, maxlength: 200, default: "" },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
    publicationDate: { type: Date, default: null },
    language: { type: String, trim: true, maxlength: 60, default: "English" },
    categories: { type: [{ type: String, trim: true }], default: [] },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
    status: { type: String, enum: MANIFESTO_STATUSES, default: "DRAFT" },
    publishedAt: { type: Date, default: null },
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

partyManifestoSchema.index({ slug: 1 }, { unique: true });
partyManifestoSchema.index(
  { politicalParty: 1, election: 1, manifestoVersion: 1 },
  {
    unique: true,
    name: "unique_party_election_manifesto_version",
    collation: { locale: "en", strength: 2 },
  }
);
partyManifestoSchema.index({
  isActive: 1,
  status: 1,
  verificationStatus: 1,
  electionYear: -1,
  politicalParty: 1,
});
partyManifestoSchema.index(
  { title: "text", summary: "text", description: "text" },
  { name: "party_manifesto_search_idx" }
);

const PartyManifesto =
  mongoose.models.PartyManifesto || mongoose.model("PartyManifesto", partyManifestoSchema);

export default PartyManifesto;

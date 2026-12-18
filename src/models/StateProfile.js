import mongoose from "mongoose";

export const AUDIT_VERIFICATION_STATUSES = Object.freeze([
  "VERIFIED",
  "HISTORICAL",
  "ESTIMATE",
  "UNAVAILABLE",
  "NEEDS REVIEW",
]);

const sourcedMetricSchema = new mongoose.Schema(
  {
    indicatorKey: { type: String, required: true, trim: true },
    indicatorName: { type: String, required: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    displayValue: { type: String, trim: true, default: "" },
    unit: { type: String, trim: true, default: "" },
    dataYear: { type: String, trim: true, default: "" },
    dataType: { type: String, trim: true, default: "" },
    peerGroup: { type: String, trim: true, default: "" },
    peerRank: { type: Number, default: null },
    sourceName: { type: String, trim: true, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    publicationDate: { type: String, trim: true, default: "" },
    lastVerifiedAt: { type: String, trim: true, default: "2026-12-18" },
    methodology: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: AUDIT_VERIFICATION_STATUSES,
      default: "UNAVAILABLE",
    },
    notes: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const historicalRecordSchema = new mongoose.Schema(
  {
    indicatorKey: { type: String, required: true, trim: true },
    indicatorName: { type: String, trim: true, default: "" },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    unit: { type: String, trim: true, default: "" },
    dataYear: { type: String, trim: true, default: "" },
    dataType: { type: String, trim: true, default: "" },
    sourceName: { type: String, trim: true, default: "" },
    sourceUrl: { type: String, trim: true, default: "" },
    status: { type: String, enum: AUDIT_VERIFICATION_STATUSES, default: "HISTORICAL" },
    notes: { type: String, trim: true, default: "" },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const stateProfileSchema = new mongoose.Schema(
  {
    stateId: { type: String, required: true, uppercase: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    stateName: { type: String, required: true, trim: true },
    jurisdictionType: {
      type: String,
      enum: ["STATE", "UNION_TERRITORY"],
      required: true,
    },
    capital: { type: String, required: true, trim: true },
    areaSqKm: { type: Number, min: 0, default: null },
    areaNotes: { type: String, trim: true, default: "" },
    hasLegislature: { type: Boolean, required: true },
    lokSabhaSeats: { type: Number, min: 0, required: true },
    assemblySeats: { type: Number, min: 0, default: null },
    governance: {
      chiefMinister: { type: String, trim: true, default: null },
      cmStatus: {
        type: String,
        enum: ["IN_OFFICE", "NO_LEGISLATIVE_ASSEMBLY", "VACANT"],
        required: true,
      },
      party: { type: String, trim: true, default: null },
      assumedOffice: { type: String, trim: true, default: "" },
      executiveHeadTitle: {
        type: String,
        enum: ["Governor", "Lieutenant Governor", "Administrator"],
        required: true,
      },
      executiveHeadName: { type: String, required: true, trim: true },
      executiveHeadAssumed: { type: String, trim: true, default: "" },
      sourceName: { type: String, required: true, trim: true },
      sourceUrl: { type: String, required: true, trim: true },
      lastVerifiedAt: { type: String, required: true, trim: true },
      verificationStatus: {
        type: String,
        enum: AUDIT_VERIFICATION_STATUSES,
        default: "VERIFIED",
      },
      auditNotes: { type: String, trim: true, default: "" },
    },
    populationCensus2011: { type: sourcedMetricSchema, required: true },
    populationProjection2026: { type: sourcedMetricSchema, required: true },
    healthcareNitiRound4: { type: sourcedMetricSchema, required: true },
    healthcareImrSrs2021: { type: sourcedMetricSchema, required: true },
    healthcareMmr: { type: sourcedMetricSchema, required: true },
    healthcareInstitutionalBirths: { type: sourcedMetricSchema, required: true },
    healthcareImmunization: { type: sourcedMetricSchema, required: true },
    economyGsdp2023_24: { type: sourcedMetricSchema, required: true },
    literacyPlfs2023_24: { type: sourcedMetricSchema, required: true },
    historicalObservations: { type: [historicalRecordSchema], default: [] },
    auditCorrections: { type: [String], default: [] },
    lastVerifiedAt: { type: String, default: "2026-12-18" },
  },
  { timestamps: true }
);

stateProfileSchema.index({ stateId: 1 }, { unique: true });
stateProfileSchema.index({ slug: 1 }, { unique: true });
stateProfileSchema.index({ jurisdictionType: 1, stateName: 1 });

const StateProfile =
  mongoose.models.StateProfile || mongoose.model("StateProfile", stateProfileSchema);

export default StateProfile;

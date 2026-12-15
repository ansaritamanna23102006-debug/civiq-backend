import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const WINNING_STATUSES = Object.freeze([
  "WON",
  "RUNNER_UP",
  "LOST",
  "UNCONTESTED",
  "UNKNOWN",
]);

const electionResultSchema = new mongoose.Schema(
  {
    election: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Election",
      required: [true, "Election reference is required"],
    },
    constituency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Constituency",
      required: [true, "Constituency reference is required"],
    },
    candidateName: {
      type: String,
      required: [true, "candidateName is required"],
      trim: true,
      maxlength: [140, "candidateName must not exceed 140 characters"],
    },
    politician: { type: mongoose.Schema.Types.ObjectId, ref: "PoliticianProfile", default: null },
    politicalParty: { type: mongoose.Schema.Types.ObjectId, ref: "PoliticalParty", default: null },
    partyNameSnapshot: {
      type: String,
      required: [true, "partyNameSnapshot is required"],
      trim: true,
      maxlength: [160, "partyNameSnapshot must not exceed 160 characters"],
    },
    seatNumber: { type: Number, min: [1, "seatNumber must be at least 1"], default: null },
    electoralUnit: { type: String, trim: true, maxlength: 120, default: "" },
    totalVotes: { type: Number, required: true, min: [0, "totalVotes cannot be negative"] },
    voteShare: { type: Number, min: 0, max: 100, default: null },
    position: { type: Number, required: true, min: [1, "position must be at least 1"] },
    winningStatus: { type: String, enum: WINNING_STATUSES, default: "UNKNOWN" },
    marginOfVictory: { type: Number, min: 0, default: null },
    totalValidVotes: { type: Number, min: 0, default: null },
    resultDeclarationDate: { type: Date, default: null },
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

electionResultSchema.index(
  { election: 1, constituency: 1, candidateName: 1 },
  {
    unique: true,
    name: "unique_election_constituency_candidate",
    collation: { locale: "en", strength: 2 },
  }
);
electionResultSchema.index(
  { election: 1, constituency: 1, seatNumber: 1 },
  {
    unique: true,
    name: "unique_seat_winner_per_election_constituency",
    partialFilterExpression: { position: 1, seatNumber: { $gt: 0 } },
  }
);
electionResultSchema.index({ verificationStatus: 1, election: 1, constituency: 1, position: 1 });
electionResultSchema.index({ politicalParty: 1, verificationStatus: 1 });

const ElectionResult =
  mongoose.models.ElectionResult || mongoose.model("ElectionResult", electionResultSchema);

export default ElectionResult;

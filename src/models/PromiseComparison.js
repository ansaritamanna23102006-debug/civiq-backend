import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";
import { PROMISE_CATEGORIES } from "./ManifestoPromise.js";

const promiseComparisonSchema = new mongoose.Schema(
  {
    topicTitle: {
      type: String,
      required: [true, "topicTitle is required"],
      trim: true,
      minlength: [5, "topicTitle must be at least 5 characters"],
      maxlength: [200, "topicTitle must not exceed 200 characters"],
    },
    category: { type: String, enum: PROMISE_CATEGORIES, required: true },
    electionYear: { type: Number, default: null },
    promises: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "ManifestoPromise" }],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2,
        message: "A comparison mapping must link at least 2 promises",
      },
      required: true,
    },
    methodology: {
      type: String,
      required: [true, "Equivalence comparison methodology is required"],
      trim: true,
      maxlength: [1000, "methodology must not exceed 1000 characters"],
    },
    notes: { type: String, trim: true, maxlength: 1200, default: "" },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: { type: String, required: [true, "sourceUrl is required"], trim: true },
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

promiseComparisonSchema.index({ category: 1, verificationStatus: 1, isActive: 1 });

const PromiseComparison =
  mongoose.models.PromiseComparison || mongoose.model("PromiseComparison", promiseComparisonSchema);

export default PromiseComparison;

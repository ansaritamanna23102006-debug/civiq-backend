import mongoose from "mongoose";
import {
  GEOGRAPHY_LEVELS,
  OBSERVATION_VERIFICATION_STATUSES,
  PERIOD_TYPES,
} from "./Indicator.js";

const indicatorObservationSchema = new mongoose.Schema(
  {
    indicator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Indicator",
      required: [true, "Indicator reference is required"],
    },
    dataSource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DataSource",
      default: null,
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      trim: true,
    },
    value: {
      type: Number,
      required: [true, "Observation value is required"],
    },
    previousValue: {
      type: Number,
      default: null,
    },
    changeValue: {
      type: Number,
      default: null,
    },
    changePercentage: {
      type: Number,
      default: null,
    },
    isCalculatedChange: {
      type: Boolean,
      default: false,
    },
    geographyLevel: {
      type: String,
      enum: GEOGRAPHY_LEVELS,
      default: "NATIONAL",
    },
    country: {
      type: String,
      trim: true,
      default: "India",
    },
    state: {
      type: String,
      trim: true,
      default: "",
    },
    stateCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    reportingYear: {
      type: Number,
      required: [true, "reportingYear is required"],
    },
    periodType: {
      type: String,
      enum: PERIOD_TYPES,
      required: [true, "periodType is required"],
    },
    periodLabel: {
      type: String,
      required: [true, "periodLabel is required"],
      trim: true,
      maxlength: [60, "periodLabel must not exceed 60 characters"],
    },
    periodStart: {
      type: Date,
      required: [true, "periodStart is required"],
    },
    periodEnd: {
      type: Date,
      required: [true, "periodEnd is required"],
    },
    sourceName: {
      type: String,
      required: [true, "sourceName is required"],
      trim: true,
      maxlength: [120, "sourceName must not exceed 120 characters"],
    },
    sourceUrl: {
      type: String,
      required: [true, "sourceUrl is required"],
      trim: true,
    },
    sourceOrganization: {
      type: String,
      trim: true,
      maxlength: [140, "sourceOrganization must not exceed 140 characters"],
      default: "",
    },
    sourcePublishedAt: {
      type: Date,
      default: null,
    },
    dataCollectedAt: {
      type: Date,
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUSES,
      default: "UNVERIFIED",
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

indicatorObservationSchema.index(
  {
    indicator: 1,
    geographyLevel: 1,
    stateCode: 1,
    reportingYear: 1,
    periodType: 1,
    periodLabel: 1,
  },
  { unique: true, name: "unique_indicator_geo_period" }
);

indicatorObservationSchema.index({
  indicator: 1,
  verificationStatus: 1,
  geographyLevel: 1,
  reportingYear: -1,
  periodEnd: -1,
});
indicatorObservationSchema.index({
  geographyLevel: 1,
  stateCode: 1,
  verificationStatus: 1,
  reportingYear: -1,
});
indicatorObservationSchema.index({ verificationStatus: 1, updatedAt: -1 });
indicatorObservationSchema.index({ dataSource: 1 });

const IndicatorObservation =
  mongoose.models.IndicatorObservation ||
  mongoose.model("IndicatorObservation", indicatorObservationSchema);

export default IndicatorObservation;

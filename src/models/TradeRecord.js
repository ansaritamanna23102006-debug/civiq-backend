import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES, PERIOD_TYPES } from "./Indicator.js";

export const TRADE_TYPES = Object.freeze(["EXPORT", "IMPORT"]);
export const TRADE_CATEGORIES = Object.freeze(["MERCHANDISE", "SERVICES", "OTHER"]);

const tradeRecordSchema = new mongoose.Schema(
  {
    tradeType: {
      type: String,
      enum: TRADE_TYPES,
      required: [true, "tradeType is required"],
    },
    tradeCategory: {
      type: String,
      enum: TRADE_CATEGORIES,
      required: [true, "tradeCategory is required"],
    },
    partnerCountry: {
      type: String,
      required: [true, "partnerCountry is required"],
      trim: true,
      maxlength: [100, "partnerCountry must not exceed 100 characters"],
    },
    productCategory: {
      type: String,
      required: [true, "productCategory is required"],
      trim: true,
      maxlength: [140, "productCategory must not exceed 140 characters"],
    },
    value: {
      type: Number,
      required: [true, "Trade value is required"],
      min: [0, "Trade value cannot be negative"],
    },
    currency: {
      type: String,
      required: [true, "Currency is required"],
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 3,
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      trim: true,
      maxlength: [60, "Unit must not exceed 60 characters"],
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
    periodStart: { type: Date, required: [true, "periodStart is required"] },
    periodEnd: { type: Date, required: [true, "periodEnd is required"] },
    dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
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

tradeRecordSchema.index(
  {
    tradeType: 1,
    tradeCategory: 1,
    partnerCountry: 1,
    productCategory: 1,
    reportingYear: 1,
    periodType: 1,
    periodLabel: 1,
  },
  {
    unique: true,
    name: "unique_trade_partner_product_period",
    collation: { locale: "en", strength: 2 },
  }
);
tradeRecordSchema.index({
  verificationStatus: 1,
  tradeType: 1,
  reportingYear: -1,
  partnerCountry: 1,
});
tradeRecordSchema.index({ verificationStatus: 1, tradeCategory: 1, currency: 1, unit: 1 });

const TradeRecord = mongoose.models.TradeRecord || mongoose.model("TradeRecord", tradeRecordSchema);

export default TradeRecord;

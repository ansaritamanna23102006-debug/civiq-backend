import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "./Indicator.js";

export const BUSINESS_TYPES = Object.freeze([
  "STARTUP",
  "COMPANY",
  "MSME",
  "PUBLIC_ENTERPRISE",
  "OTHER",
]);

const businessProfileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Business name is required"],
      trim: true,
      minlength: [2, "Business name must be at least 2 characters"],
      maxlength: [140, "Business name must not exceed 140 characters"],
    },
    slug: {
      type: String,
      required: [true, "Business slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Business description is required"],
      trim: true,
      maxlength: [600, "Description must not exceed 600 characters"],
    },
    overview: { type: String, trim: true, default: "" },
    businessType: {
      type: String,
      enum: BUSINESS_TYPES,
      default: "COMPANY",
    },
    industrySector: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "IndustrySector",
      required: [true, "industrySector reference is required"],
    },
    headquarters: { type: String, trim: true, maxlength: [120, "Headquarters too long"], default: "" },
    foundedYear: { type: Number, default: null },
    website: { type: String, trim: true, default: "" },
    officialSourceUrl: { type: String, trim: true, default: "" },
    operatingRegions: { type: [{ type: String, trim: true }], default: [] },
    businessModel: { type: String, trim: true, default: "" },
    productsAndServices: { type: [{ type: String, trim: true }], default: [] },
    keyDevelopments: { type: [{ type: String, trim: true }], default: [] },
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
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

businessProfileSchema.index({ slug: 1 }, { unique: true });
businessProfileSchema.index({ isActive: 1, verificationStatus: 1, isFeatured: 1 });
businessProfileSchema.index({ industrySector: 1, businessType: 1, verificationStatus: 1 });
businessProfileSchema.index(
  { name: "text", description: "text", overview: "text", headquarters: "text" },
  { name: "business_profile_search_idx" }
);

const BusinessProfile =
  mongoose.models.BusinessProfile || mongoose.model("BusinessProfile", businessProfileSchema);

export default BusinessProfile;

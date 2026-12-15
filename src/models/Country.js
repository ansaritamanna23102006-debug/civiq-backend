import mongoose from "mongoose";

const countrySchema = new mongoose.Schema(
  {
    countryCode: {
      type: String,
      required: [true, "ISO alpha-3 countryCode is required"],
      uppercase: true,
      trim: true,
      match: [/^[A-Z]{3}$/, "countryCode must be a 3-letter uppercase ISO code"],
    },
    name: {
      type: String,
      required: [true, "Country name is required"],
      trim: true,
      maxlength: [120, "Country name must not exceed 120 characters"],
    },
    officialName: { type: String, trim: true, maxlength: 180, default: "" },
    region: { type: String, trim: true, maxlength: 80, default: "" },
    capital: { type: String, trim: true, maxlength: 100, default: "" },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

countrySchema.index({ countryCode: 1 }, { unique: true });
countrySchema.index({ isActive: 1, name: 1 });

const Country = mongoose.models.Country || mongoose.model("Country", countrySchema);

export default Country;

import mongoose from "mongoose";

export const DATA_SOURCE_TYPES = Object.freeze([
  "GOVERNMENT",
  "INTERNATIONAL_ORGANIZATION",
  "RESEARCH_INSTITUTION",
  "OTHER",
]);

export const DEFAULT_DATA_SOURCES = [
  {
    name: "MoSPI Statistical Releases",
    organization: "Ministry of Statistics and Programme Implementation (MoSPI)",
    description: "Official national accounts, CPI, and macroeconomic statistical releases.",
    website: "https://www.mospi.gov.in",
    sourceType: "GOVERNMENT",
    country: "India",
  },
  {
    name: "RBI Database on Indian Economy",
    organization: "Reserve Bank of India (RBI)",
    description: "Monetary, banking, balance of payments, and macroeconomic time series.",
    website: "https://dbie.rbi.org.in",
    sourceType: "GOVERNMENT",
    country: "India",
  },
  {
    name: "NITI Aayog Reports & Indices",
    organization: "NITI Aayog",
    description: "Multidimensional poverty, SDG India Index, and state development reports.",
    website: "https://www.niti.gov.in",
    sourceType: "GOVERNMENT",
    country: "India",
  },
  {
    name: "Census of India",
    organization: "Office of the Registrar General & Census Commissioner, India",
    description: "Decennial demographic, literacy, and population statistics.",
    website: "https://censusindia.gov.in",
    sourceType: "GOVERNMENT",
    country: "India",
  },
  {
    name: "World Bank Open Data",
    organization: "World Bank",
    description: "Comparative global and national development indicators.",
    website: "https://data.worldbank.org",
    sourceType: "INTERNATIONAL_ORGANIZATION",
    country: "International",
  },
];

const dataSourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Data source name is required"],
      trim: true,
      minlength: [2, "Data source name must be at least 2 characters"],
      maxlength: [120, "Data source name must not exceed 120 characters"],
    },
    organization: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      minlength: [2, "Organization name must be at least 2 characters"],
      maxlength: [140, "Organization name must not exceed 140 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description must not exceed 500 characters"],
      default: "",
    },
    website: {
      type: String,
      required: [true, "Website URL is required"],
      trim: true,
    },
    sourceType: {
      type: String,
      enum: DATA_SOURCE_TYPES,
      default: "GOVERNMENT",
    },
    country: {
      type: String,
      trim: true,
      maxlength: [80, "Country must not exceed 80 characters"],
      default: "India",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    reliabilityNotes: {
      type: String,
      trim: true,
      maxlength: [500, "Reliability notes must not exceed 500 characters"],
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

dataSourceSchema.index({ name: 1, organization: 1 }, { unique: true });
dataSourceSchema.index({ isActive: 1, sourceType: 1 });

const DataSource = mongoose.models.DataSource || mongoose.model("DataSource", dataSourceSchema);

export default DataSource;

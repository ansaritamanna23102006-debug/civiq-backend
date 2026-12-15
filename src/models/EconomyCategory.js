import mongoose from "mongoose";

export const DEFAULT_ECONOMY_CATEGORIES = [
  {
    name: "GDP & Economic Growth",
    slug: "gdp-economic-growth",
    description: "Nominal and real GDP, sectoral growth, and per-capita output.",
    icon: "trending-up",
  },
  {
    name: "Inflation & Cost of Living",
    slug: "inflation-cost-of-living",
    description: "CPI, WPI, retail inflation, and food price dynamics.",
    icon: "percent",
  },
  {
    name: "Banking & Finance",
    slug: "banking-finance",
    description: "Monetary policy rates, credit growth, deposits, and financial stability.",
    icon: "landmark",
  },
  {
    name: "Imports & Exports",
    slug: "imports-exports",
    description: "Merchandise and services trade flows and trade balance.",
    icon: "arrow-left-right",
  },
  {
    name: "Government Budget",
    slug: "government-budget",
    description: "Union budget allocations, fiscal deficit, and capital expenditure.",
    icon: "file-spreadsheet",
  },
  {
    name: "Taxation & Revenue",
    slug: "taxation-revenue",
    description: "Direct taxes, GST collections, and non-tax public revenue.",
    icon: "receipt",
  },
  {
    name: "Industry & Manufacturing",
    slug: "industry-manufacturing",
    description: "Industrial production, PMI trends, and manufacturing output.",
    icon: "factory",
  },
  {
    name: "Employment & Labour",
    slug: "employment-labour",
    description: "Labour force participation, employment trends, and formal payroll.",
    icon: "briefcase",
  },
  {
    name: "Business & Startups",
    slug: "business-startups",
    description: "Registered enterprises, MSMEs, and verified startup ecosystem profiles.",
    icon: "building-2",
  },
  {
    name: "Foreign Investment",
    slug: "foreign-investment",
    description: "Foreign direct investment and cross-border capital flows.",
    icon: "globe",
  },
  {
    name: "Infrastructure Investment",
    slug: "infrastructure-investment",
    description: "Public-private capital formation in transport, power, and logistics.",
    icon: "hard-hat",
  },
  {
    name: "International Trade",
    slug: "international-trade",
    description: "Bilateral trade partnerships, agreements, and global value chains.",
    icon: "ship",
  },
];

const economyCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Economy category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [80, "Category name must not exceed 80 characters"],
    },
    slug: {
      type: String,
      required: [true, "Economy category slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, "Description must not exceed 300 characters"],
      default: "",
    },
    icon: {
      type: String,
      trim: true,
      maxlength: [50, "Icon must not exceed 50 characters"],
      default: "trending-up",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

economyCategorySchema.index({ slug: 1 }, { unique: true });
economyCategorySchema.index({ isActive: 1, name: 1 });

const EconomyCategory =
  mongoose.models.EconomyCategory || mongoose.model("EconomyCategory", economyCategorySchema);

export default EconomyCategory;

import mongoose from "mongoose";

export const DEFAULT_INDICATOR_CATEGORIES = [
  {
    name: "Population & Demographics",
    slug: "population-demographics",
    description: "Population size, age structure, urbanization, and demographic indicators.",
    icon: "users",
  },
  {
    name: "Economy & GDP",
    slug: "economy-gdp",
    description: "GDP, inflation, fiscal deficit, forex reserves, and macroeconomic output.",
    icon: "trending-up",
  },
  {
    name: "Employment & Labour",
    slug: "employment-labour",
    description: "Labour force participation, unemployment, and formal employment metrics.",
    icon: "briefcase",
  },
  {
    name: "Education",
    slug: "education",
    description: "Literacy rates, school enrolment, higher education, and learning outcomes.",
    icon: "book-open",
  },
  {
    name: "Healthcare",
    slug: "healthcare",
    description: "Life expectancy, maternal/infant health, immunization, and health infrastructure.",
    icon: "heart-pulse",
  },
  {
    name: "Infrastructure",
    slug: "infrastructure",
    description: "Highways, railways, ports, digital connectivity, and urban transport.",
    icon: "building-2",
  },
  {
    name: "Agriculture",
    slug: "agriculture",
    description: "Foodgrain production, irrigation coverage, and agricultural productivity.",
    icon: "sprout",
  },
  {
    name: "Environment & Climate",
    slug: "environment-climate",
    description: "Forest cover, emissions intensity, air quality, and climate resilience.",
    icon: "leaf",
  },
  {
    name: "Energy",
    slug: "energy",
    description: "Installed power capacity, renewable generation, and energy access.",
    icon: "zap",
  },
  {
    name: "Technology & Innovation",
    slug: "technology-innovation",
    description: "Digital public infrastructure, R&D expenditure, patents, and broadband reach.",
    icon: "cpu",
  },
  {
    name: "Social Development",
    slug: "social-development",
    description: "Poverty reduction, sanitation, housing, and financial inclusion.",
    icon: "shield-check",
  },
  {
    name: "International Position",
    slug: "international-position",
    description: "Trade share, global indices, and comparative international benchmarks.",
    icon: "globe",
  },
];

const indicatorCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Indicator category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [80, "Category name must not exceed 80 characters"],
    },
    slug: {
      type: String,
      required: [true, "Indicator category slug is required"],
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
      default: "bar-chart-2",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

indicatorCategorySchema.index({ slug: 1 }, { unique: true });
indicatorCategorySchema.index({ isActive: 1, name: 1 });

const IndicatorCategory =
  mongoose.models.IndicatorCategory ||
  mongoose.model("IndicatorCategory", indicatorCategorySchema);

export default IndicatorCategory;

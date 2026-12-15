import mongoose from "mongoose";

export const DEFAULT_RANKING_CATEGORIES = Object.freeze([
  {
    name: "Economy",
    slug: "economy",
    description: "Macroeconomic output, competitiveness, and fiscal indicators.",
    icon: "trending-up",
    displayOrder: 1,
  },
  {
    name: "Education",
    slug: "education",
    description: "Literacy, enrolment, learning outcomes, and higher education.",
    icon: "book-open",
    displayOrder: 2,
  },
  {
    name: "Healthcare",
    slug: "healthcare",
    description: "Public health outcomes, mortality, nutrition, and care capacity.",
    icon: "heart-pulse",
    displayOrder: 3,
  },
  {
    name: "Environment",
    slug: "environment",
    description: "Environmental performance, climate resilience, and sustainability.",
    icon: "leaf",
    displayOrder: 4,
  },
  {
    name: "Technology",
    slug: "technology",
    description: "Digital infrastructure, connectivity, and digital adoption.",
    icon: "cpu",
    displayOrder: 5,
  },
  {
    name: "Agriculture",
    slug: "agriculture",
    description: "Farm output, irrigation coverage, and food sustainability.",
    icon: "sprout",
    displayOrder: 6,
  },
  {
    name: "Infrastructure",
    slug: "infrastructure",
    description: "Transport, power capacity, logistics, and urban infrastructure.",
    icon: "building",
    displayOrder: 7,
  },
  {
    name: "Innovation",
    slug: "innovation",
    description: "R&D expenditure, patents, and global innovation indexes.",
    icon: "lightbulb",
    displayOrder: 8,
  },
  {
    name: "Human Development",
    slug: "human-development",
    description: "Human development, life expectancy, and living standards.",
    icon: "users",
    displayOrder: 9,
  },
  {
    name: "Employment",
    slug: "employment",
    description: "Labour participation, employment, and workforce metrics.",
    icon: "briefcase",
    displayOrder: 10,
  },
]);

const rankingCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Ranking category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [100, "Category name must not exceed 100 characters"],
    },
    slug: {
      type: String,
      required: [true, "Category slug is required"],
      lowercase: true,
      trim: true,
    },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    icon: { type: String, trim: true, maxlength: 60, default: "" },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

rankingCategorySchema.index({ slug: 1 }, { unique: true });
rankingCategorySchema.index(
  { name: 1 },
  { unique: true, name: "unique_ranking_category_name", collation: { locale: "en", strength: 2 } }
);
rankingCategorySchema.index({ isActive: 1, displayOrder: 1, name: 1 });

const RankingCategory =
  mongoose.models.RankingCategory || mongoose.model("RankingCategory", rankingCategorySchema);

export default RankingCategory;

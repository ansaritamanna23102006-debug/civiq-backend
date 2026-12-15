import mongoose from "mongoose";

export const DEFAULT_NEWS_CATEGORIES = [
  {
    name: "National News",
    slug: "national-news",
    description: "Major national developments across India.",
    icon: "landmark",
  },
  {
    name: "International News",
    slug: "international-news",
    description: "Global affairs and India's foreign relations.",
    icon: "globe",
  },
  {
    name: "Business & Economy",
    slug: "business-economy",
    description: "Markets, fiscal policy, trade, and macroeconomic developments.",
    icon: "trending-up",
  },
  {
    name: "Science & Technology",
    slug: "science-technology",
    description: "Digital public infrastructure, AI, semiconductors, and scientific breakthroughs.",
    icon: "cpu",
  },
  {
    name: "Education",
    slug: "education",
    description: "Schools, higher education, skill development, and academic policy.",
    icon: "book-open",
  },
  {
    name: "Healthcare",
    slug: "healthcare",
    description: "Public health programs, medical research, and healthcare access.",
    icon: "heart-pulse",
  },
  {
    name: "Environment & Climate",
    slug: "environment-climate",
    description: "Clean energy, conservation, climate resilience, and ecology.",
    icon: "leaf",
  },
  {
    name: "Agriculture",
    slug: "agriculture",
    description: "Farm policy, irrigation, crop output, and rural livelihoods.",
    icon: "sprout",
  },
  {
    name: "Defence & Security",
    slug: "defence-security",
    description: "National security, defence modernization, and strategic preparedness.",
    icon: "shield",
  },
  {
    name: "Infrastructure",
    slug: "infrastructure",
    description: "Railways, highways, ports, energy grids, and urban transit.",
    icon: "building-2",
  },
  {
    name: "Sports",
    slug: "sports",
    description: "National and international sporting milestones and athletics.",
    icon: "trophy",
  },
  {
    name: "Social Issues",
    slug: "social-issues",
    description: "Welfare, demographics, inclusion, and civic society developments.",
    icon: "users",
  },
  {
    name: "Government Policies & Schemes",
    slug: "government-policies-schemes",
    description: "Central and state legislation, public schemes, and regulatory changes.",
    icon: "file-text",
  },
  {
    name: "Space & Research",
    slug: "space-research",
    description: "ISRO missions, aerospace, and frontier research institutions.",
    icon: "rocket",
  },
];

const newsCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [80, "Category name must not exceed 80 characters"],
    },
    slug: {
      type: String,
      required: [true, "Category slug is required"],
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
      maxlength: [50, "Icon name must not exceed 50 characters"],
      default: "newspaper",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

newsCategorySchema.index({ slug: 1 }, { unique: true });
newsCategorySchema.index({ isActive: 1, name: 1 });

const NewsCategory =
  mongoose.models.NewsCategory || mongoose.model("NewsCategory", newsCategorySchema);

export default NewsCategory;

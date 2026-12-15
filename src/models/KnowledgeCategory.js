import mongoose from "mongoose";

export const DEFAULT_KNOWLEDGE_CATEGORIES = Object.freeze([
  {
    name: "Constitution",
    slug: "constitution",
    description: "Preamble, Parts, Articles, Schedules, and constitutional framework of India",
    icon: "scale",
    displayOrder: 1,
  },
  {
    name: "Indian History",
    slug: "indian-history",
    description: "Ancient, medieval, modern, freedom movement, and post-independence history",
    icon: "landmark",
    displayOrder: 2,
  },
  {
    name: "Government Structure",
    slug: "government-structure",
    description: "Union executive, states, federalism, and public administration structures",
    icon: "building",
    displayOrder: 3,
  },
  {
    name: "Parliament",
    slug: "parliament",
    description: "Lok Sabha, Rajya Sabha, legislative process, and parliamentary committees",
    icon: "pillars",
    displayOrder: 4,
  },
  {
    name: "Judiciary",
    slug: "judiciary",
    description: "Supreme Court, High Courts, district courts, and judicial review mechanisms",
    icon: "gavel",
    displayOrder: 5,
  },
  {
    name: "Fundamental Rights",
    slug: "fundamental-rights",
    description: "Part III constitutional rights and constitutional remedies",
    icon: "shield",
    displayOrder: 6,
  },
  {
    name: "Fundamental Duties",
    slug: "fundamental-duties",
    description: "Part IVA duties of Indian citizens introduced by the 42nd Amendment",
    icon: "list-check",
    displayOrder: 7,
  },
  {
    name: "Directive Principles",
    slug: "directive-principles",
    description: "Part IV Directive Principles of State Policy guiding governance",
    icon: "compass",
    displayOrder: 8,
  },
  {
    name: "Indian Economy",
    slug: "indian-economy",
    description: "Fiscal policy, monetary system, budgeting, trade, and economic structure",
    icon: "trending-up",
    displayOrder: 9,
  },
  {
    name: "Geography",
    slug: "geography",
    description: "Physical geography, states, Union Territories, rivers, and climate of India",
    icon: "map",
    displayOrder: 10,
  },
  {
    name: "National Institutions",
    slug: "national-institutions",
    description: "Constitutional, statutory, regulatory, and public bodies of India",
    icon: "university",
    displayOrder: 11,
  },
  {
    name: "Government Schemes",
    slug: "government-schemes",
    description: "Explainers on major central and state public welfare programmes",
    icon: "layers",
    displayOrder: 12,
  },
  {
    name: "Important Laws",
    slug: "important-laws",
    description: "Key statutes, codes, and statutory frameworks governing citizens",
    icon: "book",
    displayOrder: 13,
  },
  {
    name: "Science and Technology",
    slug: "science-and-technology",
    description: "Foundational concepts in space, digital public infrastructure, and R&D",
    icon: "cpu",
    displayOrder: 14,
  },
  {
    name: "Civics and Democracy",
    slug: "civics-and-democracy",
    description: "Electoral systems, local self-governance, Panchayati Raj, and civic rights",
    icon: "users",
    displayOrder: 15,
  },
]);

const knowledgeCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Knowledge category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [100, "Category name must not exceed 100 characters"],
    },
    slug: {
      type: String,
      required: [true, "Knowledge category slug is required"],
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description must not exceed 500 characters"],
      default: "",
    },
    parentCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeCategory",
      default: null,
    },
    displayOrder: { type: Number, default: 0, min: 0 },
    icon: { type: String, trim: true, maxlength: 80, default: "" },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

knowledgeCategorySchema.index({ slug: 1 }, { unique: true });
knowledgeCategorySchema.index({ parentCategory: 1, isActive: 1, displayOrder: 1 });

const KnowledgeCategory =
  mongoose.models.KnowledgeCategory ||
  mongoose.model("KnowledgeCategory", knowledgeCategorySchema);

export default KnowledgeCategory;

import mongoose from "mongoose";
import { OBSERVATION_VERIFICATION_STATUSES } from "../models/Indicator.js";
import { NEWS_STATUSES } from "./statusConstants.js";

const additionalSourceSchema = new mongoose.Schema(
  {
    sourceName: {
      type: String,
      required: [true, "Source name is required"],
      trim: true,
      maxlength: [120, "Source name must not exceed 120 characters"],
    },
    sourceUrl: {
      type: String,
      required: [true, "Source URL is required"],
      trim: true,
    },
  },
  { _id: false }
);

export function buildDomainCategorySchema(label) {
  const schema = new mongoose.Schema(
    {
      name: {
        type: String,
        required: [`${label} category name is required`],
        trim: true,
        minlength: [2, "Category name must be at least 2 characters"],
        maxlength: [100, "Category name must not exceed 100 characters"],
      },
      slug: {
        type: String,
        required: [true, `${label} category slug is required`],
        lowercase: true,
        trim: true,
      },
      description: {
        type: String,
        trim: true,
        maxlength: [500, "Description must not exceed 500 characters"],
        default: "",
      },
      icon: {
        type: String,
        trim: true,
        maxlength: [60, "Icon name must not exceed 60 characters"],
        default: "folder",
      },
      displayOrder: { type: Number, default: 0 },
      isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
  );

  schema.index({ slug: 1 }, { unique: true });
  schema.index({ isActive: 1, displayOrder: 1, name: 1 });
  return schema;
}

export function buildDomainInstitutionSchema({
  label,
  categoryModel,
  institutionTypes,
  ownershipTypes,
  extraFields = {},
}) {
  const schema = new mongoose.Schema(
    {
      name: {
        type: String,
        required: [true, `${label} institution name is required`],
        trim: true,
        minlength: [2, "Institution name must be at least 2 characters"],
        maxlength: [160, "Institution name must not exceed 160 characters"],
      },
      slug: {
        type: String,
        required: [true, "Institution slug is required"],
        lowercase: true,
        trim: true,
      },
      institutionType: {
        type: String,
        enum: institutionTypes,
        default: "OTHER",
      },
      description: {
        type: String,
        required: [true, "Institution description is required"],
        trim: true,
        maxlength: [1200, "Description must not exceed 1200 characters"],
      },
      category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: categoryModel,
        required: [true, "Category reference is required"],
      },
      state: { type: String, trim: true, maxlength: [80, "State too long"], default: "" },
      city: { type: String, trim: true, maxlength: [80, "City too long"], default: "" },
      address: { type: String, trim: true, maxlength: [300, "Address too long"], default: "" },
      website: { type: String, trim: true, default: "" },
      officialSourceUrl: { type: String, trim: true, default: "" },
      establishedYear: { type: Number, default: null },
      ownershipType: {
        type: String,
        enum: ownershipTypes,
        default: "OTHER",
      },
      ...extraFields,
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
      dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
      verificationStatus: {
        type: String,
        enum: OBSERVATION_VERIFICATION_STATUSES,
        default: "UNVERIFIED",
      },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      verifiedAt: { type: Date, default: null },
      isActive: { type: Boolean, default: true },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: true }
  );

  schema.index({ slug: 1 }, { unique: true });
  schema.index(
    { name: 1, state: 1, city: 1 },
    { unique: true, name: `unique_${label.toLowerCase()}_inst_loc`, collation: { locale: "en", strength: 2 } }
  );
  schema.index({ isActive: 1, verificationStatus: 1, state: 1, institutionType: 1 });
  schema.index({ category: 1, verificationStatus: 1 });
  schema.index(
    { name: "text", description: "text", state: "text", city: "text" },
    { name: `${label.toLowerCase()}_inst_search_idx` }
  );
  return schema;
}

export function buildDomainInitiativeSchema({
  label,
  categoryModel,
  initiativeTypes,
  statuses,
  extraFields = {},
}) {
  const schema = new mongoose.Schema(
    {
      title: {
        type: String,
        required: [true, "Initiative title is required"],
        trim: true,
        minlength: [3, "Initiative title must be at least 3 characters"],
        maxlength: [200, "Initiative title must not exceed 200 characters"],
      },
      slug: {
        type: String,
        required: [true, "Initiative slug is required"],
        lowercase: true,
        trim: true,
      },
      description: {
        type: String,
        required: [true, "Initiative description is required"],
        trim: true,
        maxlength: [600, "Description must not exceed 600 characters"],
      },
      detailedDescription: { type: String, trim: true, default: "" },
      category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: categoryModel,
        required: [true, "Category reference is required"],
      },
      initiativeType: {
        type: String,
        enum: initiativeTypes,
        default: "OTHER",
      },
      implementingOrganization: {
        type: String,
        trim: true,
        maxlength: [160, "implementingOrganization too long"],
        default: "",
      },
      launchDate: { type: Date, default: null },
      endDate: { type: Date, default: null },
      objectives: { type: [{ type: String, trim: true }], default: [] },
      outcomes: { type: [{ type: String, trim: true }], default: [] },
      ...extraFields,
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
      additionalSources: { type: [additionalSourceSchema], default: [] },
      dataSource: { type: mongoose.Schema.Types.ObjectId, ref: "DataSource", default: null },
      status: {
        type: String,
        enum: statuses,
        default: "ANNOUNCED",
      },
      verificationStatus: {
        type: String,
        enum: OBSERVATION_VERIFICATION_STATUSES,
        default: "UNVERIFIED",
      },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      verifiedAt: { type: Date, default: null },
      isFeatured: { type: Boolean, default: false },
      isActive: { type: Boolean, default: true },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: true }
  );

  schema.index({ slug: 1 }, { unique: true });
  schema.index({ isActive: 1, verificationStatus: 1, isFeatured: 1, launchDate: -1 });
  schema.index({ category: 1, initiativeType: 1, status: 1, verificationStatus: 1 });
  schema.index(
    { title: "text", description: "text", detailedDescription: "text" },
    { name: `${label.toLowerCase()}_init_search_idx` }
  );
  return schema;
}

export function buildDomainReportSchema({
  label,
  categoryModel,
  reportTypes,
  institutionModel = null,
  initiativeModel,
  extraFields = {},
}) {
  const schemaObj = {
    title: {
      type: String,
      required: [true, "Report title is required"],
      trim: true,
      minlength: [5, "Title must be at least 5 characters"],
      maxlength: [200, "Title must not exceed 200 characters"],
    },
    slug: {
      type: String,
      required: [true, "Report slug is required"],
      lowercase: true,
      trim: true,
    },
    summary: {
      type: String,
      required: [true, "Report summary is required"],
      trim: true,
      maxlength: [600, "Summary must not exceed 600 characters"],
    },
    content: {
      type: String,
      required: [true, "Report content is required"],
      trim: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: categoryModel,
      required: [true, "Category reference is required"],
    },
    reportType: {
      type: String,
      enum: reportTypes,
      default: reportTypes[0],
    },
    keyFindings: { type: [{ type: String, trim: true }], default: [] },
    background: { type: String, trim: true, default: "" },
    importance: { type: String, trim: true, default: "" },
    challenges: { type: [{ type: String, trim: true }], default: [] },
    ...extraFields,
    relatedInitiatives: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: initiativeModel }],
      default: [],
    },
    relatedIndicators: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
    sources: { type: [additionalSourceSchema], default: [] },
    status: {
      type: String,
      enum: Object.values(NEWS_STATUSES),
      default: NEWS_STATUSES.DRAFT,
    },
    publishedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  };

  if (institutionModel) {
    schemaObj.relatedInstitutions = {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: institutionModel }],
      default: [],
    };
  }

  const schema = new mongoose.Schema(schemaObj, { timestamps: true });
  schema.index({ slug: 1 }, { unique: true });
  schema.index({ status: 1, publishedAt: -1 });
  schema.index({ category: 1, status: 1, reportType: 1 });
  schema.index(
    { title: "text", summary: "text", content: "text" },
    { name: `${label.toLowerCase()}_report_search_idx` }
  );
  return schema;
}

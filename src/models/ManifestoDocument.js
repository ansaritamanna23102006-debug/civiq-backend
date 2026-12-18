import mongoose from "mongoose";

const manifestoSectionSchema = new mongoose.Schema(
  {
    page: { type: Number, required: true },
    excerpt: { type: String, required: true },
  },
  { _id: false }
);

const manifestoDocumentSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    sourceFilename: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    party: { type: String, required: true, trim: true },
    partyAbbreviation: { type: String, required: true, trim: true },
    electionYear: { type: Number, required: true, index: true },
    electionType: { type: String, required: true, trim: true, index: true },
    state: { type: String, default: "National", trim: true },
    language: { type: String, default: "English", trim: true },
    pageCount: { type: Number, default: 0 },
    fileSizeMb: { type: Number, default: 0 },
    extractionType: {
      type: String,
      enum: ["FULL_TEXT_EXTRACTED", "SCANNED_COVER_INDEXED"],
      default: "FULL_TEXT_EXTRACTED",
    },
    extractedPagesCount: { type: Number, default: 0 },
    keyThemes: { type: [String], default: [] },
    summary: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    sections: { type: [manifestoSectionSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

manifestoDocumentSchema.index(
  {
    title: "text",
    party: "text",
    partyAbbreviation: "text",
    summary: "text",
    highlights: "text",
  },
  {
    name: "manifesto_text_idx",
    default_language: "english",
    language_override: "textIndexLang",
  }
);

const ManifestoDocument =
  mongoose.models.ManifestoDocument ||
  mongoose.model("ManifestoDocument", manifestoDocumentSchema);

export default ManifestoDocument;

import mongoose from "mongoose";
import { buildDomainInitiativeSchema } from "../utils/domainSchemaFactory.js";

export const EDUCATION_INITIATIVE_TYPES = Object.freeze([
  "GOVERNMENT_SCHEME",
  "SCHOLARSHIP",
  "DIGITAL_LEARNING",
  "SKILL_DEVELOPMENT",
  "INFRASTRUCTURE",
  "RESEARCH_PROGRAMME",
  "LITERACY_PROGRAMME",
  "OTHER",
]);

export const EDUCATION_INITIATIVE_STATUSES = Object.freeze([
  "ANNOUNCED",
  "ACTIVE",
  "COMPLETED",
  "ON_HOLD",
  "DISCONTINUED",
]);

const educationInitiativeSchema = buildDomainInitiativeSchema({
  label: "Education",
  categoryModel: "EducationCategory",
  initiativeTypes: EDUCATION_INITIATIVE_TYPES,
  statuses: EDUCATION_INITIATIVE_STATUSES,
  extraFields: {
    targetBeneficiaries: { type: String, trim: true, maxlength: [300, "Too long"], default: "" },
    eligibilitySummary: { type: String, trim: true, maxlength: [600, "Too long"], default: "" },
  },
});

const EducationInitiative =
  mongoose.models.EducationInitiative ||
  mongoose.model("EducationInitiative", educationInitiativeSchema);

export default EducationInitiative;

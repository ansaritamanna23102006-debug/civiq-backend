import mongoose from "mongoose";
import { buildDomainReportSchema } from "../utils/domainSchemaFactory.js";

export const EDUCATION_REPORT_TYPES = Object.freeze([
  "EDUCATION_OVERVIEW",
  "POLICY_ANALYSIS",
  "RESEARCH_SUMMARY",
  "EDUCATION_EXPLAINER",
  "DEVELOPMENT_REPORT",
]);

const educationReportSchema = buildDomainReportSchema({
  label: "Education",
  categoryModel: "EducationCategory",
  reportTypes: EDUCATION_REPORT_TYPES,
  institutionModel: "EducationalInstitution",
  initiativeModel: "EducationInitiative",
  extraFields: {
    impact: { type: String, trim: true, default: "" },
  },
});

const EducationReport =
  mongoose.models.EducationReport || mongoose.model("EducationReport", educationReportSchema);

export default EducationReport;

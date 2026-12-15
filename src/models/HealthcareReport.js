import mongoose from "mongoose";
import { buildDomainReportSchema } from "../utils/domainSchemaFactory.js";

export const HEALTHCARE_REPORT_TYPES = Object.freeze([
  "HEALTHCARE_OVERVIEW",
  "PUBLIC_HEALTH_REPORT",
  "POLICY_ANALYSIS",
  "HEALTHCARE_EXPLAINER",
  "INFRASTRUCTURE_REPORT",
  "RESEARCH_SUMMARY",
]);

const healthcareReportSchema = buildDomainReportSchema({
  label: "Healthcare",
  categoryModel: "HealthcareCategory",
  reportTypes: HEALTHCARE_REPORT_TYPES,
  institutionModel: "HealthcareInstitution",
  initiativeModel: "HealthcareInitiative",
  extraFields: {
    publicHealthImpact: { type: String, trim: true, default: "" },
  },
});

const HealthcareReport =
  mongoose.models.HealthcareReport ||
  mongoose.model("HealthcareReport", healthcareReportSchema);

export default HealthcareReport;

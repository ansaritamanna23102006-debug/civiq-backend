import mongoose from "mongoose";
import { buildDomainReportSchema } from "../utils/domainSchemaFactory.js";

export const ENVIRONMENT_REPORT_TYPES = Object.freeze([
  "ENVIRONMENT_OVERVIEW",
  "CLIMATE_REPORT",
  "POLLUTION_REPORT",
  "CONSERVATION_REPORT",
  "SUSTAINABILITY_REPORT",
  "POLICY_ANALYSIS",
  "ENVIRONMENT_EXPLAINER",
]);

const environmentReportSchema = buildDomainReportSchema({
  label: "Environment",
  categoryModel: "EnvironmentCategory",
  reportTypes: ENVIRONMENT_REPORT_TYPES,
  institutionModel: null,
  initiativeModel: "EnvironmentInitiative",
  extraFields: {
    environmentalImpact: { type: String, trim: true, default: "" },
  },
});

const EnvironmentReport =
  mongoose.models.EnvironmentReport ||
  mongoose.model("EnvironmentReport", environmentReportSchema);

export default EnvironmentReport;

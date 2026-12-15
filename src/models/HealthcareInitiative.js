import mongoose from "mongoose";
import { buildDomainInitiativeSchema } from "../utils/domainSchemaFactory.js";

export const HEALTHCARE_INITIATIVE_TYPES = Object.freeze([
  "GOVERNMENT_HEALTH_SCHEME",
  "PUBLIC_HEALTH_PROGRAMME",
  "VACCINATION_PROGRAMME",
  "HEALTH_INSURANCE",
  "MATERNAL_HEALTH",
  "CHILD_HEALTH",
  "DISEASE_PREVENTION",
  "MEDICAL_RESEARCH",
  "OTHER",
]);

export const HEALTHCARE_INITIATIVE_STATUSES = Object.freeze([
  "ANNOUNCED",
  "ACTIVE",
  "COMPLETED",
  "ON_HOLD",
  "DISCONTINUED",
]);

const healthcareInitiativeSchema = buildDomainInitiativeSchema({
  label: "Healthcare",
  categoryModel: "HealthcareCategory",
  initiativeTypes: HEALTHCARE_INITIATIVE_TYPES,
  statuses: HEALTHCARE_INITIATIVE_STATUSES,
  extraFields: {
    targetBeneficiaries: { type: String, trim: true, maxlength: [300, "Too long"], default: "" },
    coverage: { type: String, trim: true, maxlength: [500, "Coverage summary too long"], default: "" },
  },
});

const HealthcareInitiative =
  mongoose.models.HealthcareInitiative ||
  mongoose.model("HealthcareInitiative", healthcareInitiativeSchema);

export default HealthcareInitiative;

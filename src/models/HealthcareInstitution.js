import mongoose from "mongoose";
import { buildDomainInstitutionSchema } from "../utils/domainSchemaFactory.js";

export const HEALTHCARE_INSTITUTION_TYPES = Object.freeze([
  "GOVERNMENT_HOSPITAL",
  "PRIVATE_HOSPITAL",
  "PRIMARY_HEALTH_CENTER",
  "COMMUNITY_HEALTH_CENTER",
  "MEDICAL_COLLEGE",
  "RESEARCH_INSTITUTE",
  "SPECIALTY_HOSPITAL",
  "HEALTH_AGENCY",
  "OTHER",
]);

export const HEALTHCARE_OWNERSHIP_TYPES = Object.freeze([
  "GOVERNMENT",
  "PRIVATE",
  "TRUST",
  "AUTONOMOUS",
  "OTHER",
]);

const healthcareInstitutionSchema = buildDomainInstitutionSchema({
  label: "Healthcare",
  categoryModel: "HealthcareCategory",
  institutionTypes: HEALTHCARE_INSTITUTION_TYPES,
  ownershipTypes: HEALTHCARE_OWNERSHIP_TYPES,
});

const HealthcareInstitution =
  mongoose.models.HealthcareInstitution ||
  mongoose.model("HealthcareInstitution", healthcareInstitutionSchema);

export default HealthcareInstitution;

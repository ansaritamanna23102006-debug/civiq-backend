import mongoose from "mongoose";
import { buildDomainInstitutionSchema } from "../utils/domainSchemaFactory.js";

export const EDUCATION_INSTITUTION_TYPES = Object.freeze([
  "SCHOOL",
  "COLLEGE",
  "UNIVERSITY",
  "IIT",
  "NIT",
  "IIM",
  "MEDICAL_COLLEGE",
  "TECHNICAL_INSTITUTE",
  "VOCATIONAL_INSTITUTE",
  "RESEARCH_INSTITUTE",
  "OTHER",
]);

export const EDUCATION_OWNERSHIP_TYPES = Object.freeze([
  "GOVERNMENT",
  "PRIVATE",
  "AUTONOMOUS",
  "PUBLIC_PRIVATE_PARTNERSHIP",
  "OTHER",
]);

const educationalInstitutionSchema = buildDomainInstitutionSchema({
  label: "Education",
  categoryModel: "EducationCategory",
  institutionTypes: EDUCATION_INSTITUTION_TYPES,
  ownershipTypes: EDUCATION_OWNERSHIP_TYPES,
  extraFields: {
    accreditation: { type: String, trim: true, maxlength: [160, "Accreditation too long"], default: "" },
    affiliations: { type: [{ type: String, trim: true }], default: [] },
  },
});

const EducationalInstitution =
  mongoose.models.EducationalInstitution ||
  mongoose.model("EducationalInstitution", educationalInstitutionSchema);

export default EducationalInstitution;

import HealthcareCategory, { DEFAULT_HEALTHCARE_CATEGORIES } from "../models/HealthcareCategory.js";
import HealthcareInitiative from "../models/HealthcareInitiative.js";
import HealthcareInstitution from "../models/HealthcareInstitution.js";
import HealthcareReport from "../models/HealthcareReport.js";
import { createCivicDomainService } from "./civicDomainService.js";
import { HEALTHCARE_INDICATOR_CATEGORY_SLUGS } from "./healthcareIndicatorService.js";

const healthcareDomainService = createCivicDomainService({
  label: "Healthcare",
  CategoryModel: HealthcareCategory,
  defaultCategories: DEFAULT_HEALTHCARE_CATEGORIES,
  InstitutionModel: HealthcareInstitution,
  InitiativeModel: HealthcareInitiative,
  ReportModel: HealthcareReport,
  indicatorCategorySlugs: HEALTHCARE_INDICATOR_CATEGORY_SLUGS,
  extraInitiativeFields: ["targetBeneficiaries", "coverage"],
  extraReportFields: ["publicHealthImpact"],
});

export const seedHealthcareCategories = healthcareDomainService.seedCategories;
export default healthcareDomainService;

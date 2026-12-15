import EducationalInstitution from "../models/EducationalInstitution.js";
import EducationCategory, { DEFAULT_EDUCATION_CATEGORIES } from "../models/EducationCategory.js";
import EducationInitiative from "../models/EducationInitiative.js";
import EducationReport from "../models/EducationReport.js";
import { createCivicDomainService } from "./civicDomainService.js";
import { EDUCATION_INDICATOR_CATEGORY_SLUGS } from "./educationIndicatorService.js";

const educationDomainService = createCivicDomainService({
  label: "Education",
  CategoryModel: EducationCategory,
  defaultCategories: DEFAULT_EDUCATION_CATEGORIES,
  InstitutionModel: EducationalInstitution,
  InitiativeModel: EducationInitiative,
  ReportModel: EducationReport,
  indicatorCategorySlugs: EDUCATION_INDICATOR_CATEGORY_SLUGS,
  extraInstitutionFields: ["accreditation", "affiliations"],
  extraInitiativeFields: ["targetBeneficiaries", "eligibilitySummary"],
  extraReportFields: ["impact"],
});

export const seedEducationCategories = educationDomainService.seedCategories;
export default educationDomainService;

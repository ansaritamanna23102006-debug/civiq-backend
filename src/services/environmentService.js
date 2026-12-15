import EnvironmentCategory, {
  DEFAULT_ENVIRONMENT_CATEGORIES,
} from "../models/EnvironmentCategory.js";
import EnvironmentInitiative from "../models/EnvironmentInitiative.js";
import EnvironmentReport from "../models/EnvironmentReport.js";
import { createCivicDomainService } from "./civicDomainService.js";
import { ENVIRONMENT_INDICATOR_CATEGORY_SLUGS } from "./environmentIndicatorService.js";

const environmentDomainService = createCivicDomainService({
  label: "Environment",
  CategoryModel: EnvironmentCategory,
  defaultCategories: DEFAULT_ENVIRONMENT_CATEGORIES,
  InstitutionModel: null,
  InitiativeModel: EnvironmentInitiative,
  ReportModel: EnvironmentReport,
  indicatorCategorySlugs: ENVIRONMENT_INDICATOR_CATEGORY_SLUGS,
  extraInitiativeFields: ["geographicalScope", "affectedRegions", "environmentalFocus"],
  extraReportFields: ["environmentalImpact"],
});

export const seedEnvironmentCategories = environmentDomainService.seedCategories;
export default environmentDomainService;

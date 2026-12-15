import { initializeEducationIndicators } from "../services/educationIndicatorService.js";
import educationDomainService from "../services/educationService.js";
import educationValidators from "../validators/educationValidator.js";
import { buildDomainAdminRouter } from "./domainRouteFactory.js";

export default buildDomainAdminRouter(
  educationDomainService,
  initializeEducationIndicators,
  educationValidators,
  "Education",
  { hasInstitutions: true }
);

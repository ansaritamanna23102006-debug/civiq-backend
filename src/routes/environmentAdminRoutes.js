import { initializeEnvironmentIndicators } from "../services/environmentIndicatorService.js";
import environmentDomainService from "../services/environmentService.js";
import environmentValidators from "../validators/environmentValidator.js";
import { buildDomainAdminRouter } from "./domainRouteFactory.js";

export default buildDomainAdminRouter(
  environmentDomainService,
  initializeEnvironmentIndicators,
  environmentValidators,
  "Environment",
  { hasInstitutions: false }
);

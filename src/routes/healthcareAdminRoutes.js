import { initializeHealthcareIndicators } from "../services/healthcareIndicatorService.js";
import healthcareDomainService from "../services/healthcareService.js";
import healthcareValidators from "../validators/healthcareValidator.js";
import { buildDomainAdminRouter } from "./domainRouteFactory.js";

export default buildDomainAdminRouter(
  healthcareDomainService,
  initializeHealthcareIndicators,
  healthcareValidators,
  "Healthcare",
  { hasInstitutions: true }
);

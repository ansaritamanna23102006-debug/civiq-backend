import healthcareDomainService from "../services/healthcareService.js";
import healthcareValidators from "../validators/healthcareValidator.js";
import { buildDomainPublicRouter } from "./domainRouteFactory.js";

export default buildDomainPublicRouter(healthcareDomainService, healthcareValidators, "Healthcare", {
  hasInstitutions: true,
});

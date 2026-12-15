import environmentDomainService from "../services/environmentService.js";
import environmentValidators from "../validators/environmentValidator.js";
import { buildDomainPublicRouter } from "./domainRouteFactory.js";

export default buildDomainPublicRouter(
  environmentDomainService,
  environmentValidators,
  "Environment",
  { hasInstitutions: false }
);

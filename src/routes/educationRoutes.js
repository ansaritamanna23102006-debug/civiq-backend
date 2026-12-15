import educationDomainService from "../services/educationService.js";
import educationValidators from "../validators/educationValidator.js";
import { buildDomainPublicRouter } from "./domainRouteFactory.js";

export default buildDomainPublicRouter(educationDomainService, educationValidators, "Education", {
  hasInstitutions: true,
});

import {
  ENVIRONMENT_INITIATIVE_STATUSES,
  ENVIRONMENT_INITIATIVE_TYPES,
} from "../models/EnvironmentInitiative.js";
import { ENVIRONMENT_REPORT_TYPES } from "../models/EnvironmentReport.js";
import {
  buildDomainValidators,
  validateObjectIdParam,
  validateSlugParam,
} from "./domainValidatorFactory.js";

const validators = buildDomainValidators({
  initiativeTypes: ENVIRONMENT_INITIATIVE_TYPES,
  initiativeStatuses: ENVIRONMENT_INITIATIVE_STATUSES,
  reportTypes: ENVIRONMENT_REPORT_TYPES,
  hasInstitutions: false,
});

export { validateObjectIdParam, validateSlugParam };
export default validators;

import {
  HEALTHCARE_INSTITUTION_TYPES,
  HEALTHCARE_OWNERSHIP_TYPES,
} from "../models/HealthcareInstitution.js";
import {
  HEALTHCARE_INITIATIVE_STATUSES,
  HEALTHCARE_INITIATIVE_TYPES,
} from "../models/HealthcareInitiative.js";
import { HEALTHCARE_REPORT_TYPES } from "../models/HealthcareReport.js";
import {
  buildDomainValidators,
  validateObjectIdParam,
  validateSlugParam,
} from "./domainValidatorFactory.js";

const validators = buildDomainValidators({
  institutionTypes: HEALTHCARE_INSTITUTION_TYPES,
  ownershipTypes: HEALTHCARE_OWNERSHIP_TYPES,
  initiativeTypes: HEALTHCARE_INITIATIVE_TYPES,
  initiativeStatuses: HEALTHCARE_INITIATIVE_STATUSES,
  reportTypes: HEALTHCARE_REPORT_TYPES,
  hasInstitutions: true,
});

export { validateObjectIdParam, validateSlugParam };
export default validators;

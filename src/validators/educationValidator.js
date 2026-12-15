import {
  EDUCATION_INSTITUTION_TYPES,
  EDUCATION_OWNERSHIP_TYPES,
} from "../models/EducationalInstitution.js";
import {
  EDUCATION_INITIATIVE_STATUSES,
  EDUCATION_INITIATIVE_TYPES,
} from "../models/EducationInitiative.js";
import { EDUCATION_REPORT_TYPES } from "../models/EducationReport.js";
import {
  buildDomainValidators,
  validateObjectIdParam,
  validateSlugParam,
} from "./domainValidatorFactory.js";

const validators = buildDomainValidators({
  institutionTypes: EDUCATION_INSTITUTION_TYPES,
  ownershipTypes: EDUCATION_OWNERSHIP_TYPES,
  initiativeTypes: EDUCATION_INITIATIVE_TYPES,
  initiativeStatuses: EDUCATION_INITIATIVE_STATUSES,
  reportTypes: EDUCATION_REPORT_TYPES,
  hasInstitutions: true,
});

export { validateObjectIdParam, validateSlugParam };
export default validators;

import mongoose from "mongoose";
import { CONSTITUENCY_TYPES, RESERVATION_TYPES } from "../models/Constituency.js";
import { ELECTION_STATUSES, ELECTION_TYPES } from "../models/Election.js";
import { WINNING_STATUSES } from "../models/ElectionResult.js";
import {
  GOVERNMENT_LEVELS,
  POLICY_STATUSES,
  POLICY_TYPES,
} from "../models/GovernmentPolicy.js";
import { OBSERVATION_VERIFICATION_STATUSES } from "../models/Indicator.js";
import { PARLIAMENTARY_RECORD_TYPES } from "../models/ParliamentaryRecord.js";
import {
  PARTY_REGISTRATION_STATUSES,
  PARTY_RECOGNITION_STATUSES,
  PARTY_TYPES,
} from "../models/PoliticalParty.js";
import { LEGISLATIVE_HOUSES, MEMBER_TYPES } from "../models/PoliticianProfile.js";
import { ApiError } from "../utils/apiResponse.js";
import { isSafeHttpUrl, validateObjectIdParam, validateSlugParam } from "./commonValidator.js";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_SORT_ORDER = new Set(["asc", "desc"]);

const FORBIDDEN_ADMIN_FIELDS = [
  "createdBy",
  "updatedBy",
  "verifiedBy",
  "verifiedAt",
  "verificationStatus",
  "versionNumber",
  "versionHistory",
];

const UNSUPPORTED_STV_FIELDS = [
  "countingMethod",
  "stvRounds",
  "rounds",
  "voteTransfers",
  "transferredVotes",
  "firstPreferenceVotes",
  "preferenceVotes",
  "quota",
  "eliminationRound",
  "eliminatedAtRound",
  "surplusVotes",
];

export { validateObjectIdParam, validateSlugParam };

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

function validateStringArray(val, fieldName, errors, { maxItems = 50, maxItemLen = 200 } = {}) {
  if (!Array.isArray(val)) {
    errors.push(`${fieldName} must be an array`);
    return;
  }
  if (val.length > maxItems) {
    errors.push(`${fieldName} must not exceed ${maxItems} items`);
    return;
  }
  if (val.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > maxItemLen)) {
    errors.push(`Each entry in ${fieldName} must be a non-empty string up to ${maxItemLen} characters`);
  }
}

function validateAdditionalSources(val, errors, fieldName = "additionalSources") {
  if (!Array.isArray(val) || val.length > 20) {
    errors.push(`${fieldName} must be an array up to 20 entries`);
    return;
  }
  for (const s of val) {
    if (!s || typeof s.sourceName !== "string" || !s.sourceName.trim() || !isSafeHttpUrl(s.sourceUrl)) {
      errors.push(`Each entry in ${fieldName} must include sourceName and a valid http(s) sourceUrl`);
      break;
    }
  }
}

function checkForbidden(body, errors) {
  const forbidden = FORBIDDEN_ADMIN_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot assign protected field(s): ${forbidden.join(", ")}`);
  }
}

function validateOptUrl(val, fieldName, errors) {
  if (val !== undefined && val !== "" && !isSafeHttpUrl(val)) {
    errors.push(`${fieldName} must be a valid http(s) URL`);
  }
}

function validateOptDate(val, fieldName, errors) {
  if (val !== undefined && val !== null) {
    if (typeof val !== "string" || Number.isNaN(Date.parse(val))) {
      errors.push(`${fieldName} must be a valid ISO date`);
    }
  }
}

export function checkExclusivePositionsNoOverlap(positions = []) {
  const exclusive = positions.filter((p) => p && p.isExclusive !== false);
  const ranges = exclusive
    .map((p) => ({
      title: p.title,
      start: new Date(p.startDate).getTime(),
      end: p.endDate ? new Date(p.endDate).getTime() : Number.POSITIVE_INFINITY,
    }))
    .sort((a, b) => a.start - b.start);

  for (let i = 1; i < ranges.length; i += 1) {
    if (ranges[i].start <= ranges[i - 1].end) {
      return `Overlapping exclusive position intervals detected: '${ranges[i - 1].title}' and '${ranges[i].title}'`;
    }
  }
  return null;
}

export function validatePoliticsQuery(req, _res, next) {
  const q = req.query || {};
  const errors = [];

  if (q.page !== undefined) {
    const page = Number(q.page);
    if (!Number.isInteger(page) || page < 1) errors.push("page must be a positive integer");
  }
  if (q.limit !== undefined) {
    const limit = Number(q.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      errors.push("limit must be an integer between 1 and 50");
    }
  }
  for (const key of [
    "search",
    "q",
    "state",
    "district",
    "party",
    "constituency",
    "currentPosition",
    "ministry",
    "department",
    "election",
    "politician",
    "session",
    "parliamentaryTerm",
    "candidate",
  ]) {
    if (q[key] !== undefined) {
      if (typeof q[key] !== "string" || !q[key].trim() || q[key].trim().length > 100) {
        errors.push(`${key} must be a non-empty string up to 100 characters`);
      }
    }
  }

  if (q.partyType !== undefined && !PARTY_TYPES.includes(q.partyType)) {
    errors.push(`partyType must be one of: ${PARTY_TYPES.join(", ")}`);
  }
  if (q.recognitionStatus !== undefined && !PARTY_RECOGNITION_STATUSES.includes(q.recognitionStatus)) {
    errors.push(`recognitionStatus must be one of: ${PARTY_RECOGNITION_STATUSES.join(", ")}`);
  }
  if (
    q.registrationStatus !== undefined &&
    !PARTY_REGISTRATION_STATUSES.includes(q.registrationStatus)
  ) {
    errors.push(`registrationStatus must be one of: ${PARTY_REGISTRATION_STATUSES.join(", ")}`);
  }
  if (q.house !== undefined && !LEGISLATIVE_HOUSES.includes(q.house)) {
    errors.push(`house must be one of: ${LEGISLATIVE_HOUSES.join(", ")}`);
  }
  if (q.memberType !== undefined && !MEMBER_TYPES.includes(q.memberType)) {
    errors.push(`memberType must be one of: ${MEMBER_TYPES.join(", ")}`);
  }
  if (q.constituencyType !== undefined && !CONSTITUENCY_TYPES.includes(q.constituencyType)) {
    errors.push(`constituencyType must be one of: ${CONSTITUENCY_TYPES.join(", ")}`);
  }
  if (q.reservationType !== undefined && !RESERVATION_TYPES.includes(q.reservationType)) {
    errors.push(`reservationType must be one of: ${RESERVATION_TYPES.join(", ")}`);
  }
  if (q.electionType !== undefined && !ELECTION_TYPES.includes(q.electionType)) {
    errors.push(`electionType must be one of: ${ELECTION_TYPES.join(", ")}`);
  }
  if (
    q.status !== undefined &&
    !ELECTION_STATUSES.includes(q.status) &&
    !POLICY_STATUSES.includes(q.status)
  ) {
    errors.push("Invalid status filter");
  }
  if (q.winningStatus !== undefined && !WINNING_STATUSES.includes(q.winningStatus)) {
    errors.push(`winningStatus must be one of: ${WINNING_STATUSES.join(", ")}`);
  }
  if (q.winnerOnly !== undefined && q.winnerOnly !== "true" && q.winnerOnly !== "false") {
    errors.push("winnerOnly must be true or false");
  }
  if (q.recordType !== undefined && !PARLIAMENTARY_RECORD_TYPES.includes(q.recordType)) {
    errors.push(`recordType must be one of: ${PARLIAMENTARY_RECORD_TYPES.join(", ")}`);
  }
  if (q.policyType !== undefined && !POLICY_TYPES.includes(q.policyType)) {
    errors.push(`policyType must be one of: ${POLICY_TYPES.join(", ")}`);
  }
  if (q.governmentLevel !== undefined && !GOVERNMENT_LEVELS.includes(q.governmentLevel)) {
    errors.push(`governmentLevel must be one of: ${GOVERNMENT_LEVELS.join(", ")}`);
  }

  for (const yr of ["year", "electionYear"]) {
    if (q[yr] !== undefined) {
      const y = Number(q[yr]);
      if (!Number.isInteger(y) || y < 1947 || y > 2100) {
        errors.push(`${yr} must be an integer between 1947 and 2100`);
      }
    }
  }
  validateOptDate(q.fromDate, "fromDate", errors);
  validateOptDate(q.toDate, "toDate", errors);
  if (q.fromDate && q.toDate && Date.parse(q.toDate) < Date.parse(q.fromDate)) {
    errors.push("toDate must be greater than or equal to fromDate");
  }
  if (q.sortOrder !== undefined && !ALLOWED_SORT_ORDER.has(q.sortOrder)) {
    errors.push("sortOrder must be asc or desc");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

// ---------- Political Party ----------
function validatePartyFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160) {
      errors.push("name must be between 2 and 160 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 1200) {
      errors.push("description is required and must not exceed 1200 characters");
    }
  }
  if (body.partyType !== undefined && !PARTY_TYPES.includes(body.partyType)) {
    errors.push(`partyType must be one of: ${PARTY_TYPES.join(", ")}`);
  }
  if (body.nationalOrStateParty !== undefined && !PARTY_TYPES.includes(body.nationalOrStateParty)) {
    errors.push(`nationalOrStateParty must be one of: ${PARTY_TYPES.join(", ")}`);
  }
  if (body.registrationStatus !== undefined && !PARTY_REGISTRATION_STATUSES.includes(body.registrationStatus)) {
    errors.push(`registrationStatus must be one of: ${PARTY_REGISTRATION_STATUSES.join(", ")}`);
  }
  if (body.recognitionStatus !== undefined && !PARTY_RECOGNITION_STATUSES.includes(body.recognitionStatus)) {
    errors.push(`recognitionStatus must be one of: ${PARTY_RECOGNITION_STATUSES.join(", ")}`);
  }
  validateOptDate(body.foundingDate, "foundingDate", errors);
  validateOptUrl(body.officialWebsite, "officialWebsite", errors);
  validateOptUrl(body.officialSourceUrl, "officialSourceUrl", errors);
  validateOptUrl(body.symbolImage, "symbolImage", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.additionalSources !== undefined) validateAdditionalSources(body.additionalSources, errors);
  return errors;
}

export const validateCreateParty = (req, _res, next) => {
  const errors = validatePartyFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateParty = (req, _res, next) => {
  const body = req.body || {};
  const errors = validatePartyFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Politician Profile ----------
function validatePoliticianFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.fullName !== undefined) {
    if (typeof body.fullName !== "string" || body.fullName.trim().length < 2 || body.fullName.trim().length > 140) {
      errors.push("fullName must be between 2 and 140 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.biography !== undefined) {
    if (typeof body.biography !== "string" || !body.biography.trim() || body.biography.trim().length > 2000) {
      errors.push("biography is required and must not exceed 2000 characters");
    }
  }
  if (body.politicalParty !== undefined && body.politicalParty !== null && !mongoose.Types.ObjectId.isValid(body.politicalParty)) {
    errors.push("politicalParty must be a valid PoliticalParty ObjectId");
  }
  if (body.constituency !== undefined && body.constituency !== null && !mongoose.Types.ObjectId.isValid(body.constituency)) {
    errors.push("constituency must be a valid Constituency ObjectId");
  }
  if (body.house !== undefined && !LEGISLATIVE_HOUSES.includes(body.house)) {
    errors.push(`house must be one of: ${LEGISLATIVE_HOUSES.join(", ")}`);
  }
  if (body.memberType !== undefined && !MEMBER_TYPES.includes(body.memberType)) {
    errors.push(`memberType must be one of: ${MEMBER_TYPES.join(", ")}`);
  }
  if (body.firstElectedYear !== undefined && body.firstElectedYear !== null) {
    const maxYr = new Date().getUTCFullYear();
    if (!Number.isInteger(body.firstElectedYear) || body.firstElectedYear < 1947 || body.firstElectedYear > maxYr) {
      errors.push(`firstElectedYear must be an integer between 1947 and ${maxYr}`);
    }
  }
  validateOptDate(body.dateOfBirth, "dateOfBirth", errors);
  validateOptDate(body.termStartDate, "termStartDate", errors);
  validateOptDate(body.termEndDate, "termEndDate", errors);
  if (body.termStartDate && body.termEndDate && Date.parse(body.termEndDate) < Date.parse(body.termStartDate)) {
    errors.push("termEndDate must be on or after termStartDate");
  }

  if (body.previousPositions !== undefined) {
    if (!Array.isArray(body.previousPositions)) {
      errors.push("previousPositions must be an array");
    } else {
      for (const pos of body.previousPositions) {
        if (!pos || typeof pos.title !== "string" || !pos.title.trim() || Number.isNaN(Date.parse(pos.startDate))) {
          errors.push("Each position must have a title and valid startDate");
          break;
        }
        if (pos.endDate !== undefined && pos.endDate !== null) {
          if (Number.isNaN(Date.parse(pos.endDate)) || Date.parse(pos.endDate) < Date.parse(pos.startDate)) {
            errors.push("Position endDate must be a valid date on or after startDate");
            break;
          }
        }
        if (pos.constituency && !mongoose.Types.ObjectId.isValid(pos.constituency)) {
          errors.push("Position constituency must be a valid ObjectId");
          break;
        }
      }
      if (errors.length === 0) {
        const overlapErr = checkExclusivePositionsNoOverlap(body.previousPositions);
        if (overlapErr) errors.push(overlapErr);
      }
    }
  }

  if (body.partyHistory !== undefined) {
    if (!Array.isArray(body.partyHistory)) {
      errors.push("partyHistory must be an array");
    } else {
      for (const aff of body.partyHistory) {
        if (!aff || typeof aff.partyNameSnapshot !== "string" || !aff.partyNameSnapshot.trim()) {
          errors.push("Each partyHistory item must include partyNameSnapshot");
          break;
        }
        if (aff.startDate && aff.endDate && Date.parse(aff.endDate) < Date.parse(aff.startDate)) {
          errors.push("partyHistory endDate must be on or after startDate");
          break;
        }
      }
    }
  }

  validateOptUrl(body.photo, "photo", errors);
  validateOptUrl(body.officialProfileUrl, "officialProfileUrl", errors);
  validateOptUrl(body.officialWebsite, "officialWebsite", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.additionalSources !== undefined) validateAdditionalSources(body.additionalSources, errors);
  return errors;
}

export const validateCreatePolitician = (req, _res, next) => {
  const errors = validatePoliticianFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdatePolitician = (req, _res, next) => {
  const body = req.body || {};
  const errors = validatePoliticianFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Constituency ----------
function validateConstituencyFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 140) {
      errors.push("name must be between 2 and 140 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.constituencyCode !== undefined) {
    if (typeof body.constituencyCode !== "string" || !body.constituencyCode.trim() || body.constituencyCode.trim().length > 40) {
      errors.push("constituencyCode is required and must not exceed 40 characters");
    }
  }
  if (isCreate || body.constituencyType !== undefined) {
    if (!CONSTITUENCY_TYPES.includes(body.constituencyType)) {
      errors.push(`constituencyType must be one of: ${CONSTITUENCY_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.state !== undefined) {
    if (typeof body.state !== "string" || !body.state.trim() || body.state.trim().length > 80) {
      errors.push("state is required and must not exceed 80 characters");
    }
  }
  if (body.reservationType !== undefined && !RESERVATION_TYPES.includes(body.reservationType)) {
    errors.push(`reservationType must be one of: ${RESERVATION_TYPES.join(", ")}`);
  }
  if (body.parliamentaryConstituency !== undefined && body.parliamentaryConstituency !== null) {
    if (!mongoose.Types.ObjectId.isValid(body.parliamentaryConstituency)) {
      errors.push("parliamentaryConstituency must be a valid ObjectId");
    }
  }
  if (body.assemblyConstituencies !== undefined) {
    if (
      !Array.isArray(body.assemblyConstituencies) ||
      body.assemblyConstituencies.some((id) => !mongoose.Types.ObjectId.isValid(id))
    ) {
      errors.push("assemblyConstituencies must be an array of valid ObjectIds");
    }
  }
  validateOptUrl(body.officialSourceUrl, "officialSourceUrl", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors;
}

export const validateCreateConstituency = (req, _res, next) => {
  const errors = validateConstituencyFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateConstituency = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateConstituencyFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Election ----------
function validateElectionFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 3 || body.name.trim().length > 180) {
      errors.push("name must be between 3 and 180 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.electionType !== undefined) {
    if (!ELECTION_TYPES.includes(body.electionType)) {
      errors.push(`electionType must be one of: ${ELECTION_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.electionYear !== undefined) {
    if (!Number.isInteger(body.electionYear) || body.electionYear < 1947 || body.electionYear > 2100) {
      errors.push("electionYear must be an integer between 1947 and 2100");
    }
  }
  if (body.status !== undefined && !ELECTION_STATUSES.includes(body.status)) {
    errors.push(`status must be one of: ${ELECTION_STATUSES.join(", ")}`);
  }
  if (body.totalConstituencies !== undefined && body.totalConstituencies !== null) {
    if (!Number.isInteger(body.totalConstituencies) || body.totalConstituencies < 1) {
      errors.push("totalConstituencies must be a positive integer");
    }
  }
  if (body.totalSeats !== undefined && body.totalSeats !== null) {
    if (!Number.isInteger(body.totalSeats) || body.totalSeats < 1) {
      errors.push("totalSeats must be a positive integer");
    }
  }

  for (const d of [
    "announcementDate",
    "pollingStartDate",
    "pollingEndDate",
    "countingDate",
    "resultPublicationDate",
  ]) {
    validateOptDate(body[d], d, errors);
  }
  if (body.pollingStartDate && body.pollingEndDate && Date.parse(body.pollingEndDate) < Date.parse(body.pollingStartDate)) {
    errors.push("pollingEndDate must be on or after pollingStartDate");
  }
  if (body.pollingEndDate && body.countingDate && Date.parse(body.countingDate) < Date.parse(body.pollingEndDate)) {
    errors.push("countingDate must be on or after pollingEndDate");
  }
  if (body.countingDate && body.resultPublicationDate && Date.parse(body.resultPublicationDate) < Date.parse(body.countingDate)) {
    errors.push("resultPublicationDate must be on or after countingDate");
  }
  if (body.announcementDate && body.pollingStartDate && Date.parse(body.pollingStartDate) < Date.parse(body.announcementDate)) {
    errors.push("pollingStartDate must be on or after announcementDate");
  }

  validateOptUrl(body.officialSourceUrl, "officialSourceUrl", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.additionalSources !== undefined) validateAdditionalSources(body.additionalSources, errors);
  return errors;
}

export const validateCreateElection = (req, _res, next) => {
  const errors = validateElectionFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateElection = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateElectionFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Election Result ----------
function validateElectionResultFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  const stvPresent = UNSUPPORTED_STV_FIELDS.filter((f) =>
    Object.prototype.hasOwnProperty.call(body, f)
  );
  if (stvPresent.length > 0) {
    errors.push(
      `Single Transferable Vote (STV) counting, transfer rounds, quota, and elimination data are not supported (${stvPresent.join(", ")})`
    );
  }

  if (isCreate || body.election !== undefined) {
    if (typeof body.election !== "string" || !mongoose.Types.ObjectId.isValid(body.election)) {
      errors.push("election must be a valid Election ObjectId");
    }
  }
  if (isCreate || body.constituency !== undefined) {
    if (typeof body.constituency !== "string" || !mongoose.Types.ObjectId.isValid(body.constituency)) {
      errors.push("constituency must be a valid Constituency ObjectId");
    }
  }
  if (isCreate || body.candidateName !== undefined) {
    if (typeof body.candidateName !== "string" || body.candidateName.trim().length < 2 || body.candidateName.trim().length > 140) {
      errors.push("candidateName must be between 2 and 140 characters");
    }
  }
  if (body.politician !== undefined && body.politician !== null && !mongoose.Types.ObjectId.isValid(body.politician)) {
    errors.push("politician must be a valid PoliticianProfile ObjectId");
  }
  if (body.politicalParty !== undefined && body.politicalParty !== null && !mongoose.Types.ObjectId.isValid(body.politicalParty)) {
    errors.push("politicalParty must be a valid PoliticalParty ObjectId");
  }
  if (isCreate || body.partyNameSnapshot !== undefined) {
    if (typeof body.partyNameSnapshot !== "string" || !body.partyNameSnapshot.trim() || body.partyNameSnapshot.trim().length > 160) {
      errors.push("partyNameSnapshot is required and must not exceed 160 characters");
    }
  }
  if (body.seatNumber !== undefined && body.seatNumber !== null) {
    if (!Number.isInteger(body.seatNumber) || body.seatNumber < 1) {
      errors.push("seatNumber must be a positive integer");
    }
  }
  if (body.electoralUnit !== undefined && (typeof body.electoralUnit !== "string" || body.electoralUnit.trim().length > 120)) {
    errors.push("electoralUnit must be a string up to 120 characters");
  }
  if (isCreate || body.totalVotes !== undefined) {
    if (!Number.isInteger(body.totalVotes) || body.totalVotes < 0) {
      errors.push("totalVotes must be a non-negative integer");
    }
  }
  if (body.voteShare !== undefined && body.voteShare !== null) {
    if (typeof body.voteShare !== "number" || !Number.isFinite(body.voteShare) || body.voteShare < 0 || body.voteShare > 100) {
      errors.push("voteShare must be between 0 and 100");
    }
  }
  if (isCreate || body.position !== undefined) {
    if (!Number.isInteger(body.position) || body.position < 1) {
      errors.push("position must be an integer >= 1");
    }
  }
  if (body.winningStatus !== undefined && !WINNING_STATUSES.includes(body.winningStatus)) {
    errors.push(`winningStatus must be one of: ${WINNING_STATUSES.join(", ")}`);
  }
  if (body.marginOfVictory !== undefined && body.marginOfVictory !== null) {
    if (!Number.isInteger(body.marginOfVictory) || body.marginOfVictory < 0) {
      errors.push("marginOfVictory must be a non-negative integer");
    }
  }
  if (body.totalValidVotes !== undefined && body.totalValidVotes !== null) {
    if (!Number.isInteger(body.totalValidVotes) || body.totalValidVotes < 0) {
      errors.push("totalValidVotes must be a non-negative integer");
    }
  }
  if (
    typeof body.totalVotes === "number" &&
    typeof body.totalValidVotes === "number" &&
    body.totalVotes > body.totalValidVotes
  ) {
    errors.push("totalVotes cannot exceed totalValidVotes");
  }
  if (body.position === 1 && body.winningStatus && body.winningStatus !== "WON" && body.winningStatus !== "UNCONTESTED") {
    errors.push("Candidate at position 1 must have winningStatus WON or UNCONTESTED");
  }
  validateOptDate(body.resultDeclarationDate, "resultDeclarationDate", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors;
}

export const validateCreateElectionResult = (req, _res, next) => {
  const errors = validateElectionResultFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateElectionResult = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateElectionResultFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Parliamentary Record ----------
function validateParliamentaryFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.politician !== undefined) {
    if (typeof body.politician !== "string" || !mongoose.Types.ObjectId.isValid(body.politician)) {
      errors.push("politician must be a valid PoliticianProfile ObjectId");
    }
  }
  if (body.politicianNameSnapshot !== undefined && (typeof body.politicianNameSnapshot !== "string" || !body.politicianNameSnapshot.trim())) {
    errors.push("politicianNameSnapshot cannot be empty");
  }
  if (isCreate || body.house !== undefined) {
    if (!LEGISLATIVE_HOUSES.includes(body.house)) {
      errors.push(`house must be one of: ${LEGISLATIVE_HOUSES.join(", ")}`);
    }
  }
  if (isCreate || body.session !== undefined) {
    if (typeof body.session !== "string" || !body.session.trim() || body.session.trim().length > 120) {
      errors.push("session is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.recordType !== undefined) {
    if (!PARLIAMENTARY_RECORD_TYPES.includes(body.recordType)) {
      errors.push(`recordType must be one of: ${PARLIAMENTARY_RECORD_TYPES.join(", ")}`);
    }
  }
  if (isCreate || body.subject !== undefined) {
    if (typeof body.subject !== "string" || !body.subject.trim() || body.subject.trim().length > 240) {
      errors.push("subject is required and must not exceed 240 characters");
    }
  }
  validateOptDate(body.date, "date", errors);

  if (body.attendanceValue !== undefined && body.attendanceValue !== null) {
    if (
      typeof body.attendanceValue !== "number" ||
      !Number.isFinite(body.attendanceValue) ||
      body.attendanceValue < 0 ||
      body.attendanceValue > 100
    ) {
      errors.push("attendanceValue must be a finite number between 0 and 100");
    }
  }
  for (const cntKey of ["questionsAsked", "billsIntroduced", "billsParticipatedIn"]) {
    if (body[cntKey] !== undefined && body[cntKey] !== null) {
      if (!Number.isInteger(body[cntKey]) || body[cntKey] < 0) {
        errors.push(`${cntKey} must be a non-negative integer`);
      }
    }
  }

  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  return errors;
}

export const validateCreateParliamentaryRecord = (req, _res, next) => {
  const errors = validateParliamentaryFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdateParliamentaryRecord = (req, _res, next) => {
  const body = req.body || {};
  const errors = validateParliamentaryFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

// ---------- Government Policy ----------
function validatePolicyFields(body, { isCreate }) {
  const errors = [];
  checkForbidden(body, errors);

  if (isCreate || body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 5 || body.title.trim().length > 200) {
      errors.push("title must be between 5 and 200 characters");
    }
  }
  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug.trim().toLowerCase()))) {
    errors.push("slug must contain lowercase alphanumeric characters and hyphens only");
  }
  if (isCreate || body.summary !== undefined) {
    if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.trim().length > 600) {
      errors.push("summary is required and must not exceed 600 characters");
    }
  }
  if (isCreate || body.implementingMinistry !== undefined) {
    if (typeof body.implementingMinistry !== "string" || !body.implementingMinistry.trim() || body.implementingMinistry.trim().length > 160) {
      errors.push("implementingMinistry is required and must not exceed 160 characters");
    }
  }
  if (body.policyType !== undefined && !POLICY_TYPES.includes(body.policyType)) {
    errors.push(`policyType must be one of: ${POLICY_TYPES.join(", ")}`);
  }
  if (body.governmentLevel !== undefined && !GOVERNMENT_LEVELS.includes(body.governmentLevel)) {
    errors.push(`governmentLevel must be one of: ${GOVERNMENT_LEVELS.join(", ")}`);
  }
  if (body.policyStatus !== undefined && !POLICY_STATUSES.includes(body.policyStatus)) {
    errors.push(`policyStatus must be one of: ${POLICY_STATUSES.join(", ")}`);
  }

  for (const d of ["launchDate", "effectiveDate", "endDate"]) {
    validateOptDate(body[d], d, errors);
  }
  if (body.launchDate && body.endDate && Date.parse(body.endDate) < Date.parse(body.launchDate)) {
    errors.push("endDate must be on or after launchDate");
  }
  if (body.effectiveDate && body.endDate && Date.parse(body.endDate) < Date.parse(body.effectiveDate)) {
    errors.push("endDate must be on or after effectiveDate");
  }

  if (body.objectives !== undefined) validateStringArray(body.objectives, "objectives", errors);
  if (body.relatedIndicators !== undefined) {
    if (
      !Array.isArray(body.relatedIndicators) ||
      body.relatedIndicators.some((s) => typeof s !== "string" || !SLUG_RE.test(s.trim().toLowerCase()))
    ) {
      errors.push("relatedIndicators must be an array of valid indicator slugs");
    }
  }
  validateOptUrl(body.officialDocumentUrl, "officialDocumentUrl", errors);
  if (body.dataSource !== undefined && body.dataSource !== null && !mongoose.Types.ObjectId.isValid(body.dataSource)) {
    errors.push("dataSource must be a valid DataSource ObjectId");
  }
  if (isCreate || body.sourceName !== undefined) {
    if (typeof body.sourceName !== "string" || !body.sourceName.trim() || body.sourceName.trim().length > 120) {
      errors.push("sourceName is required and must not exceed 120 characters");
    }
  }
  if (isCreate || body.sourceUrl !== undefined) {
    if (!isSafeHttpUrl(body.sourceUrl)) errors.push("sourceUrl must be a valid http(s) URL");
  }
  if (body.additionalSources !== undefined) validateAdditionalSources(body.additionalSources, errors);
  return errors;
}

export const validateCreatePolicy = (req, _res, next) => {
  const errors = validatePolicyFields(req.body || {}, { isCreate: true });
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateUpdatePolicy = (req, _res, next) => {
  const body = req.body || {};
  const errors = validatePolicyFields(body, { isCreate: false });
  if (Object.keys(body).length === 0) errors.push("Update payload cannot be empty");
  return errors.length > 0 ? failValidation(errors, next) : next();
};

export const validateStatusFlag = (req, _res, next) => {
  if (typeof req.body?.isActive !== "boolean") {
    return failValidation(["isActive must be a boolean"], next);
  }
  return next();
};

export const validateVerificationStatusBody = (req, _res, next) => {
  const { verificationStatus } = req.body || {};
  if (!OBSERVATION_VERIFICATION_STATUSES.includes(verificationStatus)) {
    return failValidation(
      [`verificationStatus must be one of: ${OBSERVATION_VERIFICATION_STATUSES.join(", ")}`],
      next
    );
  }
  return next();
};

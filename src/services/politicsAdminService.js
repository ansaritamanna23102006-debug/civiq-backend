import Constituency from "../models/Constituency.js";
import DataSource from "../models/DataSource.js";
import Election from "../models/Election.js";
import ElectionResult from "../models/ElectionResult.js";
import GovernmentPolicy from "../models/GovernmentPolicy.js";
import Indicator from "../models/Indicator.js";
import ParliamentaryRecord from "../models/ParliamentaryRecord.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";
import { checkExclusivePositionsNoOverlap } from "../validators/politicsValidator.js";

function normalizeWhitespace(value) {
  return String(value).trim().replace(/\s+/g, " ");
}

function pickFields(source, allowed) {
  const result = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

function buildAdminPagination(query = {}, defaultLimit = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function hasChanged(doc, updates, fields, dateKeys = new Set()) {
  return fields.some((f) => {
    if (!Object.prototype.hasOwnProperty.call(updates, f)) return false;
    if (dateKeys.has(f)) {
      const nextMs = updates[f] ? new Date(updates[f]).getTime() : null;
      const curMs = doc[f] ? new Date(doc[f]).getTime() : null;
      return nextMs !== curMs;
    }
    return JSON.stringify(updates[f]) !== JSON.stringify(doc[f]);
  });
}

function resetVerificationIfSubstantive(doc, substantive) {
  if (
    substantive &&
    (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")
  ) {
    doc.verificationStatus = "PENDING";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
  }
}

async function assertValidDataSource(dataSourceId) {
  if (dataSourceId) {
    const ds = await DataSource.findById(dataSourceId).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }
}

function assertVerifiableSources(doc) {
  const addOk =
    !Array.isArray(doc.additionalSources) ||
    doc.additionalSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
  if (!doc.sourceName || !isSafeHttpUrl(doc.sourceUrl) || !addOk) {
    throw new ApiError(400, "Valid sourceName, sourceUrl, and additionalSources are required before verifying");
  }
}

// ---------- A. Political Parties ----------
const PARTY_FIELDS = [
  "name",
  "abbreviation",
  "description",
  "partyType",
  "foundingDate",
  "headquarters",
  "officialWebsite",
  "officialSourceUrl",
  "symbolName",
  "symbolImage",
  "registrationStatus",
  "recognitionStatus",
  "nationalOrStateParty",
  "sourceName",
  "sourceUrl",
  "additionalSources",
  "dataSource",
  "isActive",
];
const PARTY_SENSITIVE = PARTY_FIELDS.filter((f) => f !== "isActive");

export async function listAdminParties(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.partyType) filter.partyType = query.partyType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [parties, total] = await Promise.all([
    PoliticalParty.find(filter)
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PoliticalParty.countDocuments(filter),
  ]);
  return { parties, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createParty(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const name = normalizeWhitespace(payload.name);
  const nameExists = await PoliticalParty.exists({ name }).collation({ locale: "en", strength: 2 });
  if (nameExists) throw new ApiError(409, "Political party name already exists");

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(name, (c) => PoliticalParty.exists({ slug: c }));
  if (await PoliticalParty.exists({ slug })) throw new ApiError(409, "Political party slug already exists");

  const party = await PoliticalParty.create({
    ...pickFields(payload, PARTY_FIELDS),
    name,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return PoliticalParty.findById(party._id)
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateParty(id, payload, adminUserId) {
  const party = await PoliticalParty.findById(id);
  if (!party) throw new ApiError(404, "Political party not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await PoliticalParty.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Political party slug already exists");
    }
    party.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, PARTY_FIELDS);
  if (safeUpdates.name !== undefined) {
    safeUpdates.name = normalizeWhitespace(safeUpdates.name);
    const conflict = await PoliticalParty.exists({
      name: safeUpdates.name,
      _id: { $ne: id },
    }).collation({ locale: "en", strength: 2 });
    if (conflict) throw new ApiError(409, "Political party name already exists");
  }

  const substantive = hasChanged(party, safeUpdates, PARTY_SENSITIVE, new Set(["foundingDate"]));
  Object.assign(party, safeUpdates);
  resetVerificationIfSubstantive(party, substantive);
  party.updatedBy = adminUserId;
  await party.save();

  return PoliticalParty.findById(party._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyParty(id, verificationStatus, adminUserId) {
  const party = await PoliticalParty.findById(id);
  if (!party) throw new ApiError(404, "Political party not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(party);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  party.verificationStatus = verificationStatus;
  party.verifiedAt = reviewed ? new Date() : null;
  party.verifiedBy = reviewed ? adminUserId : null;
  party.updatedBy = adminUserId;
  await party.save();

  return PoliticalParty.findById(party._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setPartyStatus(id, isActive, adminUserId) {
  const party = await PoliticalParty.findById(id);
  if (!party) throw new ApiError(404, "Political party not found");
  party.isActive = isActive;
  party.updatedBy = adminUserId;
  await party.save();
  return party.toObject();
}

export async function deleteParty(id) {
  const party = await PoliticalParty.findById(id).lean();
  if (!party) throw new ApiError(404, "Political party not found");

  const [usedPol, usedRes] = await Promise.all([
    PoliticianProfile.exists({ politicalParty: id }),
    ElectionResult.exists({ politicalParty: id }),
  ]);
  if (usedPol || usedRes) {
    throw new ApiError(409, "Cannot delete political party referenced by politicians or election results");
  }
  await PoliticalParty.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- B. Constituencies ----------
const CONST_FIELDS = [
  "name",
  "constituencyCode",
  "constituencyType",
  "state",
  "district",
  "reservationType",
  "parliamentaryConstituency",
  "assemblyConstituencies",
  "geographicDescription",
  "boundaryHistory",
  "officialSourceUrl",
  "sourceName",
  "sourceUrl",
  "dataSource",
  "isActive",
];
const CONST_SENSITIVE = CONST_FIELDS.filter((f) => f !== "isActive");

export async function listAdminConstituencies(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.state) filter.state = query.state.trim();
  if (query.constituencyType) filter.constituencyType = query.constituencyType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [constituencies, total] = await Promise.all([
    Constituency.find(filter)
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ state: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Constituency.countDocuments(filter),
  ]);
  return { constituencies, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

async function validateConstituencyLinks({ constituencyType, parliamentaryConstituency, assemblyConstituencies, selfId }) {
  if (parliamentaryConstituency) {
    if (constituencyType !== "VIDHAN_SABHA") {
      throw new ApiError(400, "Only VIDHAN_SABHA constituencies can reference a parliamentaryConstituency");
    }
    const parent = await Constituency.findById(parliamentaryConstituency).lean();
    if (!parent || parent.constituencyType !== "LOK_SABHA") {
      throw new ApiError(400, "parliamentaryConstituency must reference an existing LOK_SABHA constituency");
    }
  }
  if (Array.isArray(assemblyConstituencies) && assemblyConstituencies.length > 0) {
    if (constituencyType !== "LOK_SABHA") {
      throw new ApiError(400, "Only LOK_SABHA constituencies can contain assemblyConstituencies");
    }
    if (selfId && assemblyConstituencies.some((id) => String(id) === String(selfId))) {
      throw new ApiError(400, "Constituency cannot reference itself");
    }
    const count = await Constituency.countDocuments({
      _id: { $in: assemblyConstituencies },
      constituencyType: "VIDHAN_SABHA",
    });
    if (count !== [...new Set(assemblyConstituencies.map(String))].length) {
      throw new ApiError(400, "All assemblyConstituencies must reference existing VIDHAN_SABHA constituencies");
    }
  }
}

export async function createConstituency(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  await validateConstituencyLinks(payload);

  const safe = pickFields(payload, CONST_FIELDS);
  safe.name = normalizeWhitespace(safe.name);
  safe.state = normalizeWhitespace(safe.state);
  safe.constituencyCode = safe.constituencyCode.trim().toUpperCase();

  const dupCode = await Constituency.exists({
    constituencyType: safe.constituencyType,
    state: safe.state,
    constituencyCode: safe.constituencyCode,
  }).collation({ locale: "en", strength: 2 });
  if (dupCode) throw new ApiError(409, "Constituency code already exists for this state and type");

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(`${safe.state}-${safe.name}`, (c) => Constituency.exists({ slug: c }));
  if (await Constituency.exists({ slug })) throw new ApiError(409, "Constituency slug already exists");

  const doc = await Constituency.create({
    ...safe,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return Constituency.findById(doc._id)
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateConstituency(id, payload, adminUserId) {
  const doc = await Constituency.findById(id);
  if (!doc) throw new ApiError(404, "Constituency not found");
  await assertValidDataSource(payload.dataSource);

  await validateConstituencyLinks({
    constituencyType: payload.constituencyType || doc.constituencyType,
    parliamentaryConstituency: payload.parliamentaryConstituency,
    assemblyConstituencies: payload.assemblyConstituencies,
    selfId: id,
  });

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await Constituency.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Constituency slug already exists");
    }
    doc.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, CONST_FIELDS);
  if (safeUpdates.name !== undefined) safeUpdates.name = normalizeWhitespace(safeUpdates.name);
  if (safeUpdates.state !== undefined) safeUpdates.state = normalizeWhitespace(safeUpdates.state);
  if (safeUpdates.constituencyCode !== undefined) {
    safeUpdates.constituencyCode = safeUpdates.constituencyCode.trim().toUpperCase();
  }

  const substantive = hasChanged(doc, safeUpdates, CONST_SENSITIVE);
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return Constituency.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyConstituency(id, verificationStatus, adminUserId) {
  const doc = await Constituency.findById(id);
  if (!doc) throw new ApiError(404, "Constituency not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(doc);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return Constituency.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setConstituencyStatus(id, isActive, adminUserId) {
  const doc = await Constituency.findById(id);
  if (!doc) throw new ApiError(404, "Constituency not found");
  doc.isActive = isActive;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteConstituency(id) {
  const doc = await Constituency.findById(id).lean();
  if (!doc) throw new ApiError(404, "Constituency not found");

  const [usedPol, usedRes, usedChild] = await Promise.all([
    PoliticianProfile.exists({ constituency: id }),
    ElectionResult.exists({ constituency: id }),
    Constituency.exists({ $or: [{ parliamentaryConstituency: id }, { assemblyConstituencies: id }] }),
  ]);
  if (usedPol || usedRes || usedChild) {
    throw new ApiError(409, "Cannot delete constituency referenced by politicians, results, or child constituencies");
  }
  await Constituency.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- C. Politician Profiles ----------
const POLITICIAN_FIELDS = [
  "fullName",
  "displayName",
  "dateOfBirth",
  "biography",
  "photo",
  "politicalParty",
  "partyHistory",
  "currentPosition",
  "isCurrentlyServing",
  "previousPositions",
  "constituency",
  "state",
  "house",
  "memberType",
  "firstElectedYear",
  "termStartDate",
  "termEndDate",
  "officialProfileUrl",
  "officialWebsite",
  "sourceName",
  "sourceUrl",
  "additionalSources",
  "dataSource",
  "isActive",
];
const POLITICIAN_SENSITIVE = POLITICIAN_FIELDS.filter((f) => f !== "isActive");

export async function listAdminPoliticians(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.house) filter.house = query.house;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [politicians, total] = await Promise.all([
    PoliticianProfile.find(filter)
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "constituency", select: "name slug state" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PoliticianProfile.countDocuments(filter),
  ]);
  return { politicians, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createPolitician(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  if (payload.politicalParty) {
    const p = await PoliticalParty.findById(payload.politicalParty).lean();
    if (!p) throw new ApiError(404, "Referenced political party not found");
  }
  if (payload.constituency) {
    const c = await Constituency.findById(payload.constituency).lean();
    if (!c) throw new ApiError(404, "Referenced constituency not found");
  }

  const fullName = normalizeWhitespace(payload.fullName);
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(fullName, (cand) => PoliticianProfile.exists({ slug: cand }));
  if (await PoliticianProfile.exists({ slug })) throw new ApiError(409, "Politician slug already exists");

  const doc = await PoliticianProfile.create({
    ...pickFields(payload, POLITICIAN_FIELDS),
    fullName,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return PoliticianProfile.findById(doc._id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "constituency", select: "name slug state" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updatePolitician(id, payload, adminUserId) {
  const doc = await PoliticianProfile.findById(id);
  if (!doc) throw new ApiError(404, "Politician profile not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.politicalParty) {
    const nextPartyDoc = await PoliticalParty.findById(payload.politicalParty).lean();
    if (!nextPartyDoc) throw new ApiError(404, "Referenced political party not found");
  }
  if (payload.constituency) {
    const c = await Constituency.findById(payload.constituency).lean();
    if (!c) throw new ApiError(404, "Referenced constituency not found");
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await PoliticianProfile.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Politician slug already exists");
    }
    doc.slug = nextSlug;
  }

  const nextStart = payload.termStartDate !== undefined ? payload.termStartDate : doc.termStartDate;
  const nextEnd = payload.termEndDate !== undefined ? payload.termEndDate : doc.termEndDate;
  if (nextStart && nextEnd && new Date(nextEnd) < new Date(nextStart)) {
    throw new ApiError(400, "termEndDate must be on or after termStartDate");
  }

  const safeUpdates = pickFields(payload, POLITICIAN_FIELDS);
  if (safeUpdates.fullName !== undefined) safeUpdates.fullName = normalizeWhitespace(safeUpdates.fullName);

  // Preserve historical party affiliation when switching current politicalParty without overwriting partyHistory
  if (
    Object.prototype.hasOwnProperty.call(safeUpdates, "politicalParty") &&
    doc.politicalParty &&
    String(doc.politicalParty) !== String(safeUpdates.politicalParty || "") &&
    !Object.prototype.hasOwnProperty.call(safeUpdates, "partyHistory")
  ) {
    const prevParty = await PoliticalParty.findById(doc.politicalParty).select("name").lean();
    if (prevParty) {
      doc.partyHistory.push({
        politicalParty: doc.politicalParty,
        partyNameSnapshot: prevParty.name,
        startDate: doc.termStartDate || doc.createdAt || null,
        endDate: new Date(),
        notes: "Historical party affiliation preserved upon party update",
      });
    }
  }

  // Validate position overlap across combined or replaced previousPositions
  if (Array.isArray(safeUpdates.previousPositions)) {
    const overlapErr = checkExclusivePositionsNoOverlap(safeUpdates.previousPositions);
    if (overlapErr) throw new ApiError(400, overlapErr);
  }

  const substantive = hasChanged(
    doc,
    safeUpdates,
    POLITICIAN_SENSITIVE,
    new Set(["dateOfBirth", "termStartDate", "termEndDate"])
  );
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return PoliticianProfile.findById(doc._id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "constituency", select: "name slug state" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyPolitician(id, verificationStatus, adminUserId) {
  const doc = await PoliticianProfile.findById(id);
  if (!doc) throw new ApiError(404, "Politician profile not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(doc);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return PoliticianProfile.findById(doc._id)
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "constituency", select: "name slug state" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setPoliticianStatus(id, isActive, adminUserId) {
  const doc = await PoliticianProfile.findById(id);
  if (!doc) throw new ApiError(404, "Politician profile not found");
  doc.isActive = isActive;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deletePolitician(id) {
  const doc = await PoliticianProfile.findById(id).lean();
  if (!doc) throw new ApiError(404, "Politician profile not found");

  const [usedRes, usedParl] = await Promise.all([
    ElectionResult.exists({ politician: id }),
    ParliamentaryRecord.exists({ politician: id }),
  ]);
  if (usedRes || usedParl) {
    throw new ApiError(409, "Cannot delete politician referenced by election results or parliamentary records");
  }
  await PoliticianProfile.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- D. Elections ----------
const ELECTION_FIELDS = [
  "name",
  "electionType",
  "state",
  "electionYear",
  "phase",
  "announcementDate",
  "pollingStartDate",
  "pollingEndDate",
  "countingDate",
  "resultPublicationDate",
  "totalConstituencies",
  "totalSeats",
  "status",
  "officialSourceUrl",
  "sourceName",
  "sourceUrl",
  "additionalSources",
  "dataSource",
  "isActive",
];
const ELECTION_SENSITIVE = ELECTION_FIELDS.filter((f) => f !== "isActive");

function assertMergedElectionDates(e) {
  const ann = e.announcementDate ? new Date(e.announcementDate) : null;
  const pStart = e.pollingStartDate ? new Date(e.pollingStartDate) : null;
  const pEnd = e.pollingEndDate ? new Date(e.pollingEndDate) : null;
  const cnt = e.countingDate ? new Date(e.countingDate) : null;
  const pub = e.resultPublicationDate ? new Date(e.resultPublicationDate) : null;

  if (ann && pStart && pStart < ann) throw new ApiError(400, "pollingStartDate must be on or after announcementDate");
  if (pStart && pEnd && pEnd < pStart) throw new ApiError(400, "pollingEndDate must be on or after pollingStartDate");
  if (pEnd && cnt && cnt < pEnd) throw new ApiError(400, "countingDate must be on or after pollingEndDate");
  if (cnt && pub && pub < cnt) throw new ApiError(400, "resultPublicationDate must be on or after countingDate");
}

export async function listAdminElections(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.electionType) filter.electionType = query.electionType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [elections, total] = await Promise.all([
    Election.find(filter)
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ electionYear: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Election.countDocuments(filter),
  ]);
  return { elections, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createElection(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  assertMergedElectionDates(payload);

  const name = normalizeWhitespace(payload.name);
  const state = payload.state ? normalizeWhitespace(payload.state) : "";

  const dup = await Election.exists({
    electionType: payload.electionType,
    state,
    electionYear: payload.electionYear,
    name,
  }).collation({ locale: "en", strength: 2 });
  if (dup) throw new ApiError(409, "Election already exists for this type, state, and year");

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(`${name}-${payload.electionYear}`, (c) => Election.exists({ slug: c }));
  if (await Election.exists({ slug })) throw new ApiError(409, "Election slug already exists");

  const doc = await Election.create({
    ...pickFields(payload, ELECTION_FIELDS),
    name,
    state,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return Election.findById(doc._id)
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateElection(id, payload, adminUserId) {
  const doc = await Election.findById(id);
  if (!doc) throw new ApiError(404, "Election not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await Election.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Election slug already exists");
    }
    doc.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, ELECTION_FIELDS);
  if (safeUpdates.name !== undefined) safeUpdates.name = normalizeWhitespace(safeUpdates.name);
  if (safeUpdates.state !== undefined) safeUpdates.state = normalizeWhitespace(safeUpdates.state);

  assertMergedElectionDates({
    announcementDate: safeUpdates.announcementDate ?? doc.announcementDate,
    pollingStartDate: safeUpdates.pollingStartDate ?? doc.pollingStartDate,
    pollingEndDate: safeUpdates.pollingEndDate ?? doc.pollingEndDate,
    countingDate: safeUpdates.countingDate ?? doc.countingDate,
    resultPublicationDate: safeUpdates.resultPublicationDate ?? doc.resultPublicationDate,
  });

  const substantive = hasChanged(
    doc,
    safeUpdates,
    ELECTION_SENSITIVE,
    new Set([
      "announcementDate",
      "pollingStartDate",
      "pollingEndDate",
      "countingDate",
      "resultPublicationDate",
    ])
  );
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return Election.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyElection(id, verificationStatus, adminUserId) {
  const doc = await Election.findById(id);
  if (!doc) throw new ApiError(404, "Election not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(doc);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return Election.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setElectionStatus(id, isActive, adminUserId) {
  const doc = await Election.findById(id);
  if (!doc) throw new ApiError(404, "Election not found");
  doc.isActive = isActive;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteElection(id) {
  const doc = await Election.findById(id).lean();
  if (!doc) throw new ApiError(404, "Election not found");

  const usedRes = await ElectionResult.exists({ election: id });
  if (usedRes) throw new ApiError(409, "Cannot delete election referenced by election results");

  await Election.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- E. Election Results ----------
const RESULT_FIELDS = [
  "election",
  "constituency",
  "candidateName",
  "politician",
  "politicalParty",
  "partyNameSnapshot",
  "seatNumber",
  "electoralUnit",
  "totalVotes",
  "voteShare",
  "position",
  "winningStatus",
  "marginOfVictory",
  "totalValidVotes",
  "resultDeclarationDate",
  "sourceName",
  "sourceUrl",
  "dataSource",
];

const EXPECTED_CONSTITUENCY_TYPE_BY_ELECTION = {
  LOK_SABHA: "LOK_SABHA",
  STATE_ASSEMBLY: "VIDHAN_SABHA",
  RAJYA_SABHA: "RAJYA_SABHA_REPRESENTATION",
};

const UNSUPPORTED_RESULT_ELECTION_MESSAGES = {
  PRESIDENTIAL:
    "Presidential elections use weighted electoral-college MP/MLA vote values that are not supported by constituency-based ElectionResult",
  LOCAL_BODY:
    "Local body ward/panchayat electoral units are not supported by ElectionResult",
};

async function assertResultIntegrity({
  electionDoc,
  constituencyDoc,
  politician,
  politicalParty,
  seatNumber,
  electoralUnit,
  totalVotes,
  totalValidVotes,
  position,
  winningStatus,
  selfId,
}) {
  const expectedConstType = EXPECTED_CONSTITUENCY_TYPE_BY_ELECTION[electionDoc.electionType];
  if (!expectedConstType) {
    throw new ApiError(
      400,
      UNSUPPORTED_RESULT_ELECTION_MESSAGES[electionDoc.electionType] ||
        `Result modelling for '${electionDoc.electionType}' elections is not supported`
    );
  }
  if (constituencyDoc.constituencyType !== expectedConstType) {
    throw new ApiError(
      400,
      `Election type '${electionDoc.electionType}' requires a '${expectedConstType}' constituency, received '${constituencyDoc.constituencyType}'`
    );
  }
  if (totalValidVotes !== undefined && totalValidVotes !== null && totalVotes > totalValidVotes) {
    throw new ApiError(400, "totalVotes cannot exceed totalValidVotes");
  }
  if (position === 1 && winningStatus !== "WON" && winningStatus !== "UNCONTESTED") {
    throw new ApiError(400, "Position 1 result must have winningStatus WON or UNCONTESTED");
  }
  if ((winningStatus === "WON" || winningStatus === "UNCONTESTED") && position !== 1) {
    throw new ApiError(400, "WON or UNCONTESTED result must have position 1 within its contested seat");
  }

  const isSingleWinnerType =
    electionDoc.electionType === "LOK_SABHA" || electionDoc.electionType === "STATE_ASSEMBLY";

  if (isSingleWinnerType) {
    if (seatNumber !== undefined && seatNumber !== null && seatNumber !== 1) {
      throw new ApiError(400, `${electionDoc.electionType} constituencies only support a single seat`);
    }
    if (position === 1) {
      const existingWinner = await ElectionResult.exists({
        election: electionDoc._id,
        constituency: constituencyDoc._id,
        position: 1,
        ...(selfId ? { _id: { $ne: selfId } } : {}),
      });
      if (existingWinner) {
        throw new ApiError(
          409,
          "A winning position 1 result already exists for this election and constituency"
        );
      }
    }
  } else if (electionDoc.electionType === "RAJYA_SABHA") {
    if (!Number.isInteger(seatNumber) || seatNumber < 1) {
      throw new ApiError(
        400,
        "RAJYA_SABHA election results require an explicit seatNumber (>= 1) to avoid ambiguous multi-seat results"
      );
    }
    if (
      electionDoc.totalSeats !== null &&
      electionDoc.totalSeats !== undefined &&
      seatNumber > electionDoc.totalSeats
    ) {
      throw new ApiError(
        400,
        `seatNumber ${seatNumber} exceeds election totalSeats (${electionDoc.totalSeats})`
      );
    }

    const seatResults = await ElectionResult.find({
      election: electionDoc._id,
      constituency: constituencyDoc._id,
      seatNumber,
      ...(selfId ? { _id: { $ne: selfId } } : {}),
    })
      .select("position winningStatus electoralUnit")
      .lean();

    if (position === 1 && seatResults.some((r) => r.position === 1)) {
      throw new ApiError(
        409,
        `A winning result already exists for seatNumber ${seatNumber} in this Rajya Sabha election`
      );
    }
    if (seatResults.some((r) => r.position === position)) {
      throw new ApiError(
        409,
        `Position ${position} is already recorded for seatNumber ${seatNumber} in this Rajya Sabha election`
      );
    }
    const isIncomingUncontested = winningStatus === "UNCONTESTED";
    const hasExistingUncontested = seatResults.some((r) => r.winningStatus === "UNCONTESTED");
    if ((isIncomingUncontested && seatResults.length > 0) || (!isIncomingUncontested && hasExistingUncontested)) {
      throw new ApiError(
        400,
        `Cannot combine UNCONTESTED outcome with competing candidates on seatNumber ${seatNumber}`
      );
    }

    const normalizedUnit = electoralUnit ? normalizeWhitespace(electoralUnit).toLowerCase() : "";
    if (normalizedUnit) {
      const conflictingUnit = seatResults.find(
        (r) => r.electoralUnit && normalizeWhitespace(r.electoralUnit).toLowerCase() !== normalizedUnit
      );
      if (conflictingUnit) {
        throw new ApiError(
          400,
          `Inconsistent electoralUnit for seatNumber ${seatNumber}: expected '${conflictingUnit.electoralUnit}'`
        );
      }
    }
  }

  if (politician) {
    const p = await PoliticianProfile.findById(politician).lean();
    if (!p) throw new ApiError(404, "Referenced politician not found");
  }
  if (politicalParty) {
    const party = await PoliticalParty.findById(politicalParty).lean();
    if (!party) throw new ApiError(404, "Referenced political party not found");
  }
}

export async function listAdminResults(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.election) filter.election = query.election;
  if (query.constituency) filter.constituency = query.constituency;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;

  const [results, total] = await Promise.all([
    ElectionResult.find(filter)
      .populate({ path: "election", select: "name slug electionYear" })
      .populate({ path: "constituency", select: "name slug state" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ElectionResult.countDocuments(filter),
  ]);
  return { results, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createResult(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const [elec, cDoc] = await Promise.all([
    Election.findById(payload.election).lean(),
    Constituency.findById(payload.constituency).lean(),
  ]);
  if (!elec) throw new ApiError(404, "Referenced election not found");
  if (!cDoc) throw new ApiError(404, "Referenced constituency not found");

  const safe = pickFields(payload, RESULT_FIELDS);
  safe.candidateName = normalizeWhitespace(safe.candidateName);
  safe.partyNameSnapshot = normalizeWhitespace(safe.partyNameSnapshot);

  await assertResultIntegrity({
    ...safe,
    electionDoc: elec,
    constituencyDoc: cDoc,
  });

  const dup = await ElectionResult.exists({
    election: safe.election,
    constituency: safe.constituency,
    candidateName: safe.candidateName,
  }).collation({ locale: "en", strength: 2 });
  if (dup) throw new ApiError(409, "Candidate result already exists for this election and constituency");

  const doc = await ElectionResult.create({
    ...safe,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return ElectionResult.findById(doc._id)
    .populate({ path: "election", select: "name slug electionYear" })
    .populate({ path: "constituency", select: "name slug state" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateResult(id, payload, adminUserId) {
  const doc = await ElectionResult.findById(id);
  if (!doc) throw new ApiError(404, "Election result not found");
  await assertValidDataSource(payload.dataSource);

  const targetElectionId = payload.election || doc.election;
  const targetConstId = payload.constituency || doc.constituency;
  const [elecDoc, constDoc] = await Promise.all([
    Election.findById(targetElectionId).lean(),
    Constituency.findById(targetConstId).lean(),
  ]);
  if (!elecDoc) throw new ApiError(404, "Referenced election not found");
  if (!constDoc) throw new ApiError(404, "Referenced constituency not found");

  const safeUpdates = pickFields(payload, RESULT_FIELDS);
  if (safeUpdates.candidateName !== undefined) {
    safeUpdates.candidateName = normalizeWhitespace(safeUpdates.candidateName);
  }
  if (safeUpdates.partyNameSnapshot !== undefined) {
    safeUpdates.partyNameSnapshot = normalizeWhitespace(safeUpdates.partyNameSnapshot);
  }

  await assertResultIntegrity({
    electionDoc: elecDoc,
    constituencyDoc: constDoc,
    politician: safeUpdates.politician !== undefined ? safeUpdates.politician : doc.politician,
    politicalParty: safeUpdates.politicalParty !== undefined ? safeUpdates.politicalParty : doc.politicalParty,
    seatNumber: safeUpdates.seatNumber !== undefined ? safeUpdates.seatNumber : doc.seatNumber,
    electoralUnit: safeUpdates.electoralUnit !== undefined ? safeUpdates.electoralUnit : doc.electoralUnit,
    totalVotes: safeUpdates.totalVotes !== undefined ? safeUpdates.totalVotes : doc.totalVotes,
    totalValidVotes: safeUpdates.totalValidVotes !== undefined ? safeUpdates.totalValidVotes : doc.totalValidVotes,
    position: safeUpdates.position !== undefined ? safeUpdates.position : doc.position,
    winningStatus: safeUpdates.winningStatus !== undefined ? safeUpdates.winningStatus : doc.winningStatus,
    selfId: id,
  });

  const substantive = hasChanged(doc, safeUpdates, RESULT_FIELDS, new Set(["resultDeclarationDate"]));
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return ElectionResult.findById(doc._id)
    .populate({ path: "election", select: "name slug electionYear" })
    .populate({ path: "constituency", select: "name slug state" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyResult(id, verificationStatus, adminUserId) {
  const doc = await ElectionResult.findById(id);
  if (!doc) throw new ApiError(404, "Election result not found");
  if (verificationStatus === "VERIFIED") {
    assertVerifiableSources(doc);
    if (doc.winningStatus === "UNKNOWN") {
      throw new ApiError(
        400,
        "Incomplete election result with winningStatus 'UNKNOWN' cannot be verified for public display"
      );
    }
    const [elecDoc, constDoc] = await Promise.all([
      Election.findById(doc.election).lean(),
      Constituency.findById(doc.constituency).lean(),
    ]);
    if (!elecDoc || !constDoc) {
      throw new ApiError(400, "Result references missing election or constituency");
    }
    await assertResultIntegrity({
      electionDoc: elecDoc,
      constituencyDoc: constDoc,
      politician: doc.politician,
      politicalParty: doc.politicalParty,
      seatNumber: doc.seatNumber,
      electoralUnit: doc.electoralUnit,
      totalVotes: doc.totalVotes,
      totalValidVotes: doc.totalValidVotes,
      position: doc.position,
      winningStatus: doc.winningStatus,
      selfId: doc._id,
    });
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return ElectionResult.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function deleteResult(id) {
  const deleted = await ElectionResult.findByIdAndDelete(id);
  if (!deleted) throw new ApiError(404, "Election result not found");
  return { deleted: true };
}

// ---------- F. Parliamentary Records ----------
const PARL_FIELDS = [
  "politician",
  "politicianNameSnapshot",
  "house",
  "session",
  "parliamentaryTerm",
  "recordType",
  "subject",
  "description",
  "date",
  "billReference",
  "debateReference",
  "attendanceValue",
  "attendanceUnit",
  "questionsAsked",
  "billsIntroduced",
  "billsParticipatedIn",
  "sourceName",
  "sourceUrl",
  "dataSource",
];

export async function listAdminParliamentaryRecords(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.politician) filter.politician = query.politician;
  if (query.house) filter.house = query.house;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;

  const [records, total] = await Promise.all([
    ParliamentaryRecord.find(filter)
      .populate({ path: "politician", select: "fullName slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ParliamentaryRecord.countDocuments(filter),
  ]);
  return { records, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createParliamentaryRecord(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);
  const pol = await PoliticianProfile.findById(payload.politician).lean();
  if (!pol) throw new ApiError(404, "Referenced politician profile not found");

  const safe = pickFields(payload, PARL_FIELDS);
  if (!safe.politicianNameSnapshot) safe.politicianNameSnapshot = pol.fullName;
  safe.session = normalizeWhitespace(safe.session);
  safe.subject = normalizeWhitespace(safe.subject);

  const doc = await ParliamentaryRecord.create({
    ...safe,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return ParliamentaryRecord.findById(doc._id)
    .populate({ path: "politician", select: "fullName slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateParliamentaryRecord(id, payload, adminUserId) {
  const doc = await ParliamentaryRecord.findById(id);
  if (!doc) throw new ApiError(404, "Parliamentary record not found");
  await assertValidDataSource(payload.dataSource);

  if (payload.politician) {
    const pol = await PoliticianProfile.findById(payload.politician).lean();
    if (!pol) throw new ApiError(404, "Referenced politician profile not found");
  }

  const safeUpdates = pickFields(payload, PARL_FIELDS);
  if (safeUpdates.session !== undefined) safeUpdates.session = normalizeWhitespace(safeUpdates.session);
  if (safeUpdates.subject !== undefined) safeUpdates.subject = normalizeWhitespace(safeUpdates.subject);

  const substantive = hasChanged(doc, safeUpdates, PARL_FIELDS, new Set(["date"]));
  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return ParliamentaryRecord.findById(doc._id)
    .populate({ path: "politician", select: "fullName slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyParliamentaryRecord(id, verificationStatus, adminUserId) {
  const doc = await ParliamentaryRecord.findById(id);
  if (!doc) throw new ApiError(404, "Parliamentary record not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(doc);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return ParliamentaryRecord.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function deleteParliamentaryRecord(id) {
  const deleted = await ParliamentaryRecord.findByIdAndDelete(id);
  if (!deleted) throw new ApiError(404, "Parliamentary record not found");
  return { deleted: true };
}

// ---------- G. Government Policies ----------
const POLICY_FIELDS = [
  "title",
  "summary",
  "detailedDescription",
  "policyType",
  "implementingMinistry",
  "department",
  "governmentLevel",
  "launchDate",
  "effectiveDate",
  "endDate",
  "objectives",
  "targetBeneficiaries",
  "policyStatus",
  "eligibilitySummary",
  "implementationDetails",
  "officialDocumentUrl",
  "sourceName",
  "sourceUrl",
  "additionalSources",
  "dataSource",
  "relatedIndicators",
  "isActive",
];
const POLICY_SENSITIVE = POLICY_FIELDS.filter((f) => f !== "isActive");

export async function listAdminPolicies(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.policyType) filter.policyType = query.policyType;
  if (query.governmentLevel) filter.governmentLevel = query.governmentLevel;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [policies, total] = await Promise.all([
    GovernmentPolicy.find(filter)
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GovernmentPolicy.countDocuments(filter),
  ]);
  return { policies, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createPolicy(payload, adminUserId) {
  await assertValidDataSource(payload.dataSource);

  if (Array.isArray(payload.relatedIndicators) && payload.relatedIndicators.length > 0) {
    const slugs = [...new Set(payload.relatedIndicators.map((s) => s.trim().toLowerCase()))];
    const count = await Indicator.countDocuments({ slug: { $in: slugs }, isActive: true });
    if (count !== slugs.length) throw new ApiError(400, "All relatedIndicators must reference existing active indicators");
  }

  const title = normalizeWhitespace(payload.title);
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(title, (c) => GovernmentPolicy.exists({ slug: c }));
  if (await GovernmentPolicy.exists({ slug })) throw new ApiError(409, "Policy slug already exists");

  const doc = await GovernmentPolicy.create({
    ...pickFields(payload, POLICY_FIELDS),
    title,
    slug,
    versionNumber: 1,
    versionHistory: [],
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return GovernmentPolicy.findById(doc._id)
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updatePolicy(id, payload, adminUserId) {
  const doc = await GovernmentPolicy.findById(id);
  if (!doc) throw new ApiError(404, "Government policy not found");
  await assertValidDataSource(payload.dataSource);

  if (Array.isArray(payload.relatedIndicators) && payload.relatedIndicators.length > 0) {
    const slugs = [...new Set(payload.relatedIndicators.map((s) => s.trim().toLowerCase()))];
    const count = await Indicator.countDocuments({ slug: { $in: slugs }, isActive: true });
    if (count !== slugs.length) throw new ApiError(400, "All relatedIndicators must reference existing active indicators");
  }

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await GovernmentPolicy.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Policy slug already exists");
    }
    doc.slug = nextSlug;
  }

  const nextLaunch = payload.launchDate ?? doc.launchDate;
  const nextEff = payload.effectiveDate ?? doc.effectiveDate;
  const nextEnd = payload.endDate ?? doc.endDate;
  if (nextLaunch && nextEnd && new Date(nextEnd) < new Date(nextLaunch)) {
    throw new ApiError(400, "endDate must be on or after launchDate");
  }
  if (nextEff && nextEnd && new Date(nextEnd) < new Date(nextEff)) {
    throw new ApiError(400, "endDate must be on or after effectiveDate");
  }

  const safeUpdates = pickFields(payload, POLICY_FIELDS);
  if (safeUpdates.title !== undefined) safeUpdates.title = normalizeWhitespace(safeUpdates.title);

  const substantive = hasChanged(
    doc,
    safeUpdates,
    POLICY_SENSITIVE,
    new Set(["launchDate", "effectiveDate", "endDate"])
  );

  // Snapshot historical version before applying substantive edits
  if (substantive) {
    doc.versionHistory.push({
      versionNumber: doc.versionNumber,
      summary: doc.summary,
      policyStatus: doc.policyStatus,
      effectiveDate: doc.effectiveDate,
      officialDocumentUrl: doc.officialDocumentUrl,
      sourceUrl: doc.sourceUrl,
      recordedAt: new Date(),
    });
    doc.versionNumber += 1;
  }

  Object.assign(doc, safeUpdates);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();

  return GovernmentPolicy.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyPolicy(id, verificationStatus, adminUserId) {
  const doc = await GovernmentPolicy.findById(id);
  if (!doc) throw new ApiError(404, "Government policy not found");
  if (verificationStatus === "VERIFIED") assertVerifiableSources(doc);

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();

  return GovernmentPolicy.findById(doc._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setPolicyStatus(id, isActive, adminUserId) {
  const doc = await GovernmentPolicy.findById(id);
  if (!doc) throw new ApiError(404, "Government policy not found");
  doc.isActive = isActive;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deletePolicy(id) {
  const deleted = await GovernmentPolicy.findByIdAndDelete(id);
  if (!deleted) throw new ApiError(404, "Government policy not found");
  return { deleted: true };
}

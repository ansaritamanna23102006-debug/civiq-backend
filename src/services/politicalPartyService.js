import PoliticalParty from "../models/PoliticalParty.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  CRP_CABINET_MINISTERS,
  CRP_MINISTERS_OF_STATE,
  CRP_MOS_INDEPENDENT_CHARGE,
  CRP_PRIME_MINISTER,
  CRP_REVISION_NOTES,
  getRulingPartySummaryCounts,
  isRulingPartyRecord,
  RULING_PARTY_DESIGNATION,
  RULING_PARTY_SOURCE_DOC,
} from "../data/rulingPartyCouncilData.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function attachRulingContextIfMatched(party) {
  if (!party || !isRulingPartyRecord(party)) {
    return party;
  }
  return {
    ...party,
    rulingContext: {
      isCurrentRulingPartyAsOfDate: true,
      reportedAsOf: RULING_PARTY_SOURCE_DOC.reportedAsOf,
      coalitionName: RULING_PARTY_DESIGNATION.coalitionName,
      effectiveTerm: RULING_PARTY_DESIGNATION.effectiveTerm,
      sourceDocument: {
        filename: RULING_PARTY_SOURCE_DOC.filename,
        title: RULING_PARTY_SOURCE_DOC.title,
        reportedAsOf: RULING_PARTY_SOURCE_DOC.reportedAsOf,
        attributionNotice: RULING_PARTY_SOURCE_DOC.attributionNotice,
      },
      councilCounts: getRulingPartySummaryCounts(),
    },
  };
}

export async function listPublicParties(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = { isActive: true, verificationStatus: "VERIFIED" };
  if (query.partyType) filter.partyType = query.partyType;
  if (query.recognitionStatus) filter.recognitionStatus = query.recognitionStatus;
  if (query.registrationStatus) filter.registrationStatus = query.registrationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const allowedSorts = ["name", "foundingDate", "updatedAt"];
  const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : "name";
  const sortDir = query.sortOrder === "desc" ? -1 : 1;

  const [parties, total] = await Promise.all([
    PoliticalParty.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .lean(),
    PoliticalParty.countDocuments(filter),
  ]);

  return {
    parties: parties.map(attachRulingContextIfMatched),
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicPartyBySlug(slug) {
  const party = await PoliticalParty.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!party) throw new ApiError(404, "Political party not found");
  return attachRulingContextIfMatched(party);
}

export async function getCurrentRulingPartyOverview() {
  const partyRecord = await PoliticalParty.findOne({
    $or: [
      { slug: { $in: RULING_PARTY_DESIGNATION.partySlugs } },
      { abbreviation: RULING_PARTY_DESIGNATION.abbreviation },
    ],
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean()
    .catch(() => null);

  return {
    sourceDocument: RULING_PARTY_SOURCE_DOC,
    rulingDesignation: RULING_PARTY_DESIGNATION,
    partyRecord: partyRecord || null,
    summary: getRulingPartySummaryCounts(),
    revisionNotes: CRP_REVISION_NOTES,
    primeMinister: CRP_PRIME_MINISTER,
    cabinetMinisters: CRP_CABINET_MINISTERS,
    ministersOfStateIndependentCharge: CRP_MOS_INDEPENDENT_CHARGE,
    ministersOfState: CRP_MINISTERS_OF_STATE,
  };
}

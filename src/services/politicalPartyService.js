import PoliticalParty from "../models/PoliticalParty.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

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
    parties,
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
  return party;
}

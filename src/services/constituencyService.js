import Constituency from "../models/Constituency.js";
import Election from "../models/Election.js";
import ElectionResult from "../models/ElectionResult.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPublicConstituencies(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = { isActive: true, verificationStatus: "VERIFIED" };
  if (query.state) filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
  if (query.district) filter.district = new RegExp(`^${escapeRegex(query.district.trim())}$`, "i");
  if (query.constituencyType) filter.constituencyType = query.constituencyType;
  if (query.reservationType) filter.reservationType = query.reservationType;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [constituencies, total] = await Promise.all([
    Constituency.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "parliamentaryConstituency", select: "name slug constituencyCode state" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ state: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Constituency.countDocuments(filter),
  ]);

  return {
    constituencies,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicConstituencyBySlug(slug) {
  const constituency = await Constituency.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "parliamentaryConstituency", select: "name slug constituencyCode state" })
    .populate({ path: "assemblyConstituencies", select: "name slug constituencyCode reservationType" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!constituency) throw new ApiError(404, "Constituency not found");
  return constituency;
}

export async function getPublicConstituencyResultsBySlug(slug, query = {}) {
  const constituency = await Constituency.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .lean();
  if (!constituency) throw new ApiError(404, "Constituency not found");

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const verifiedElections = await Election.find({
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select("_id electionType")
    .lean();
  const rsElectionIds = verifiedElections
    .filter((e) => e.electionType === "RAJYA_SABHA")
    .map((e) => e._id);

  if (query.winningStatus === "UNKNOWN") {
    return {
      constituency,
      results: [],
      pagination: { page, limit, total: 0, totalPages: 0 },
    };
  }

  const filter = {
    constituency: constituency._id,
    verificationStatus: "VERIFIED",
    winningStatus: query.winningStatus || { $ne: "UNKNOWN" },
    election: { $in: verifiedElections.map((e) => e._id) },
    ...(rsElectionIds.length > 0
      ? { $or: [{ election: { $nin: rsElectionIds } }, { seatNumber: { $gte: 1 } }] }
      : {}),
  };

  const [results, total] = await Promise.all([
    ElectionResult.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "election", select: "name slug electionType electionYear status" })
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .sort({ resultDeclarationDate: -1, position: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ElectionResult.countDocuments(filter),
  ]);

  return {
    constituency,
    results,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

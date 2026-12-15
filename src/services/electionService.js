import Constituency from "../models/Constituency.js";
import Election from "../models/Election.js";
import ElectionResult from "../models/ElectionResult.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPublicElections(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = { isActive: true, verificationStatus: "VERIFIED" };
  if (query.electionType) filter.electionType = query.electionType;
  if (query.status) filter.status = query.status;
  if (query.year || query.electionYear) {
    filter.electionYear = Number.parseInt(query.electionYear || query.year, 10);
  }
  if (query.state) filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [elections, total] = await Promise.all([
    Election.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ electionYear: -1, announcementDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Election.countDocuments(filter),
  ]);

  return {
    elections,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicElectionBySlug(slug) {
  const election = await Election.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!election) throw new ApiError(404, "Election not found");
  return election;
}

export async function getPublicElectionResultsBySlug(slug, query = {}) {
  const election = await getPublicElectionBySlug(slug);
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const verifiedConsts = await Constituency.find({
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select("_id")
    .lean();

  const filter = {
    election: election._id,
    verificationStatus: "VERIFIED",
    winningStatus: { $ne: "UNKNOWN" },
    constituency: { $in: verifiedConsts.map((c) => c._id) },
    ...(election.electionType === "RAJYA_SABHA" ? { seatNumber: { $gte: 1 } } : {}),
  };
  if (query.winnerOnly === "true") filter.winningStatus = { $in: ["WON", "UNCONTESTED"] };

  const [results, total] = await Promise.all([
    ElectionResult.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "constituency", select: "name slug constituencyCode state reservationType" })
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "politician", select: "fullName slug" })
      .sort({ position: 1, totalVotes: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ElectionResult.countDocuments(filter),
  ]);

  return {
    election,
    results,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

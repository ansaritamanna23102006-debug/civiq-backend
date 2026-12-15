import mongoose from "mongoose";
import Constituency from "../models/Constituency.js";
import Election from "../models/Election.js";
import ElectionResult from "../models/ElectionResult.js";
import PoliticalParty from "../models/PoliticalParty.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPublicResults(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const [verifiedElections, verifiedConsts] = await Promise.all([
    Election.find({ isActive: true, verificationStatus: "VERIFIED" })
      .select("_id electionType")
      .lean(),
    Constituency.find({ isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean(),
  ]);
  const rsElectionIds = verifiedElections
    .filter((e) => e.electionType === "RAJYA_SABHA")
    .map((e) => e._id);

  if (query.winningStatus === "UNKNOWN") {
    return { results: [], pagination: { page, limit, total: 0, totalPages: 0 } };
  }

  const filter = {
    verificationStatus: "VERIFIED",
    winningStatus: { $ne: "UNKNOWN" },
    election: { $in: verifiedElections.map((e) => e._id) },
    constituency: { $in: verifiedConsts.map((c) => c._id) },
    ...(rsElectionIds.length > 0
      ? { $or: [{ election: { $nin: rsElectionIds } }, { seatNumber: { $gte: 1 } }] }
      : {}),
  };

  if (query.election) {
    const raw = String(query.election).trim();
    const doc = mongoose.Types.ObjectId.isValid(raw)
      ? await Election.findOne({ _id: raw, isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean()
      : await Election.findOne({ slug: raw.toLowerCase(), isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean();
    if (!doc) return { results: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.election = doc._id;
  }

  if (query.constituency || query.state) {
    const cFilter = { isActive: true, verificationStatus: "VERIFIED" };
    if (query.state) cFilter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
    if (query.constituency) {
      const rawC = String(query.constituency).trim();
      if (mongoose.Types.ObjectId.isValid(rawC)) cFilter._id = rawC;
      else cFilter.slug = rawC.toLowerCase();
    }
    const matchingConsts = await Constituency.find(cFilter).select("_id").lean();
    if (matchingConsts.length === 0) {
      return { results: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.constituency = { $in: matchingConsts.map((c) => c._id) };
  }

  if (query.party) {
    const rawP = String(query.party).trim();
    const pDoc = mongoose.Types.ObjectId.isValid(rawP)
      ? await PoliticalParty.findOne({ _id: rawP, isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean()
      : await PoliticalParty.findOne({ slug: rawP.toLowerCase(), isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean();
    if (!pDoc) return { results: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politicalParty = pDoc._id;
  }

  if (query.candidate) filter.candidateName = new RegExp(escapeRegex(query.candidate.trim()), "i");
  if (query.winningStatus) filter.winningStatus = query.winningStatus;
  if (query.winnerOnly === "true") filter.winningStatus = { $in: ["WON", "UNCONTESTED"] };

  const [results, total] = await Promise.all([
    ElectionResult.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "election", select: "name slug electionType electionYear" })
      .populate({ path: "constituency", select: "name slug constituencyCode state" })
      .populate({ path: "politicalParty", select: "name slug abbreviation" })
      .populate({ path: "politician", select: "fullName slug" })
      .sort({ resultDeclarationDate: -1, position: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ElectionResult.countDocuments(filter),
  ]);

  return {
    results,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicResultById(id) {
  const result = await ElectionResult.findOne({ _id: id, verificationStatus: "VERIFIED" })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "election", select: "name slug electionType electionYear isActive verificationStatus" })
    .populate({ path: "constituency", select: "name slug constituencyCode state isActive verificationStatus" })
    .populate({ path: "politicalParty", select: "name slug abbreviation" })
    .populate({ path: "politician", select: "fullName slug" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (
    !result ||
    result.winningStatus === "UNKNOWN" ||
    !result.election ||
    result.election.isActive === false ||
    result.election.verificationStatus !== "VERIFIED" ||
    (result.election.electionType === "RAJYA_SABHA" && !(result.seatNumber >= 1)) ||
    !result.constituency ||
    result.constituency.isActive === false ||
    result.constituency.verificationStatus !== "VERIFIED"
  ) {
    throw new ApiError(404, "Election result not found");
  }

  return result;
}

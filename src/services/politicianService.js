import mongoose from "mongoose";
import Constituency from "../models/Constituency.js";
import ParliamentaryRecord from "../models/ParliamentaryRecord.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizePoliticianRelations(pol) {
  const cleaned = { ...pol };
  if (cleaned.politicalParty && (cleaned.politicalParty.isActive === false || cleaned.politicalParty.verificationStatus !== "VERIFIED")) {
    cleaned.politicalParty = null;
  }
  if (cleaned.constituency && (cleaned.constituency.isActive === false || cleaned.constituency.verificationStatus !== "VERIFIED")) {
    cleaned.constituency = null;
  }
  return cleaned;
}

export async function listPublicPoliticians(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = { isActive: true, verificationStatus: "VERIFIED" };
  if (query.state) filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
  if (query.house) filter.house = query.house;
  if (query.memberType) filter.memberType = query.memberType;
  if (query.currentPosition) {
    filter.currentPosition = new RegExp(escapeRegex(query.currentPosition.trim()), "i");
  }
  if (query.search) filter.$text = { $search: query.search.trim() };

  if (query.party) {
    const raw = String(query.party).trim();
    const partyDoc = mongoose.Types.ObjectId.isValid(raw)
      ? await PoliticalParty.findOne({ _id: raw, isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean()
      : await PoliticalParty.findOne({ slug: raw.toLowerCase(), isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean();
    if (!partyDoc) return { politicians: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politicalParty = partyDoc._id;
  }

  if (query.constituency) {
    const rawC = String(query.constituency).trim();
    const cDoc = mongoose.Types.ObjectId.isValid(rawC)
      ? await Constituency.findOne({ _id: rawC, isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean()
      : await Constituency.findOne({ slug: rawC.toLowerCase(), isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean();
    if (!cDoc) return { politicians: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.constituency = cDoc._id;
  }

  const allowedSorts = ["fullName", "firstElectedYear", "updatedAt"];
  const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : "fullName";
  const sortDir = query.sortOrder === "desc" ? -1 : 1;

  const [politicians, total] = await Promise.all([
    PoliticianProfile.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "politicalParty", select: "name slug abbreviation partyType isActive verificationStatus" })
      .populate({ path: "constituency", select: "name slug state constituencyType isActive verificationStatus" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .lean(),
    PoliticianProfile.countDocuments(filter),
  ]);

  return {
    politicians: politicians.map(sanitizePoliticianRelations),
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicPoliticianBySlug(slug) {
  const politician = await PoliticianProfile.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "politicalParty", select: "name slug abbreviation partyType isActive verificationStatus" })
    .populate({ path: "constituency", select: "name slug constituencyCode state constituencyType isActive verificationStatus" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (!politician) throw new ApiError(404, "Politician profile not found");

  const parliamentaryRecords = await ParliamentaryRecord.find({
    politician: politician._id,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .sort({ date: -1, updatedAt: -1 })
    .limit(20)
    .lean();

  return {
    politician: sanitizePoliticianRelations(politician),
    parliamentaryRecords,
  };
}

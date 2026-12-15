import mongoose from "mongoose";
import ParliamentaryRecord from "../models/ParliamentaryRecord.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPublicParliamentaryRecords(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const activePols = await PoliticianProfile.find({ isActive: true, verificationStatus: "VERIFIED" })
    .select("_id")
    .lean();
  const filter = {
    verificationStatus: "VERIFIED",
    politician: { $in: activePols.map((p) => p._id) },
  };

  if (query.politician) {
    const rawP = String(query.politician).trim();
    const pDoc = mongoose.Types.ObjectId.isValid(rawP)
      ? await PoliticianProfile.findOne({ _id: rawP, isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean()
      : await PoliticianProfile.findOne({ slug: rawP.toLowerCase(), isActive: true, verificationStatus: "VERIFIED" }).select("_id").lean();
    if (!pDoc) return { records: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    filter.politician = pDoc._id;
  }

  if (query.house) filter.house = query.house;
  if (query.session) filter.session = new RegExp(escapeRegex(query.session.trim()), "i");
  if (query.parliamentaryTerm) {
    filter.parliamentaryTerm = new RegExp(escapeRegex(query.parliamentaryTerm.trim()), "i");
  }
  if (query.recordType) filter.recordType = query.recordType;
  if (query.fromDate || query.toDate) {
    filter.date = {};
    if (query.fromDate) filter.date.$gte = new Date(query.fromDate);
    if (query.toDate) filter.date.$lte = new Date(query.toDate);
  }
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [records, total] = await Promise.all([
    ParliamentaryRecord.find(filter)
      .select(PUBLIC_PROJECTION)
      .populate({ path: "politician", select: "fullName slug house memberType" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .sort({ date: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ParliamentaryRecord.countDocuments(filter),
  ]);

  return {
    records,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function getPublicParliamentaryRecordById(id) {
  const record = await ParliamentaryRecord.findOne({ _id: id, verificationStatus: "VERIFIED" })
    .select(PUBLIC_PROJECTION)
    .populate({ path: "politician", select: "fullName slug house isActive verificationStatus" })
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .lean();

  if (
    !record ||
    !record.politician ||
    record.politician.isActive === false ||
    record.politician.verificationStatus !== "VERIFIED"
  ) {
    throw new ApiError(404, "Parliamentary record not found");
  }

  return record;
}

export async function getPoliticianParliamentaryRecordsBySlug(slug, query = {}) {
  const politician = await PoliticianProfile.findOne({
    slug: slug.toLowerCase(),
    isActive: true,
    verificationStatus: "VERIFIED",
  })
    .select(PUBLIC_PROJECTION)
    .lean();

  if (!politician) throw new ApiError(404, "Politician profile not found");
  const result = await listPublicParliamentaryRecords({
    ...query,
    politician: String(politician._id),
  });
  return { politician, ...result };
}

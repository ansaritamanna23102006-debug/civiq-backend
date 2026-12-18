import mongoose from "mongoose";
import EconomicReport from "../models/EconomicReport.js";
import EconomyCategory from "../models/EconomyCategory.js";
import Indicator from "../models/Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function listPublishedEconomicReports(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const activeCategories = await EconomyCategory.find({ isActive: true }).select("_id").lean();
  const filter = {
    status: NEWS_STATUSES.PUBLISHED,
    category: { $in: activeCategories.map((c) => c._id) },
  };

  if (query.category) {
    const raw = String(query.category).trim();
    const matched = mongoose.Types.ObjectId.isValid(raw)
      ? await EconomyCategory.findOne({ _id: raw, isActive: true }).select("_id").lean()
      : await EconomyCategory.findOne({ slug: raw.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matched) {
      return { reports: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = matched._id;
  }

  if (query.reportType) filter.reportType = query.reportType;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [reports, total] = await Promise.all([
    EconomicReport.find(filter)
      .select("-createdBy -updatedBy -__v")
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "relatedSectors", select: "name slug isActive" })
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    EconomicReport.countDocuments(filter),
  ]);

  const sanitizedReports = reports.map((r) => ({
    ...r,
    relatedSectors: (r.relatedSectors || []).filter((s) => s && s.isActive !== false),
  }));

  return {
    reports: sanitizedReports,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getPublishedEconomicReportBySlug(slug) {
  const report = await EconomicReport.findOne({
    slug: slug.toLowerCase(),
    status: NEWS_STATUSES.PUBLISHED,
  })
    .select("-createdBy -updatedBy -__v")
    .populate({ path: "category", select: "name slug description icon isActive" })
    .populate({ path: "relatedSectors", select: "name slug description isActive" })
    .lean();

  if (!report || !report.category || report.category.isActive === false) {
    throw new ApiError(404, "Economic report not found");
  }

  let linkedIndicators = [];
  if (Array.isArray(report.relatedIndicators) && report.relatedIndicators.length > 0) {
    linkedIndicators = await Indicator.find({
      slug: { $in: report.relatedIndicators },
      isActive: true,
      verificationStatus: "VERIFIED",
    })
      .select(PUBLIC_PROJECTION)
      .lean();
  }

  return {
    report: {
      ...report,
      relatedSectors: (report.relatedSectors || []).filter((s) => s && s.isActive !== false),
    },
    linkedIndicators,
  };
}

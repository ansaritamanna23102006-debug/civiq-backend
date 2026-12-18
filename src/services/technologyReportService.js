import mongoose from "mongoose";
import Indicator from "../models/Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import TechnologyCategory from "../models/TechnologyCategory.js";
import TechnologyReport from "../models/TechnologyReport.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function sanitizeReportRelations(report) {
  return {
    ...report,
    relatedOrganizations: (report.relatedOrganizations || []).filter(
      (o) => o && o.isActive !== false && o.verificationStatus === "VERIFIED"
    ),
    relatedInitiatives: (report.relatedInitiatives || []).filter(
      (i) => i && i.isActive !== false && i.verificationStatus === "VERIFIED"
    ),
  };
}

export async function listPublicTechReports(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const activeCategories = await TechnologyCategory.find({ isActive: true }).select("_id").lean();
  const filter = {
    status: NEWS_STATUSES.PUBLISHED,
    category: { $in: activeCategories.map((c) => c._id) },
  };

  if (query.category) {
    const rawCat = String(query.category).trim();
    const matchedCat = mongoose.Types.ObjectId.isValid(rawCat)
      ? await TechnologyCategory.findOne({ _id: rawCat, isActive: true }).select("_id").lean()
      : await TechnologyCategory.findOne({ slug: rawCat.toLowerCase(), isActive: true })
          .select("_id")
          .lean();
    if (!matchedCat) {
      return { reports: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    filter.category = matchedCat._id;
  }

  if (query.reportType) filter.reportType = query.reportType;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [reports, total] = await Promise.all([
    TechnologyReport.find(filter)
      .select("-createdBy -updatedBy -__v")
      .populate({ path: "category", select: "name slug icon" })
      .populate({
        path: "relatedOrganizations",
        select: "name slug organizationType isActive verificationStatus",
      })
      .populate({
        path: "relatedInitiatives",
        select: "title slug initiativeType status isActive verificationStatus",
      })
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyReport.countDocuments(filter),
  ]);

  return {
    reports: reports.map(sanitizeReportRelations),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function getPublicTechReportBySlug(slug) {
  const report = await TechnologyReport.findOne({
    slug: slug.toLowerCase(),
    status: NEWS_STATUSES.PUBLISHED,
  })
    .select("-createdBy -updatedBy -__v")
    .populate({ path: "category", select: "name slug description icon isActive" })
    .populate({
      path: "relatedOrganizations",
      select: "name slug organizationType headquarters website isActive verificationStatus",
    })
    .populate({
      path: "relatedInitiatives",
      select: "title slug initiativeType status isActive verificationStatus",
    })
    .lean();

  if (!report || !report.category || report.category.isActive === false) {
    throw new ApiError(404, "Technology report not found");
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
    report: sanitizeReportRelations(report),
    linkedIndicators,
  };
}

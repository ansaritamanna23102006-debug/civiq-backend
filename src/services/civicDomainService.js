import mongoose from "mongoose";
import DataSource from "../models/DataSource.js";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";
import { getIndicatorDetailBySlug, getIndicatorHistory } from "./indicatorService.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

function buildPagination(query = {}, defaultLimit = 10) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function validateDateOrder({ launchDate, endDate }) {
  if (launchDate && endDate && new Date(endDate) < new Date(launchDate)) {
    throw new ApiError(400, "endDate must be on or after launchDate");
  }
}

export function createCivicDomainService(config) {
  const {
    label,
    CategoryModel,
    defaultCategories,
    InstitutionModel = null,
    InitiativeModel,
    ReportModel,
    indicatorCategorySlugs,
    extraInstitutionFields = [],
    extraInitiativeFields = [],
    extraReportFields = [],
  } = config;

  const CATEGORY_FIELDS = ["name", "description", "icon", "displayOrder", "isActive"];
  const INSTITUTION_FIELDS = [
    "name",
    "institutionType",
    "description",
    "category",
    "state",
    "city",
    "address",
    "website",
    "officialSourceUrl",
    "establishedYear",
    "ownershipType",
    ...extraInstitutionFields,
    "sourceName",
    "sourceUrl",
    "dataSource",
    "isActive",
  ];
  const INSTITUTION_SENSITIVE_FIELDS = INSTITUTION_FIELDS.filter((f) => f !== "isActive");

  const INITIATIVE_FIELDS = [
    "title",
    "description",
    "detailedDescription",
    "category",
    "initiativeType",
    "implementingOrganization",
    "launchDate",
    "endDate",
    "objectives",
    "outcomes",
    ...extraInitiativeFields,
    "sourceName",
    "sourceUrl",
    "additionalSources",
    "dataSource",
    "status",
    "isFeatured",
    "isActive",
  ];
  const INITIATIVE_SENSITIVE_FIELDS = INITIATIVE_FIELDS.filter(
    (f) => f !== "isFeatured" && f !== "isActive"
  );

  const REPORT_FIELDS = [
    "title",
    "summary",
    "content",
    "category",
    "reportType",
    "keyFindings",
    "background",
    "importance",
    "challenges",
    ...extraReportFields,
    ...(InstitutionModel ? ["relatedInstitutions"] : []),
    "relatedInitiatives",
    "relatedIndicators",
    "sources",
  ];

  async function resolveActiveCategoryFilter(rawCat) {
    if (mongoose.Types.ObjectId.isValid(rawCat)) {
      return CategoryModel.findOne({ _id: rawCat, isActive: true }).select("_id").lean();
    }
    return CategoryModel.findOne({ slug: rawCat.toLowerCase(), isActive: true })
      .select("_id")
      .lean();
  }

  function sanitizeReportRelations(report) {
    const cleaned = {
      ...report,
      relatedInitiatives: (report.relatedInitiatives || []).filter(
        (i) => i && i.isActive !== false && i.verificationStatus === "VERIFIED"
      ),
    };
    if (InstitutionModel) {
      cleaned.relatedInstitutions = (report.relatedInstitutions || []).filter(
        (inst) => inst && inst.isActive !== false && inst.verificationStatus === "VERIFIED"
      );
    }
    return cleaned;
  }

  // ---------- Seeding & Categories ----------
  async function seedCategories() {
    const ops = defaultCategories.map((cat) => ({
      updateOne: {
        filter: { slug: cat.slug },
        update: { $setOnInsert: { ...cat, isActive: true } },
        upsert: true,
      },
    }));
    if (ops.length > 0) await CategoryModel.bulkWrite(ops);
    return CategoryModel.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).lean();
  }

  async function getCategoriesWithCounts() {
    const [categories, instCounts, initCounts, reportCounts] = await Promise.all([
      CategoryModel.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).select("-__v").lean(),
      InstitutionModel
        ? InstitutionModel.aggregate([
            { $match: { isActive: true, verificationStatus: "VERIFIED" } },
            { $group: { _id: "$category", count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      InitiativeModel.aggregate([
        { $match: { isActive: true, verificationStatus: "VERIFIED" } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
      ReportModel.aggregate([
        { $match: { status: NEWS_STATUSES.PUBLISHED } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
    ]);

    const instMap = new Map(instCounts.map((c) => [String(c._id), c.count]));
    const initMap = new Map(initCounts.map((c) => [String(c._id), c.count]));
    const reportMap = new Map(reportCounts.map((c) => [String(c._id), c.count]));

    return categories.map((cat) => {
      const id = String(cat._id);
      return {
        ...cat,
        ...(InstitutionModel ? { institutionCount: instMap.get(id) || 0 } : {}),
        initiativeCount: initMap.get(id) || 0,
        reportCount: reportMap.get(id) || 0,
      };
    });
  }

  async function getPublicCategoryBySlug(slug, query = {}) {
    const category = await CategoryModel.findOne({ slug: slug.toLowerCase(), isActive: true })
      .select("-__v")
      .lean();
    if (!category) throw new ApiError(404, `${label} category not found`);

    const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
    const [instRes, initRes, repRes] = await Promise.all([
      InstitutionModel
        ? listPublicInstitutions({ category: String(category._id), page: 1, limit })
        : Promise.resolve(null),
      listPublicInitiatives({ category: String(category._id), page: 1, limit }),
      listPublicReports({ category: String(category._id), page: 1, limit }),
    ]);

    return {
      category,
      ...(instRes ? { institutions: instRes.institutions } : {}),
      initiatives: initRes.initiatives,
      reports: repRes.reports,
    };
  }

  // ---------- Public Institutions ----------
  async function listPublicInstitutions(query = {}) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const { page, limit, skip } = buildPagination(query, 10);

    const activeCategories = await CategoryModel.find({ isActive: true }).select("_id").lean();
    const filter = {
      isActive: true,
      verificationStatus: "VERIFIED",
      category: { $in: activeCategories.map((c) => c._id) },
    };

    if (query.category) {
      const matchedCat = await resolveActiveCategoryFilter(String(query.category).trim());
      if (!matchedCat) {
        return { institutions: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      filter.category = matchedCat._id;
    }
    if (query.institutionType) filter.institutionType = query.institutionType;
    if (query.ownershipType) filter.ownershipType = query.ownershipType;
    if (query.state) filter.state = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
    if (query.city) filter.city = new RegExp(`^${escapeRegex(query.city.trim())}$`, "i");
    if (query.search) filter.$text = { $search: query.search.trim() };

    const allowedSorts = ["name", "establishedYear", "updatedAt"];
    const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : "name";
    const sortDir = query.sortOrder === "desc" ? -1 : 1;

    const [institutions, total] = await Promise.all([
      InstitutionModel.find(filter)
        .select(PUBLIC_PROJECTION)
        .populate({ path: "category", select: "name slug icon" })
        .populate({ path: "dataSource", select: "name organization website sourceType" })
        .sort({ [sortField]: sortDir })
        .skip(skip)
        .limit(limit)
        .lean(),
      InstitutionModel.countDocuments(filter),
    ]);

    return {
      institutions,
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async function getPublicInstitutionBySlug(slug) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const institution = await InstitutionModel.findOne({
      slug: slug.toLowerCase(),
      isActive: true,
      verificationStatus: "VERIFIED",
    })
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon isActive" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .lean();

    if (!institution || !institution.category || institution.category.isActive === false) {
      throw new ApiError(404, `${label} institution not found`);
    }
    return institution;
  }

  // ---------- Public Initiatives ----------
  async function listPublicInitiatives(query = {}) {
    const { page, limit, skip } = buildPagination(query, 10);
    const activeCategories = await CategoryModel.find({ isActive: true }).select("_id").lean();

    const filter = {
      isActive: true,
      verificationStatus: "VERIFIED",
      category: { $in: activeCategories.map((c) => c._id) },
    };

    if (query.category) {
      const matchedCat = await resolveActiveCategoryFilter(String(query.category).trim());
      if (!matchedCat) {
        return { initiatives: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      filter.category = matchedCat._id;
    }
    if (query.initiativeType) filter.initiativeType = query.initiativeType;
    if (query.status) filter.status = query.status;
    if (query.featured === "true") filter.isFeatured = true;
    if (query.featured === "false") filter.isFeatured = false;
    if (query.geographicalScope) {
      filter.geographicalScope = new RegExp(`^${escapeRegex(query.geographicalScope.trim())}$`, "i");
    }
    if (query.affectedRegion) {
      filter.affectedRegions = new RegExp(`^${escapeRegex(query.affectedRegion.trim())}$`, "i");
    }
    if (query.fromDate || query.toDate) {
      filter.launchDate = {};
      if (query.fromDate) filter.launchDate.$gte = new Date(query.fromDate);
      if (query.toDate) filter.launchDate.$lte = new Date(query.toDate);
    }
    if (query.search) filter.$text = { $search: query.search.trim() };

    const allowedSorts = ["launchDate", "title", "updatedAt"];
    const sortField = allowedSorts.includes(query.sortBy) ? query.sortBy : null;
    const sortDir = query.sortOrder === "asc" ? 1 : -1;
    const sort = sortField ? { [sortField]: sortDir } : { isFeatured: -1, launchDate: -1, updatedAt: -1 };

    const [initiatives, total] = await Promise.all([
      InitiativeModel.find(filter)
        .select(PUBLIC_PROJECTION)
        .populate({ path: "category", select: "name slug icon" })
        .populate({ path: "dataSource", select: "name organization website sourceType" })
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      InitiativeModel.countDocuments(filter),
    ]);

    return {
      initiatives,
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async function getFeaturedInitiatives(limit = 6) {
    const res = await listPublicInitiatives({ featured: "true", page: 1, limit });
    return res.initiatives;
  }

  async function getPublicInitiativeBySlug(slug) {
    const initiative = await InitiativeModel.findOne({
      slug: slug.toLowerCase(),
      isActive: true,
      verificationStatus: "VERIFIED",
    })
      .select(PUBLIC_PROJECTION)
      .populate({ path: "category", select: "name slug icon isActive" })
      .populate({ path: "dataSource", select: "name organization website sourceType" })
      .lean();

    if (!initiative || !initiative.category || initiative.category.isActive === false) {
      throw new ApiError(404, `${label} initiative not found`);
    }
    return initiative;
  }

  // ---------- Public Reports ----------
  async function listPublicReports(query = {}) {
    const { page, limit, skip } = buildPagination(query, 10);
    const activeCategories = await CategoryModel.find({ isActive: true }).select("_id").lean();

    const filter = {
      status: NEWS_STATUSES.PUBLISHED,
      category: { $in: activeCategories.map((c) => c._id) },
    };

    if (query.category) {
      const matchedCat = await resolveActiveCategoryFilter(String(query.category).trim());
      if (!matchedCat) {
        return { reports: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      filter.category = matchedCat._id;
    }
    if (query.reportType) filter.reportType = query.reportType;
    if (query.search) filter.$text = { $search: query.search.trim() };

    let dbQuery = ReportModel.find(filter)
      .select("-createdBy -updatedBy -__v")
      .populate({ path: "category", select: "name slug icon" })
      .populate({
        path: "relatedInitiatives",
        select: "title slug initiativeType status isActive verificationStatus",
      });

    if (InstitutionModel) {
      dbQuery = dbQuery.populate({
        path: "relatedInstitutions",
        select: "name slug institutionType state city isActive verificationStatus",
      });
    }

    const [reports, total] = await Promise.all([
      dbQuery.sort({ publishedAt: -1 }).skip(skip).limit(limit).lean(),
      ReportModel.countDocuments(filter),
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

  async function getPublicReportBySlug(slug) {
    let dbQuery = ReportModel.findOne({
      slug: slug.toLowerCase(),
      status: NEWS_STATUSES.PUBLISHED,
    })
      .select("-createdBy -updatedBy -__v")
      .populate({ path: "category", select: "name slug description icon isActive" })
      .populate({
        path: "relatedInitiatives",
        select: "title slug initiativeType status isActive verificationStatus",
      });

    if (InstitutionModel) {
      dbQuery = dbQuery.populate({
        path: "relatedInstitutions",
        select: "name slug institutionType state city website isActive verificationStatus",
      });
    }

    const report = await dbQuery.lean();
    if (!report || !report.category || report.category.isActive === false) {
      throw new ApiError(404, `${label} report not found`);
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

    return { report: sanitizeReportRelations(report), linkedIndicators };
  }

  // ---------- Public Indicators (Reusing Phase 4) ----------
  async function listVerifiedIndicators(query = {}) {
    const { page, limit, skip } = buildPagination(query, 10);
    let targetSlugs = indicatorCategorySlugs;

    if (query.category) {
      const requested = String(query.category).trim().toLowerCase();
      if (!indicatorCategorySlugs.includes(requested)) {
        return { indicators: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      targetSlugs = [requested];
    }

    const cats = await IndicatorCategory.find({
      slug: { $in: targetSlugs },
      isActive: true,
    })
      .select("_id")
      .lean();
    if (cats.length === 0) {
      return { indicators: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }

    const filter = {
      isActive: true,
      verificationStatus: "VERIFIED",
      category: { $in: cats.map((c) => c._id) },
    };
    if (query.year) filter.reportingYear = Number.parseInt(query.year, 10);
    if (query.periodType) filter.periodType = query.periodType;
    if (query.dataType) filter.dataType = query.dataType;
    if (query.search) filter.$text = { $search: query.search.trim() };

    const sortField = ["name", "reportingYear", "updatedAt"].includes(query.sortBy)
      ? query.sortBy
      : "reportingYear";
    const sortDir = query.sortOrder === "asc" ? 1 : -1;

    const [indicators, total] = await Promise.all([
      Indicator.find(filter)
        .select(PUBLIC_PROJECTION)
        .populate({ path: "category", select: "name slug icon" })
        .sort({ [sortField]: sortDir, updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Indicator.countDocuments(filter),
    ]);

    return {
      indicators,
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async function assertScopedIndicator(slug) {
    const cats = await IndicatorCategory.find({
      slug: { $in: indicatorCategorySlugs },
      isActive: true,
    })
      .select("_id")
      .lean();
    const match = await Indicator.findOne({
      slug: slug.toLowerCase(),
      isActive: true,
      category: { $in: cats.map((c) => c._id) },
    })
      .select("_id")
      .lean();
    if (!match) throw new ApiError(404, `${label} indicator not found`);
  }

  async function getDomainIndicatorDetailBySlug(slug) {
    await assertScopedIndicator(slug);
    return getIndicatorDetailBySlug(slug);
  }

  async function getDomainIndicatorHistoryBySlug(slug, query = {}) {
    await assertScopedIndicator(slug);
    return getIndicatorHistory(slug, query);
  }

  // ---------- Public Overview & Search ----------
  async function getOverview() {
    const [categories, featuredInitiatives, instRes, indRes, reportRes] = await Promise.all([
      getCategoriesWithCounts(),
      getFeaturedInitiatives(6),
      InstitutionModel
        ? listPublicInstitutions({ page: 1, limit: 6, sortBy: "updatedAt", sortOrder: "desc" })
        : Promise.resolve(null),
      listVerifiedIndicators({ page: 1, limit: 10 }),
      listPublicReports({ page: 1, limit: 6 }),
    ]);

    const institutions = instRes ? instRes.institutions : [];
    const indicators = indRes.indicators;
    const latestReports = reportRes.reports;

    const dataAvailable =
      featuredInitiatives.length > 0 ||
      institutions.length > 0 ||
      indicators.length > 0 ||
      latestReports.length > 0;

    return {
      categories,
      featuredInitiatives,
      ...(InstitutionModel ? { featuredInstitutions: institutions } : {}),
      indicators,
      latestReports,
      dataAvailable,
    };
  }

  async function searchDomain(query = {}) {
    const raw = String(query.q ?? query.search ?? "").trim();
    const { page, limit, skip } = buildPagination(query, 10);
    const windowLimit = skip + limit;
    const regex = new RegExp(escapeRegex(raw), "i");

    const activeCats = await CategoryModel.find({ isActive: true }).select("_id").lean();
    const activeCatIds = activeCats.map((c) => c._id);

    const catFilter = { isActive: true, $or: [{ name: regex }, { description: regex }] };
    const instFilter = InstitutionModel
      ? {
          isActive: true,
          verificationStatus: "VERIFIED",
          category: { $in: activeCatIds },
          $or: [{ name: regex }, { description: regex }, { state: regex }, { city: regex }],
        }
      : null;
    const initFilter = {
      isActive: true,
      verificationStatus: "VERIFIED",
      category: { $in: activeCatIds },
      $or: [{ title: regex }, { description: regex }, { detailedDescription: regex }],
    };
    const repFilter = {
      status: NEWS_STATUSES.PUBLISHED,
      category: { $in: activeCatIds },
      $or: [{ title: regex }, { summary: regex }, { content: regex }],
    };

    const [cats, catTotal, insts, instTotal, inits, initTotal, reps, repTotal] = await Promise.all([
      CategoryModel.find(catFilter)
        .select("name slug description icon")
        .sort({ displayOrder: 1, name: 1 })
        .limit(windowLimit)
        .lean(),
      CategoryModel.countDocuments(catFilter),
      InstitutionModel
        ? InstitutionModel.find(instFilter)
            .select("name slug description institutionType state city category sourceName sourceUrl")
            .populate({ path: "category", select: "name slug" })
            .sort({ name: 1 })
            .limit(windowLimit)
            .lean()
        : Promise.resolve([]),
      InstitutionModel ? InstitutionModel.countDocuments(instFilter) : Promise.resolve(0),
      InitiativeModel.find(initFilter)
        .select("title slug description initiativeType status category sourceName sourceUrl")
        .populate({ path: "category", select: "name slug" })
        .sort({ isFeatured: -1, updatedAt: -1 })
        .limit(windowLimit)
        .lean(),
      InitiativeModel.countDocuments(initFilter),
      ReportModel.find(repFilter)
        .select("title slug summary reportType category publishedAt sources")
        .populate({ path: "category", select: "name slug" })
        .sort({ publishedAt: -1 })
        .limit(windowLimit)
        .lean(),
      ReportModel.countDocuments(repFilter),
    ]);

    const combined = [
      ...cats.map((item) => ({ contentType: "CATEGORY", ...item })),
      ...insts.map((item) => ({ contentType: "INSTITUTION", ...item })),
      ...inits.map((item) => ({ contentType: "INITIATIVE", ...item })),
      ...reps.map((item) => ({ contentType: "REPORT", ...item })),
    ];

    const total = catTotal + instTotal + initTotal + repTotal;
    const results = combined.slice(skip, skip + limit);

    return {
      query: raw,
      results,
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  // ---------- Admin: Categories ----------
  async function listAdminCategories(query = {}) {
    const filter = {};
    if (query.isActive === "true") filter.isActive = true;
    if (query.isActive === "false") filter.isActive = false;
    return CategoryModel.find(filter).sort({ displayOrder: 1, name: 1 }).select("-__v").lean();
  }

  async function createCategory(payload) {
    const name = normalizeWhitespace(payload.name);
    const slug = payload.slug
      ? payload.slug.trim().toLowerCase()
      : await generateUniqueSlug(name, (c) => CategoryModel.exists({ slug: c }));

    if (await CategoryModel.exists({ slug })) {
      throw new ApiError(409, `${label} category slug already exists`);
    }

    const cat = await CategoryModel.create({
      ...pickFields(payload, CATEGORY_FIELDS),
      name,
      slug,
    });
    return cat.toObject();
  }

  async function updateCategory(id, payload) {
    const cat = await CategoryModel.findById(id);
    if (!cat) throw new ApiError(404, `${label} category not found`);

    if (payload.slug !== undefined) {
      const nextSlug = payload.slug.trim().toLowerCase();
      if (await CategoryModel.exists({ slug: nextSlug, _id: { $ne: id } })) {
        throw new ApiError(409, `${label} category slug already exists`);
      }
      cat.slug = nextSlug;
    }

    const safe = pickFields(payload, CATEGORY_FIELDS);
    if (safe.name !== undefined) safe.name = normalizeWhitespace(safe.name);
    Object.assign(cat, safe);
    await cat.save();
    return cat.toObject();
  }

  async function deleteCategory(id) {
    const cat = await CategoryModel.findById(id).lean();
    if (!cat) throw new ApiError(404, `${label} category not found`);

    const [usedInst, usedInit, usedRep] = await Promise.all([
      InstitutionModel ? InstitutionModel.exists({ category: id }) : Promise.resolve(false),
      InitiativeModel.exists({ category: id }),
      ReportModel.exists({ category: id }),
    ]);

    if (usedInst || usedInit || usedRep) {
      throw new ApiError(409, `Cannot delete ${label.toLowerCase()} category referenced by existing records`);
    }

    const deleted = await CategoryModel.findByIdAndDelete(id);
    if (!deleted) throw new ApiError(404, `${label} category not found`);
    return { deleted: true };
  }

  // ---------- Admin: Institutions ----------
  async function listAdminInstitutions(query = {}) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const { page, limit, skip } = buildPagination(query, 15);
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.institutionType) filter.institutionType = query.institutionType;
    if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
    if (query.search) filter.$text = { $search: query.search.trim() };

    const [institutions, total] = await Promise.all([
      InstitutionModel.find(filter)
        .populate({ path: "category", select: "name slug" })
        .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InstitutionModel.countDocuments(filter),
    ]);

    return {
      institutions,
      pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
    };
  }

  async function createInstitution(payload, adminUserId) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const cat = await CategoryModel.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);

    if (payload.dataSource) {
      const ds = await DataSource.findById(payload.dataSource).lean();
      if (!ds) throw new ApiError(404, "Referenced data source not found");
    }

    const safe = pickFields(payload, INSTITUTION_FIELDS);
    safe.name = normalizeWhitespace(safe.name);
    safe.state = safe.state ? normalizeWhitespace(safe.state) : "";
    safe.city = safe.city ? normalizeWhitespace(safe.city) : "";

    const locConflict = await InstitutionModel.exists({
      name: safe.name,
      state: safe.state,
      city: safe.city,
    }).collation({ locale: "en", strength: 2 });
    if (locConflict) {
      throw new ApiError(409, `${label} institution already exists in this state/city`);
    }

    const slug = payload.slug
      ? payload.slug.trim().toLowerCase()
      : await generateUniqueSlug(safe.name, (c) => InstitutionModel.exists({ slug: c }));
    if (await InstitutionModel.exists({ slug })) {
      throw new ApiError(409, `${label} institution slug already exists`);
    }

    const inst = await InstitutionModel.create({
      ...safe,
      slug,
      verificationStatus: "UNVERIFIED",
      verifiedBy: null,
      verifiedAt: null,
      createdBy: adminUserId,
      updatedBy: adminUserId,
    });

    return InstitutionModel.findById(inst._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function updateInstitution(id, payload, adminUserId) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const inst = await InstitutionModel.findById(id);
    if (!inst) throw new ApiError(404, `${label} institution not found`);

    if (payload.category !== undefined) {
      const cat = await CategoryModel.findById(payload.category).lean();
      if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);
    }
    if (payload.dataSource) {
      const ds = await DataSource.findById(payload.dataSource).lean();
      if (!ds) throw new ApiError(404, "Referenced data source not found");
    }
    if (payload.slug !== undefined) {
      const nextSlug = payload.slug.trim().toLowerCase();
      if (await InstitutionModel.exists({ slug: nextSlug, _id: { $ne: id } })) {
        throw new ApiError(409, `${label} institution slug already exists`);
      }
      inst.slug = nextSlug;
    }

    const safeUpdates = pickFields(payload, INSTITUTION_FIELDS);
    if (safeUpdates.name !== undefined) safeUpdates.name = normalizeWhitespace(safeUpdates.name);
    if (safeUpdates.state !== undefined) safeUpdates.state = normalizeWhitespace(safeUpdates.state);
    if (safeUpdates.city !== undefined) safeUpdates.city = normalizeWhitespace(safeUpdates.city);

    const hasSubstantiveChange = INSTITUTION_SENSITIVE_FIELDS.some(
      (f) =>
        Object.prototype.hasOwnProperty.call(safeUpdates, f) &&
        JSON.stringify(safeUpdates[f]) !== JSON.stringify(inst[f])
    );

    Object.assign(inst, safeUpdates);
    if (
      hasSubstantiveChange &&
      (inst.verificationStatus === "VERIFIED" || inst.verificationStatus === "DISPUTED")
    ) {
      inst.verificationStatus = "PENDING";
      inst.verifiedBy = null;
      inst.verifiedAt = null;
    }

    inst.updatedBy = adminUserId;
    await inst.save();

    return InstitutionModel.findById(inst._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .lean();
  }

  async function verifyInstitution(id, verificationStatus, adminUserId) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const inst = await InstitutionModel.findById(id);
    if (!inst) throw new ApiError(404, `${label} institution not found`);

    if (
      verificationStatus === "VERIFIED" &&
      (!inst.sourceName || !isSafeHttpUrl(inst.sourceUrl))
    ) {
      throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying");
    }

    const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
    inst.verificationStatus = verificationStatus;
    inst.verifiedAt = reviewed ? new Date() : null;
    inst.verifiedBy = reviewed ? adminUserId : null;
    inst.updatedBy = adminUserId;
    await inst.save();

    return InstitutionModel.findById(inst._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .lean();
  }

  async function setInstitutionStatus(id, isActive, adminUserId) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const inst = await InstitutionModel.findById(id);
    if (!inst) throw new ApiError(404, `${label} institution not found`);
    inst.isActive = isActive;
    inst.updatedBy = adminUserId;
    await inst.save();
    return inst.toObject();
  }

  async function deleteInstitution(id) {
    if (!InstitutionModel) throw new ApiError(404, "Endpoint not supported");
    const inst = await InstitutionModel.findById(id).lean();
    if (!inst) throw new ApiError(404, `${label} institution not found`);

    const usedByReport = await ReportModel.exists({ relatedInstitutions: id });
    if (usedByReport) {
      throw new ApiError(409, `Cannot delete ${label.toLowerCase()} institution referenced by reports`);
    }

    const deleted = await InstitutionModel.findByIdAndDelete(id);
    if (!deleted) throw new ApiError(404, `${label} institution not found`);
    return { deleted: true };
  }

  // ---------- Admin: Initiatives ----------
  async function listAdminInitiatives(query = {}) {
    const { page, limit, skip } = buildPagination(query, 15);
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.initiativeType) filter.initiativeType = query.initiativeType;
    if (query.status) filter.status = query.status;
    if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
    if (query.search) filter.$text = { $search: query.search.trim() };

    const [initiatives, total] = await Promise.all([
      InitiativeModel.find(filter)
        .populate({ path: "category", select: "name slug" })
        .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InitiativeModel.countDocuments(filter),
    ]);

    return {
      initiatives,
      pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
    };
  }

  async function createInitiative(payload, adminUserId) {
    const cat = await CategoryModel.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);

    if (payload.dataSource) {
      const ds = await DataSource.findById(payload.dataSource).lean();
      if (!ds) throw new ApiError(404, "Referenced data source not found");
    }

    validateDateOrder({ launchDate: payload.launchDate, endDate: payload.endDate });

    const safe = pickFields(payload, INITIATIVE_FIELDS);
    safe.title = normalizeWhitespace(safe.title);

    const slug = payload.slug
      ? payload.slug.trim().toLowerCase()
      : await generateUniqueSlug(safe.title, (c) => InitiativeModel.exists({ slug: c }));
    if (await InitiativeModel.exists({ slug })) {
      throw new ApiError(409, `${label} initiative slug already exists`);
    }

    const init = await InitiativeModel.create({
      ...safe,
      slug,
      verificationStatus: "UNVERIFIED",
      verifiedBy: null,
      verifiedAt: null,
      createdBy: adminUserId,
      updatedBy: adminUserId,
    });

    return InitiativeModel.findById(init._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function updateInitiative(id, payload, adminUserId) {
    const init = await InitiativeModel.findById(id);
    if (!init) throw new ApiError(404, `${label} initiative not found`);

    if (payload.category !== undefined) {
      const cat = await CategoryModel.findById(payload.category).lean();
      if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);
    }
    if (payload.dataSource) {
      const ds = await DataSource.findById(payload.dataSource).lean();
      if (!ds) throw new ApiError(404, "Referenced data source not found");
    }
    if (payload.slug !== undefined) {
      const nextSlug = payload.slug.trim().toLowerCase();
      if (await InitiativeModel.exists({ slug: nextSlug, _id: { $ne: id } })) {
        throw new ApiError(409, `${label} initiative slug already exists`);
      }
      init.slug = nextSlug;
    }

    const safeUpdates = pickFields(payload, INITIATIVE_FIELDS);
    if (safeUpdates.title !== undefined) safeUpdates.title = normalizeWhitespace(safeUpdates.title);

    validateDateOrder({
      launchDate: safeUpdates.launchDate !== undefined ? safeUpdates.launchDate : init.launchDate,
      endDate: safeUpdates.endDate !== undefined ? safeUpdates.endDate : init.endDate,
    });

    const dateKeys = new Set(["launchDate", "endDate"]);
    const hasSubstantiveChange = INITIATIVE_SENSITIVE_FIELDS.some((f) => {
      if (!Object.prototype.hasOwnProperty.call(safeUpdates, f)) return false;
      if (dateKeys.has(f)) {
        const nextMs = safeUpdates[f] ? new Date(safeUpdates[f]).getTime() : null;
        const curMs = init[f] ? new Date(init[f]).getTime() : null;
        return nextMs !== curMs;
      }
      return JSON.stringify(safeUpdates[f]) !== JSON.stringify(init[f]);
    });

    Object.assign(init, safeUpdates);
    if (
      hasSubstantiveChange &&
      (init.verificationStatus === "VERIFIED" || init.verificationStatus === "DISPUTED")
    ) {
      init.verificationStatus = "PENDING";
      init.verifiedBy = null;
      init.verifiedAt = null;
    }

    init.updatedBy = adminUserId;
    await init.save();

    return InitiativeModel.findById(init._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .lean();
  }

  async function verifyInitiative(id, verificationStatus, adminUserId) {
    const init = await InitiativeModel.findById(id);
    if (!init) throw new ApiError(404, `${label} initiative not found`);

    if (verificationStatus === "VERIFIED") {
      const addOk =
        !Array.isArray(init.additionalSources) ||
        init.additionalSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
      if (!init.sourceName || !isSafeHttpUrl(init.sourceUrl) || !addOk) {
        throw new ApiError(400, "Valid sourceName, sourceUrl, and additionalSources are required");
      }
    }

    const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
    init.verificationStatus = verificationStatus;
    init.verifiedAt = reviewed ? new Date() : null;
    init.verifiedBy = reviewed ? adminUserId : null;
    init.updatedBy = adminUserId;
    await init.save();

    return InitiativeModel.findById(init._id)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .lean();
  }

  async function setInitiativeStatus(id, isActive, adminUserId) {
    const init = await InitiativeModel.findById(id);
    if (!init) throw new ApiError(404, `${label} initiative not found`);
    init.isActive = isActive;
    init.updatedBy = adminUserId;
    await init.save();
    return init.toObject();
  }

  async function deleteInitiative(id) {
    const init = await InitiativeModel.findById(id).lean();
    if (!init) throw new ApiError(404, `${label} initiative not found`);

    const usedByReport = await ReportModel.exists({ relatedInitiatives: id });
    if (usedByReport) {
      throw new ApiError(409, `Cannot delete ${label.toLowerCase()} initiative referenced by reports`);
    }

    const deleted = await InitiativeModel.findByIdAndDelete(id);
    if (!deleted) throw new ApiError(404, `${label} initiative not found`);
    return { deleted: true };
  }

  // ---------- Admin: Reports ----------
  async function validateReportRefs({
    relatedInstitutions,
    relatedInitiatives,
    relatedIndicators,
    requireVerifiedEntities = false,
  }) {
    if (InstitutionModel && Array.isArray(relatedInstitutions) && relatedInstitutions.length > 0) {
      const uniqueIds = [...new Set(relatedInstitutions.map((id) => String(id)))];
      const filter = { _id: { $in: uniqueIds }, isActive: true };
      if (requireVerifiedEntities) filter.verificationStatus = "VERIFIED";
      const count = await InstitutionModel.countDocuments(filter);
      if (count !== uniqueIds.length) {
        throw new ApiError(
          400,
          requireVerifiedEntities
            ? "All relatedInstitutions in a published report must exist, be active, and be verified"
            : "All relatedInstitutions must reference existing active institutions"
        );
      }
    }

    if (Array.isArray(relatedInitiatives) && relatedInitiatives.length > 0) {
      const uniqueIds = [...new Set(relatedInitiatives.map((id) => String(id)))];
      const filter = { _id: { $in: uniqueIds }, isActive: true };
      if (requireVerifiedEntities) filter.verificationStatus = "VERIFIED";
      const count = await InitiativeModel.countDocuments(filter);
      if (count !== uniqueIds.length) {
        throw new ApiError(
          400,
          requireVerifiedEntities
            ? "All relatedInitiatives in a published report must exist, be active, and be verified"
            : "All relatedInitiatives must reference existing active initiatives"
        );
      }
    }

    if (Array.isArray(relatedIndicators) && relatedIndicators.length > 0) {
      const uniqueSlugs = [...new Set(relatedIndicators.map((s) => String(s).trim().toLowerCase()))];
      const count = await Indicator.countDocuments({ slug: { $in: uniqueSlugs }, isActive: true });
      if (count !== uniqueSlugs.length) {
        throw new ApiError(400, "All relatedIndicators must reference existing active indicators");
      }
    }
  }

  async function listAdminReports(query = {}) {
    const { page, limit, skip } = buildPagination(query, 15);
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.reportType) filter.reportType = query.reportType;
    if (query.status) filter.status = query.status;
    if (query.search) filter.$text = { $search: query.search.trim() };

    const [reports, total] = await Promise.all([
      ReportModel.find(filter)
        .populate({ path: "category", select: "name slug" })
        .populate({ path: "createdBy updatedBy", select: "fullName email role" })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ReportModel.countDocuments(filter),
    ]);

    return {
      reports,
      pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
    };
  }

  async function createReport(payload, adminUserId) {
    const cat = await CategoryModel.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);

    await validateReportRefs({
      relatedInstitutions: payload.relatedInstitutions,
      relatedInitiatives: payload.relatedInitiatives,
      relatedIndicators: payload.relatedIndicators,
    });

    const safe = pickFields(payload, REPORT_FIELDS);
    safe.title = normalizeWhitespace(safe.title);

    const slug = payload.slug
      ? payload.slug.trim().toLowerCase()
      : await generateUniqueSlug(safe.title, (c) => ReportModel.exists({ slug: c }));
    if (await ReportModel.exists({ slug })) {
      throw new ApiError(409, `${label} report slug already exists`);
    }

    const report = await ReportModel.create({
      ...safe,
      slug,
      status: NEWS_STATUSES.DRAFT,
      publishedAt: null,
      createdBy: adminUserId,
      updatedBy: adminUserId,
    });

    return ReportModel.findById(report._id)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function updateReport(id, payload, adminUserId) {
    const report = await ReportModel.findById(id);
    if (!report) throw new ApiError(404, `${label} report not found`);

    if (payload.category !== undefined) {
      const cat = await CategoryModel.findById(payload.category).lean();
      if (!cat) throw new ApiError(404, `Referenced ${label.toLowerCase()} category not found`);
      if (report.status === NEWS_STATUSES.PUBLISHED && !cat.isActive) {
        throw new ApiError(400, "Published reports cannot use an inactive category");
      }
    }
    if (payload.slug !== undefined) {
      const nextSlug = payload.slug.trim().toLowerCase();
      if (await ReportModel.exists({ slug: nextSlug, _id: { $ne: id } })) {
        throw new ApiError(409, `${label} report slug already exists`);
      }
      report.slug = nextSlug;
    }

    const safeUpdates = pickFields(payload, REPORT_FIELDS);
    if (safeUpdates.title !== undefined) safeUpdates.title = normalizeWhitespace(safeUpdates.title);

    const isPublished = report.status === NEWS_STATUSES.PUBLISHED;
    await validateReportRefs({
      relatedInstitutions:
        safeUpdates.relatedInstitutions !== undefined
          ? safeUpdates.relatedInstitutions
          : report.relatedInstitutions,
      relatedInitiatives:
        safeUpdates.relatedInitiatives !== undefined
          ? safeUpdates.relatedInitiatives
          : report.relatedInitiatives,
      relatedIndicators:
        safeUpdates.relatedIndicators !== undefined
          ? safeUpdates.relatedIndicators
          : report.relatedIndicators,
      requireVerifiedEntities: isPublished,
    });

    if (isPublished) {
      const cat = await CategoryModel.findById(safeUpdates.category || report.category).lean();
      if (!cat || !cat.isActive) {
        throw new ApiError(400, "Published reports must belong to an active category");
      }
      const nextSources = safeUpdates.sources !== undefined ? safeUpdates.sources : report.sources;
      const sourcesOk =
        Array.isArray(nextSources) &&
        nextSources.length > 0 &&
        nextSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
      if (!sourcesOk) {
        throw new ApiError(400, "Published reports must retain at least one valid source");
      }
    }

    Object.assign(report, safeUpdates);
    report.updatedBy = adminUserId;
    await report.save();

    return ReportModel.findById(report._id)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function publishReport(id, adminUserId) {
    const report = await ReportModel.findById(id);
    if (!report) throw new ApiError(404, `${label} report not found`);

    const sourcesOk =
      Array.isArray(report.sources) &&
      report.sources.length > 0 &&
      report.sources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));

    if (!report.title || !report.summary || !report.content || !sourcesOk) {
      throw new ApiError(
        400,
        "Cannot publish incomplete report; title, summary, content, and at least one valid source are required"
      );
    }

    const cat = await CategoryModel.findById(report.category).lean();
    if (!cat || !cat.isActive) {
      throw new ApiError(400, "Cannot publish report under a missing or inactive category");
    }

    await validateReportRefs({
      relatedInstitutions: report.relatedInstitutions,
      relatedInitiatives: report.relatedInitiatives,
      relatedIndicators: report.relatedIndicators,
      requireVerifiedEntities: true,
    });

    report.status = NEWS_STATUSES.PUBLISHED;
    if (!report.publishedAt) report.publishedAt = new Date();
    report.updatedBy = adminUserId;
    await report.save();

    return ReportModel.findById(report._id)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function archiveReport(id, adminUserId) {
    const report = await ReportModel.findById(id);
    if (!report) throw new ApiError(404, `${label} report not found`);
    report.status = NEWS_STATUSES.ARCHIVED;
    report.updatedBy = adminUserId;
    await report.save();

    return ReportModel.findById(report._id)
      .populate({ path: "category", select: "name slug icon" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .lean();
  }

  async function deleteReport(id) {
    const report = await ReportModel.findById(id).lean();
    if (!report) throw new ApiError(404, `${label} report not found`);
    if (report.status === NEWS_STATUSES.PUBLISHED) {
      throw new ApiError(409, "Published reports must be archived before deletion");
    }
    const deleted = await ReportModel.findByIdAndDelete(id);
    if (!deleted) throw new ApiError(404, `${label} report not found`);
    return { deleted: true };
  }

  return {
    seedCategories,
    getCategoriesWithCounts,
    getPublicCategoryBySlug,
    listPublicInstitutions,
    getPublicInstitutionBySlug,
    listPublicInitiatives,
    getFeaturedInitiatives,
    getPublicInitiativeBySlug,
    listPublicReports,
    getPublicReportBySlug,
    listVerifiedIndicators,
    getDomainIndicatorDetailBySlug,
    getDomainIndicatorHistoryBySlug,
    getOverview,
    searchDomain,
    listAdminCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    listAdminInstitutions,
    createInstitution,
    updateInstitution,
    verifyInstitution,
    setInstitutionStatus,
    deleteInstitution,
    listAdminInitiatives,
    createInitiative,
    updateInitiative,
    verifyInitiative,
    setInitiativeStatus,
    deleteInitiative,
    listAdminReports,
    createReport,
    updateReport,
    publishReport,
    archiveReport,
    deleteReport,
  };
}

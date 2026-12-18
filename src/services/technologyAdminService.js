import DataSource from "../models/DataSource.js";
import Indicator from "../models/Indicator.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import TechnologyCategory from "../models/TechnologyCategory.js";
import TechnologyInitiative from "../models/TechnologyInitiative.js";
import TechnologyOrganization from "../models/TechnologyOrganization.js";
import TechnologyReport from "../models/TechnologyReport.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";

function pickFields(source, allowed) {
  const result = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

function normalizeWhitespace(value) {
  return String(value).trim().replace(/\s+/g, " ");
}

function buildAdminPagination(query = {}, defaultLimit = 15) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

// ---------- Technology Categories ----------
const CATEGORY_FIELDS = ["name", "description", "icon", "displayOrder", "isActive"];

export async function listAdminTechCategories(query = {}) {
  const filter = {};
  if (query.isActive === "true") filter.isActive = true;
  if (query.isActive === "false") filter.isActive = false;
  return TechnologyCategory.find(filter).sort({ displayOrder: 1, name: 1 }).select("-__v").lean();
}

export async function createTechCategory(payload) {
  const name = normalizeWhitespace(payload.name);
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(name, (c) => TechnologyCategory.exists({ slug: c }));

  if (await TechnologyCategory.exists({ slug })) {
    throw new ApiError(409, "Technology category slug already exists");
  }

  const category = await TechnologyCategory.create({
    ...pickFields(payload, CATEGORY_FIELDS),
    name,
    slug,
  });
  return category.toObject();
}

export async function updateTechCategory(id, payload) {
  const category = await TechnologyCategory.findById(id);
  if (!category) throw new ApiError(404, "Technology category not found");

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await TechnologyCategory.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Technology category slug already exists");
    }
    category.slug = nextSlug;
  }

  const safe = pickFields(payload, CATEGORY_FIELDS);
  if (safe.name !== undefined) safe.name = normalizeWhitespace(safe.name);
  Object.assign(category, safe);
  await category.save();
  return category.toObject();
}

export async function deleteTechCategory(id) {
  const category = await TechnologyCategory.findById(id).lean();
  if (!category) throw new ApiError(404, "Technology category not found");

  const [usedByOrg, usedByInit, usedByReport] = await Promise.all([
    TechnologyOrganization.exists({ category: id }),
    TechnologyInitiative.exists({ category: id }),
    TechnologyReport.exists({ category: id }),
  ]);

  if (usedByOrg || usedByInit || usedByReport) {
    throw new ApiError(409, "Cannot delete technology category referenced by existing records");
  }

  await TechnologyCategory.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Technology Organizations ----------
const ORG_FIELDS = [
  "name",
  "description",
  "organizationType",
  "category",
  "headquarters",
  "website",
  "officialSourceUrl",
  "establishedYear",
  "logo",
  "dataSource",
  "sourceName",
  "sourceUrl",
  "isFeatured",
  "isActive",
];

const ORG_SENSITIVE_FIELDS = [
  "name",
  "description",
  "organizationType",
  "category",
  "headquarters",
  "website",
  "officialSourceUrl",
  "establishedYear",
  "logo",
  "dataSource",
  "sourceName",
  "sourceUrl",
];

export async function listAdminTechOrganizations(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.organizationType) filter.organizationType = query.organizationType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [organizations, total] = await Promise.all([
    TechnologyOrganization.find(filter)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyOrganization.countDocuments(filter),
  ]);

  return {
    organizations,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function createTechOrganization(payload, adminUserId) {
  const cat = await TechnologyCategory.findById(payload.category).lean();
  if (!cat) throw new ApiError(404, "Referenced technology category not found");

  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }

  const name = normalizeWhitespace(payload.name);
  const nameConflict = await TechnologyOrganization.exists({ name }).collation({
    locale: "en",
    strength: 2,
  });
  if (nameConflict) {
    throw new ApiError(409, "Technology organization name already exists");
  }

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(name, (c) => TechnologyOrganization.exists({ slug: c }));

  if (await TechnologyOrganization.exists({ slug })) {
    throw new ApiError(409, "Technology organization slug already exists");
  }

  const org = await TechnologyOrganization.create({
    ...pickFields(payload, ORG_FIELDS),
    name,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return TechnologyOrganization.findById(org._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateTechOrganization(id, payload, adminUserId) {
  const org = await TechnologyOrganization.findById(id);
  if (!org) throw new ApiError(404, "Technology organization not found");

  if (payload.category !== undefined) {
    const cat = await TechnologyCategory.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, "Referenced technology category not found");
  }
  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await TechnologyOrganization.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Technology organization slug already exists");
    }
    org.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, ORG_FIELDS);
  if (safeUpdates.name !== undefined) {
    safeUpdates.name = normalizeWhitespace(safeUpdates.name);
    const conflict = await TechnologyOrganization.exists({
      name: safeUpdates.name,
      _id: { $ne: id },
    }).collation({ locale: "en", strength: 2 });
    if (conflict) {
      throw new ApiError(409, "Technology organization name already exists");
    }
  }

  const hasSubstantiveChange = ORG_SENSITIVE_FIELDS.some(
    (f) =>
      Object.prototype.hasOwnProperty.call(safeUpdates, f) &&
      JSON.stringify(safeUpdates[f]) !== JSON.stringify(org[f])
  );

  Object.assign(org, safeUpdates);
  if (
    hasSubstantiveChange &&
    (org.verificationStatus === "VERIFIED" || org.verificationStatus === "DISPUTED")
  ) {
    org.verificationStatus = "PENDING";
    org.verifiedBy = null;
    org.verifiedAt = null;
  }

  org.updatedBy = adminUserId;
  await org.save();

  return TechnologyOrganization.findById(org._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyTechOrganization(id, verificationStatus, adminUserId) {
  const org = await TechnologyOrganization.findById(id);
  if (!org) throw new ApiError(404, "Technology organization not found");

  if (verificationStatus === "VERIFIED" && (!org.sourceName || !isSafeHttpUrl(org.sourceUrl))) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  org.verificationStatus = verificationStatus;
  org.verifiedAt = reviewed ? new Date() : null;
  org.verifiedBy = reviewed ? adminUserId : null;
  org.updatedBy = adminUserId;
  await org.save();

  return TechnologyOrganization.findById(org._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setTechOrganizationStatus(id, isActive, adminUserId) {
  const org = await TechnologyOrganization.findById(id);
  if (!org) throw new ApiError(404, "Technology organization not found");
  org.isActive = isActive;
  org.updatedBy = adminUserId;
  await org.save();
  return org.toObject();
}

export async function deleteTechOrganization(id) {
  const org = await TechnologyOrganization.findById(id).lean();
  if (!org) throw new ApiError(404, "Technology organization not found");

  const [usedByInit, usedByReport] = await Promise.all([
    TechnologyInitiative.exists({ organization: id }),
    TechnologyReport.exists({ relatedOrganizations: id }),
  ]);
  if (usedByInit || usedByReport) {
    throw new ApiError(409, "Cannot delete technology organization referenced by initiatives or reports");
  }

  await TechnologyOrganization.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Technology Initiatives ----------
const INITIATIVE_FIELDS = [
  "title",
  "shortDescription",
  "detailedDescription",
  "category",
  "initiativeType",
  "organization",
  "status",
  "announcementDate",
  "launchDate",
  "completionDate",
  "location",
  "objectives",
  "outcomes",
  "technologiesUsed",
  "dataSource",
  "sourceName",
  "sourceUrl",
  "additionalSources",
  "isFeatured",
  "isActive",
];

const INITIATIVE_SENSITIVE_FIELDS = [
  "title",
  "shortDescription",
  "detailedDescription",
  "category",
  "initiativeType",
  "organization",
  "status",
  "announcementDate",
  "launchDate",
  "completionDate",
  "location",
  "objectives",
  "outcomes",
  "technologiesUsed",
  "dataSource",
  "sourceName",
  "sourceUrl",
  "additionalSources",
];

function validateMergedInitiativeDates({ announcementDate, launchDate, completionDate }) {
  const ann = announcementDate ? new Date(announcementDate) : null;
  const launch = launchDate ? new Date(launchDate) : null;
  const comp = completionDate ? new Date(completionDate) : null;

  if (ann && launch && launch < ann) {
    throw new ApiError(400, "launchDate must be on or after announcementDate");
  }
  if (launch && comp && comp < launch) {
    throw new ApiError(400, "completionDate must be on or after launchDate");
  }
  if (ann && comp && comp < ann) {
    throw new ApiError(400, "completionDate must be on or after announcementDate");
  }
}

export async function listAdminTechInitiatives(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.organization) filter.organization = query.organization;
  if (query.initiativeType) filter.initiativeType = query.initiativeType;
  if (query.status) filter.status = query.status;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [initiatives, total] = await Promise.all([
    TechnologyInitiative.find(filter)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "organization", select: "name slug" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyInitiative.countDocuments(filter),
  ]);

  return {
    initiatives,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function createTechInitiative(payload, adminUserId) {
  const [cat, org] = await Promise.all([
    TechnologyCategory.findById(payload.category).lean(),
    TechnologyOrganization.findById(payload.organization).lean(),
  ]);
  if (!cat) throw new ApiError(404, "Referenced technology category not found");
  if (!org) throw new ApiError(404, "Referenced technology organization not found");

  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }

  validateMergedInitiativeDates({
    announcementDate: payload.announcementDate,
    launchDate: payload.launchDate,
    completionDate: payload.completionDate,
  });

  const title = normalizeWhitespace(payload.title);
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(title, (c) => TechnologyInitiative.exists({ slug: c }));

  if (await TechnologyInitiative.exists({ slug })) {
    throw new ApiError(409, "Technology initiative slug already exists");
  }

  const init = await TechnologyInitiative.create({
    ...pickFields(payload, INITIATIVE_FIELDS),
    title,
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return TechnologyInitiative.findById(init._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "organization", select: "name slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateTechInitiative(id, payload, adminUserId) {
  const init = await TechnologyInitiative.findById(id);
  if (!init) throw new ApiError(404, "Technology initiative not found");

  if (payload.category !== undefined) {
    const cat = await TechnologyCategory.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, "Referenced technology category not found");
  }
  if (payload.organization !== undefined) {
    const org = await TechnologyOrganization.findById(payload.organization).lean();
    if (!org) throw new ApiError(404, "Referenced technology organization not found");
  }
  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await TechnologyInitiative.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Technology initiative slug already exists");
    }
    init.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, INITIATIVE_FIELDS);
  if (safeUpdates.title !== undefined) safeUpdates.title = normalizeWhitespace(safeUpdates.title);

  validateMergedInitiativeDates({
    announcementDate:
      safeUpdates.announcementDate !== undefined ? safeUpdates.announcementDate : init.announcementDate,
    launchDate: safeUpdates.launchDate !== undefined ? safeUpdates.launchDate : init.launchDate,
    completionDate:
      safeUpdates.completionDate !== undefined ? safeUpdates.completionDate : init.completionDate,
  });

  const dateKeys = new Set(["announcementDate", "launchDate", "completionDate"]);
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

  return TechnologyInitiative.findById(init._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "organization", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyTechInitiative(id, verificationStatus, adminUserId) {
  const init = await TechnologyInitiative.findById(id);
  if (!init) throw new ApiError(404, "Technology initiative not found");

  if (verificationStatus === "VERIFIED") {
    const additionalOk =
      !Array.isArray(init.additionalSources) ||
      init.additionalSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
    if (!init.sourceName || !isSafeHttpUrl(init.sourceUrl) || !additionalOk) {
      throw new ApiError(400, "Valid sourceName, sourceUrl, and additionalSources are required");
    }
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  init.verificationStatus = verificationStatus;
  init.verifiedAt = reviewed ? new Date() : null;
  init.verifiedBy = reviewed ? adminUserId : null;
  init.updatedBy = adminUserId;
  await init.save();

  return TechnologyInitiative.findById(init._id)
    .populate({ path: "category", select: "name slug" })
    .populate({ path: "organization", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setTechInitiativeStatus(id, isActive, adminUserId) {
  const init = await TechnologyInitiative.findById(id);
  if (!init) throw new ApiError(404, "Technology initiative not found");
  init.isActive = isActive;
  init.updatedBy = adminUserId;
  await init.save();
  return init.toObject();
}

export async function deleteTechInitiative(id) {
  const init = await TechnologyInitiative.findById(id).lean();
  if (!init) throw new ApiError(404, "Technology initiative not found");

  const usedByReport = await TechnologyReport.exists({ relatedInitiatives: id });
  if (usedByReport) {
    throw new ApiError(409, "Cannot delete technology initiative referenced by reports");
  }

  await TechnologyInitiative.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Technology Reports ----------
const REPORT_FIELDS = [
  "title",
  "summary",
  "content",
  "category",
  "reportType",
  "keyFindings",
  "background",
  "importance",
  "impact",
  "relatedOrganizations",
  "relatedInitiatives",
  "relatedIndicators",
  "sources",
];

async function validateReportReferences({
  relatedOrganizations,
  relatedInitiatives,
  relatedIndicators,
  requireVerifiedEntities = false,
}) {
  if (Array.isArray(relatedOrganizations) && relatedOrganizations.length > 0) {
    const uniqueOrgIds = [...new Set(relatedOrganizations.map((id) => String(id)))];
    const orgFilter = { _id: { $in: uniqueOrgIds }, isActive: true };
    if (requireVerifiedEntities) orgFilter.verificationStatus = "VERIFIED";
    const count = await TechnologyOrganization.countDocuments(orgFilter);
    if (count !== uniqueOrgIds.length) {
      throw new ApiError(
        400,
        requireVerifiedEntities
          ? "All relatedOrganizations in a published report must exist, be active, and be verified"
          : "All relatedOrganizations must reference existing active technology organizations"
      );
    }
  }

  if (Array.isArray(relatedInitiatives) && relatedInitiatives.length > 0) {
    const uniqueInitIds = [...new Set(relatedInitiatives.map((id) => String(id)))];
    const initFilter = { _id: { $in: uniqueInitIds }, isActive: true };
    if (requireVerifiedEntities) initFilter.verificationStatus = "VERIFIED";
    const count = await TechnologyInitiative.countDocuments(initFilter);
    if (count !== uniqueInitIds.length) {
      throw new ApiError(
        400,
        requireVerifiedEntities
          ? "All relatedInitiatives in a published report must exist, be active, and be verified"
          : "All relatedInitiatives must reference existing active technology initiatives"
      );
    }
  }

  if (Array.isArray(relatedIndicators) && relatedIndicators.length > 0) {
    const uniqueSlugs = [...new Set(relatedIndicators.map((s) => String(s).trim().toLowerCase()))];
    const count = await Indicator.countDocuments({
      slug: { $in: uniqueSlugs },
      isActive: true,
    });
    if (count !== uniqueSlugs.length) {
      throw new ApiError(400, "All relatedIndicators must reference existing active indicators");
    }
  }
}

export async function listAdminTechReports(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query);
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.reportType) filter.reportType = query.reportType;
  if (query.status) filter.status = query.status;
  if (query.search) filter.$text = { $search: query.search.trim() };

  const [reports, total] = await Promise.all([
    TechnologyReport.find(filter)
      .populate({ path: "category", select: "name slug" })
      .populate({ path: "createdBy updatedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TechnologyReport.countDocuments(filter),
  ]);

  return {
    reports,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function createTechReport(payload, adminUserId) {
  const cat = await TechnologyCategory.findById(payload.category).lean();
  if (!cat) throw new ApiError(404, "Referenced technology category not found");

  await validateReportReferences({
    relatedOrganizations: payload.relatedOrganizations,
    relatedInitiatives: payload.relatedInitiatives,
    relatedIndicators: payload.relatedIndicators,
  });

  const title = normalizeWhitespace(payload.title);
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(title, (c) => TechnologyReport.exists({ slug: c }));

  if (await TechnologyReport.exists({ slug })) {
    throw new ApiError(409, "Technology report slug already exists");
  }

  const report = await TechnologyReport.create({
    ...pickFields(payload, REPORT_FIELDS),
    title,
    slug,
    status: NEWS_STATUSES.DRAFT,
    publishedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return TechnologyReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateTechReport(id, payload, adminUserId) {
  const report = await TechnologyReport.findById(id);
  if (!report) throw new ApiError(404, "Technology report not found");

  if (payload.category !== undefined) {
    const cat = await TechnologyCategory.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, "Referenced technology category not found");
    if (report.status === NEWS_STATUSES.PUBLISHED && !cat.isActive) {
      throw new ApiError(400, "Published reports cannot use an inactive category");
    }
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await TechnologyReport.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Technology report slug already exists");
    }
    report.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, REPORT_FIELDS);
  if (safeUpdates.title !== undefined) safeUpdates.title = normalizeWhitespace(safeUpdates.title);

  const isPublished = report.status === NEWS_STATUSES.PUBLISHED;
  await validateReportReferences({
    relatedOrganizations:
      safeUpdates.relatedOrganizations !== undefined
        ? safeUpdates.relatedOrganizations
        : report.relatedOrganizations,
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
    const cat = await TechnologyCategory.findById(safeUpdates.category || report.category).lean();
    if (!cat || !cat.isActive) {
      throw new ApiError(400, "Published reports must belong to an active technology category");
    }
    const nextSources = safeUpdates.sources !== undefined ? safeUpdates.sources : report.sources;
    const sourcesOk =
      Array.isArray(nextSources) &&
      nextSources.length > 0 &&
      nextSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
    if (!sourcesOk) {
      throw new ApiError(400, "Published technology reports must retain at least one valid source");
    }
  }

  Object.assign(report, safeUpdates);
  report.updatedBy = adminUserId;
  await report.save();

  return TechnologyReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function publishTechReport(id, adminUserId) {
  const report = await TechnologyReport.findById(id);
  if (!report) throw new ApiError(404, "Technology report not found");

  const sourcesOk =
    Array.isArray(report.sources) &&
    report.sources.length > 0 &&
    report.sources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));

  if (!report.title || !report.summary || !report.content || !sourcesOk) {
    throw new ApiError(
      400,
      "Cannot publish incomplete technology report; title, summary, content, and at least one valid source are required"
    );
  }

  const cat = await TechnologyCategory.findById(report.category).lean();
  if (!cat || !cat.isActive) {
    throw new ApiError(400, "Cannot publish report under a missing or inactive technology category");
  }

  await validateReportReferences({
    relatedOrganizations: report.relatedOrganizations,
    relatedInitiatives: report.relatedInitiatives,
    relatedIndicators: report.relatedIndicators,
    requireVerifiedEntities: true,
  });

  report.status = NEWS_STATUSES.PUBLISHED;
  if (!report.publishedAt) report.publishedAt = new Date();
  report.updatedBy = adminUserId;
  await report.save();

  return TechnologyReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function archiveTechReport(id, adminUserId) {
  const report = await TechnologyReport.findById(id);
  if (!report) throw new ApiError(404, "Technology report not found");
  report.status = NEWS_STATUSES.ARCHIVED;
  report.updatedBy = adminUserId;
  await report.save();

  return TechnologyReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function deleteTechReport(id) {
  const report = await TechnologyReport.findById(id).lean();
  if (!report) throw new ApiError(404, "Technology report not found");
  if (report.status === NEWS_STATUSES.PUBLISHED) {
    throw new ApiError(409, "Published reports must be archived before deletion");
  }
  await TechnologyReport.findByIdAndDelete(id);
  return { deleted: true };
}

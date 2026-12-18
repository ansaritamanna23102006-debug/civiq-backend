import BusinessProfile from "../models/BusinessProfile.js";
import DataSource from "../models/DataSource.js";
import EconomicReport from "../models/EconomicReport.js";
import EconomyCategory from "../models/EconomyCategory.js";
import Indicator from "../models/Indicator.js";
import IndustrySector from "../models/IndustrySector.js";
import { NEWS_STATUSES } from "../utils/statusConstants.js";
import TradeRecord from "../models/TradeRecord.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug, slugify } from "../utils/slugUtils.js";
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

// ---------- Economy Categories ----------
export async function deleteEconomyCategory(id) {
  const cat = await EconomyCategory.findById(id).lean();
  if (!cat) throw new ApiError(404, "Economy category not found");

  const inUse = await EconomicReport.exists({ category: id });
  if (inUse) {
    throw new ApiError(409, "Cannot delete economy category referenced by economic reports");
  }
  await EconomyCategory.findByIdAndDelete(id);
  return { deleted: true };
}

// ---------- Industry Sectors ----------
const SECTOR_FIELDS = [
  "name",
  "description",
  "overview",
  "importance",
  "keyActivities",
  "majorSubsectors",
  "challenges",
  "opportunities",
  "governmentInitiatives",
  "relatedIndicatorSlugs",
  "relatedTopics",
  "image",
  "isActive",
];

export async function createSector(payload, adminUserId) {
  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(payload.name, (c) => IndustrySector.exists({ slug: c }));

  if (payload.slug && (await IndustrySector.exists({ slug }))) {
    throw new ApiError(409, "Industry sector slug already exists");
  }

  const sector = await IndustrySector.create({
    ...pickFields(payload, SECTOR_FIELDS),
    slug,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return sector.toObject();
}

export async function updateSector(id, payload, adminUserId) {
  const sector = await IndustrySector.findById(id);
  if (!sector) throw new ApiError(404, "Industry sector not found");

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug) || payload.slug.trim().toLowerCase();
    if (await IndustrySector.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Industry sector slug already exists");
    }
    sector.slug = nextSlug;
  }

  Object.assign(sector, pickFields(payload, SECTOR_FIELDS));
  sector.updatedBy = adminUserId;
  await sector.save();
  return sector.toObject();
}

export async function setSectorStatus(id, isActive, adminUserId) {
  const sector = await IndustrySector.findById(id);
  if (!sector) throw new ApiError(404, "Industry sector not found");
  sector.isActive = isActive;
  sector.updatedBy = adminUserId;
  await sector.save();
  return sector.toObject();
}

// ---------- Business Profiles ----------
const BUSINESS_FIELDS = [
  "name",
  "description",
  "overview",
  "businessType",
  "industrySector",
  "headquarters",
  "foundedYear",
  "website",
  "officialSourceUrl",
  "operatingRegions",
  "businessModel",
  "productsAndServices",
  "keyDevelopments",
  "sourceName",
  "sourceUrl",
  "isFeatured",
  "isActive",
];

const BUSINESS_SENSITIVE_FIELDS = [
  "name",
  "description",
  "overview",
  "businessType",
  "industrySector",
  "headquarters",
  "foundedYear",
  "website",
  "officialSourceUrl",
  "operatingRegions",
  "businessModel",
  "productsAndServices",
  "keyDevelopments",
  "sourceName",
  "sourceUrl",
];

export async function createBusinessProfile(payload, adminUserId) {
  const sector = await IndustrySector.findById(payload.industrySector).lean();
  if (!sector) throw new ApiError(404, "Referenced industry sector not found");

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(payload.name, (c) => BusinessProfile.exists({ slug: c }));

  if (payload.slug && (await BusinessProfile.exists({ slug }))) {
    throw new ApiError(409, "Business profile slug already exists");
  }

  const profile = await BusinessProfile.create({
    ...pickFields(payload, BUSINESS_FIELDS),
    slug,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return BusinessProfile.findById(profile._id)
    .populate({ path: "industrySector", select: "name slug" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateBusinessProfile(id, payload, adminUserId) {
  const profile = await BusinessProfile.findById(id);
  if (!profile) throw new ApiError(404, "Business profile not found");

  if (payload.industrySector !== undefined) {
    const sector = await IndustrySector.findById(payload.industrySector).lean();
    if (!sector) throw new ApiError(404, "Referenced industry sector not found");
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await BusinessProfile.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Business profile slug already exists");
    }
    profile.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, BUSINESS_FIELDS);
  const hasSubstantiveChange = BUSINESS_SENSITIVE_FIELDS.some(
    (f) =>
      Object.prototype.hasOwnProperty.call(safeUpdates, f) &&
      JSON.stringify(safeUpdates[f]) !== JSON.stringify(profile[f])
  );

  Object.assign(profile, safeUpdates);
  if (
    hasSubstantiveChange &&
    (profile.verificationStatus === "VERIFIED" || profile.verificationStatus === "DISPUTED")
  ) {
    profile.verificationStatus = "PENDING";
    profile.verifiedAt = null;
    profile.verifiedBy = null;
  }

  profile.updatedBy = adminUserId;
  await profile.save();

  return BusinessProfile.findById(profile._id)
    .populate({ path: "industrySector", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyBusinessProfile(id, verificationStatus, adminUserId) {
  const profile = await BusinessProfile.findById(id);
  if (!profile) throw new ApiError(404, "Business profile not found");

  if (
    verificationStatus === "VERIFIED" &&
    (!profile.sourceName || !isSafeHttpUrl(profile.sourceUrl))
  ) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  profile.verificationStatus = verificationStatus;
  profile.verifiedAt = reviewed ? new Date() : null;
  profile.verifiedBy = reviewed ? adminUserId : null;
  profile.updatedBy = adminUserId;
  await profile.save();

  return BusinessProfile.findById(profile._id)
    .populate({ path: "industrySector", select: "name slug" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setBusinessStatus(id, isActive, adminUserId) {
  const profile = await BusinessProfile.findById(id);
  if (!profile) throw new ApiError(404, "Business profile not found");
  profile.isActive = isActive;
  profile.updatedBy = adminUserId;
  await profile.save();
  return profile.toObject();
}

// ---------- Trade Records ----------
const TRADE_FIELDS = [
  "tradeType",
  "tradeCategory",
  "partnerCountry",
  "productCategory",
  "value",
  "currency",
  "unit",
  "reportingYear",
  "periodType",
  "periodLabel",
  "periodStart",
  "periodEnd",
  "dataSource",
  "sourceName",
  "sourceUrl",
];

export async function createTradeRecord(payload, adminUserId) {
  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }

  const safeData = pickFields(payload, TRADE_FIELDS);
  safeData.partnerCountry = safeData.partnerCountry.trim().replace(/\s+/g, " ");
  safeData.productCategory = safeData.productCategory.trim().replace(/\s+/g, " ");
  safeData.currency = safeData.currency.trim().toUpperCase();
  safeData.unit = safeData.unit.trim().replace(/\s+/g, " ");
  safeData.periodLabel = safeData.periodLabel.trim().replace(/\s+/g, " ");

  const duplicate = await TradeRecord.exists({
    tradeType: safeData.tradeType,
    tradeCategory: safeData.tradeCategory,
    partnerCountry: safeData.partnerCountry,
    productCategory: safeData.productCategory,
    reportingYear: safeData.reportingYear,
    periodType: safeData.periodType,
    periodLabel: safeData.periodLabel,
  }).collation({ locale: "en", strength: 2 });
  if (duplicate) {
    throw new ApiError(409, "Trade record already exists for this partner, product, and reporting period");
  }

  const record = await TradeRecord.create({
    ...safeData,
    verificationStatus: "UNVERIFIED",
    verifiedBy: null,
    verifiedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return TradeRecord.findById(record._id)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateTradeRecord(id, payload, adminUserId) {
  const record = await TradeRecord.findById(id);
  if (!record) throw new ApiError(404, "Trade record not found");

  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) throw new ApiError(404, "Referenced data source not found");
  }

  const nextStart = payload.periodStart ? new Date(payload.periodStart) : record.periodStart;
  const nextEnd = payload.periodEnd ? new Date(payload.periodEnd) : record.periodEnd;
  if (nextEnd < nextStart) {
    throw new ApiError(400, "periodEnd must be greater than or equal to periodStart");
  }

  const safeUpdates = pickFields(payload, TRADE_FIELDS);
  if (safeUpdates.partnerCountry !== undefined) {
    safeUpdates.partnerCountry = safeUpdates.partnerCountry.trim().replace(/\s+/g, " ");
  }
  if (safeUpdates.productCategory !== undefined) {
    safeUpdates.productCategory = safeUpdates.productCategory.trim().replace(/\s+/g, " ");
  }
  if (safeUpdates.unit !== undefined) {
    safeUpdates.unit = safeUpdates.unit.trim().replace(/\s+/g, " ");
  }
  if (safeUpdates.currency !== undefined) {
    safeUpdates.currency = safeUpdates.currency.trim().toUpperCase();
  }
  if (safeUpdates.periodLabel !== undefined) {
    safeUpdates.periodLabel = safeUpdates.periodLabel.trim().replace(/\s+/g, " ");
  }

  const hasSubstantiveChange = TRADE_FIELDS.some((f) => {
    if (!Object.prototype.hasOwnProperty.call(safeUpdates, f)) return false;
    if (f === "periodStart" || f === "periodEnd") {
      return new Date(safeUpdates[f]).getTime() !== new Date(record[f]).getTime();
    }
    return JSON.stringify(safeUpdates[f]) !== JSON.stringify(record[f]);
  });

  Object.assign(record, safeUpdates);
  if (
    hasSubstantiveChange &&
    (record.verificationStatus === "VERIFIED" || record.verificationStatus === "DISPUTED")
  ) {
    record.verificationStatus = "PENDING";
    record.verifiedAt = null;
    record.verifiedBy = null;
  }

  record.updatedBy = adminUserId;
  await record.save();

  return TradeRecord.findById(record._id)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyTradeRecord(id, verificationStatus, adminUserId) {
  const record = await TradeRecord.findById(id);
  if (!record) throw new ApiError(404, "Trade record not found");

  if (
    verificationStatus === "VERIFIED" &&
    (!record.sourceName || !isSafeHttpUrl(record.sourceUrl))
  ) {
    throw new ApiError(400, "Valid sourceName and sourceUrl are required before verifying");
  }

  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  record.verificationStatus = verificationStatus;
  record.verifiedAt = reviewed ? new Date() : null;
  record.verifiedBy = reviewed ? adminUserId : null;
  record.updatedBy = adminUserId;
  await record.save();

  return TradeRecord.findById(record._id)
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

// ---------- Economic Reports ----------
const REPORT_FIELDS = [
  "title",
  "summary",
  "content",
  "category",
  "reportType",
  "keyTakeaways",
  "background",
  "whyItMatters",
  "relatedIndicators",
  "relatedSectors",
  "sources",
];

async function validateReportReferences({ relatedSectors, relatedIndicators }) {
  if (Array.isArray(relatedSectors) && relatedSectors.length > 0) {
    const uniqueSectorIds = [...new Set(relatedSectors.map((id) => String(id)))];
    const activeCount = await IndustrySector.countDocuments({
      _id: { $in: uniqueSectorIds },
      isActive: true,
    });
    if (activeCount !== uniqueSectorIds.length) {
      throw new ApiError(400, "All relatedSectors must reference existing and active industry sectors");
    }
  }

  if (Array.isArray(relatedIndicators) && relatedIndicators.length > 0) {
    const normalizedSlugs = [...new Set(relatedIndicators.map((s) => String(s).trim().toLowerCase()))];
    const activeCount = await Indicator.countDocuments({
      slug: { $in: normalizedSlugs },
      isActive: true,
    });
    if (activeCount !== normalizedSlugs.length) {
      throw new ApiError(400, "All relatedIndicators must reference existing active indicators");
    }
  }
}

export async function createEconomicReport(payload, adminUserId) {
  const cat = await EconomyCategory.findById(payload.category).lean();
  if (!cat) throw new ApiError(404, "Referenced economy category not found");

  await validateReportReferences({
    relatedSectors: payload.relatedSectors,
    relatedIndicators: payload.relatedIndicators,
  });

  const slug = payload.slug
    ? payload.slug.trim().toLowerCase()
    : await generateUniqueSlug(payload.title, (c) => EconomicReport.exists({ slug: c }));

  if (payload.slug && (await EconomicReport.exists({ slug }))) {
    throw new ApiError(409, "Economic report slug already exists");
  }

  const report = await EconomicReport.create({
    ...pickFields(payload, REPORT_FIELDS),
    slug,
    status: NEWS_STATUSES.DRAFT,
    publishedAt: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return EconomicReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateEconomicReport(id, payload, adminUserId) {
  const report = await EconomicReport.findById(id);
  if (!report) throw new ApiError(404, "Economic report not found");

  if (payload.category !== undefined) {
    const cat = await EconomyCategory.findById(payload.category).lean();
    if (!cat) throw new ApiError(404, "Referenced economy category not found");
    if (report.status === NEWS_STATUSES.PUBLISHED && !cat.isActive) {
      throw new ApiError(400, "Published reports cannot use an inactive category");
    }
  }
  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    if (await EconomicReport.exists({ slug: nextSlug, _id: { $ne: id } })) {
      throw new ApiError(409, "Economic report slug already exists");
    }
    report.slug = nextSlug;
  }

  const safeUpdates = pickFields(payload, REPORT_FIELDS);
  await validateReportReferences({
    relatedSectors: safeUpdates.relatedSectors,
    relatedIndicators: safeUpdates.relatedIndicators,
  });

  if (report.status === NEWS_STATUSES.PUBLISHED) {
    const nextSources = safeUpdates.sources !== undefined ? safeUpdates.sources : report.sources;
    const allSourcesValid =
      Array.isArray(nextSources) &&
      nextSources.length > 0 &&
      nextSources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));
    if (!allSourcesValid) {
      throw new ApiError(400, "Published economic reports must retain at least one valid source");
    }
  }

  Object.assign(report, safeUpdates);
  report.updatedBy = adminUserId;
  await report.save();

  return EconomicReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function publishEconomicReport(id, adminUserId) {
  const report = await EconomicReport.findById(id);
  if (!report) throw new ApiError(404, "Economic report not found");

  const hasValidSources =
    Array.isArray(report.sources) &&
    report.sources.length > 0 &&
    report.sources.every((s) => s && s.sourceName && isSafeHttpUrl(s.sourceUrl));

  if (!report.title || !report.summary || !report.content || !hasValidSources) {
    throw new ApiError(
      400,
      "Cannot publish incomplete economic report; title, summary, content, and at least one valid source are required"
    );
  }

  const cat = await EconomyCategory.findById(report.category).lean();
  if (!cat || !cat.isActive) {
    throw new ApiError(400, "Cannot publish report under a missing or inactive economy category");
  }

  await validateReportReferences({
    relatedSectors: report.relatedSectors,
    relatedIndicators: report.relatedIndicators,
  });

  report.status = NEWS_STATUSES.PUBLISHED;
  if (!report.publishedAt) report.publishedAt = new Date();
  report.updatedBy = adminUserId;
  await report.save();

  return EconomicReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function archiveEconomicReport(id, adminUserId) {
  const report = await EconomicReport.findById(id);
  if (!report) throw new ApiError(404, "Economic report not found");

  report.status = NEWS_STATUSES.ARCHIVED;
  report.updatedBy = adminUserId;
  await report.save();

  return EconomicReport.findById(report._id)
    .populate({ path: "category", select: "name slug icon" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

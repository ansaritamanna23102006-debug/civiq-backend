import mongoose from "mongoose";
import DataSource from "../models/DataSource.js";
import Indicator from "../models/Indicator.js";
import IndicatorCategory from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  calculateAbsoluteChange,
  calculatePercentageChange,
  computeTrend,
  findLatestObservation,
  sortObservationsChronologically,
  validateValueForDataType,
} from "../utils/indicatorCalculations.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";

const INDICATOR_MUTABLE_FIELDS = [
  "name",
  "description",
  "shortDescription",
  "category",
  "unit",
  "dataType",
  "geographyLevel",
  "country",
  "state",
  "stateCode",
  "sourceName",
  "sourceUrl",
  "sourceOrganization",
  "methodology",
  "limitations",
  "notes",
  "isFeatured",
  "isActive",
];

const OBSERVATION_MUTABLE_FIELDS = [
  "dataSource",
  "value",
  "previousValue",
  "changeValue",
  "changePercentage",
  "geographyLevel",
  "country",
  "state",
  "stateCode",
  "reportingYear",
  "periodType",
  "periodLabel",
  "periodStart",
  "periodEnd",
  "sourceName",
  "sourceUrl",
  "sourceOrganization",
  "sourcePublishedAt",
  "dataCollectedAt",
];

const OBSERVATION_SENSITIVE_FIELDS = [
  "value",
  "previousValue",
  "changeValue",
  "changePercentage",
  "geographyLevel",
  "state",
  "stateCode",
  "reportingYear",
  "periodType",
  "periodLabel",
  "periodStart",
  "periodEnd",
  "sourceName",
  "sourceUrl",
  "sourceOrganization",
];

function pickFields(source, allowed) {
  const result = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

export async function syncIndicatorLatestSnapshot(indicatorId) {
  const indicator = await Indicator.findById(indicatorId);
  if (!indicator) return null;

  const verifiedNational = await IndicatorObservation.find({
    indicator: indicator._id,
    geographyLevel: "NATIONAL",
    verificationStatus: "VERIFIED",
  }).lean();

  if (verifiedNational.length === 0) {
    indicator.value = null;
    indicator.previousValue = null;
    indicator.changeValue = null;
    indicator.changePercentage = null;
    indicator.trend = "UNKNOWN";
    indicator.reportingYear = null;
    indicator.periodType = null;
    indicator.periodLabel = "";
    indicator.periodStart = null;
    indicator.periodEnd = null;
    indicator.publishedAt = null;
    indicator.sourceName = "";
    indicator.sourceUrl = "";
    indicator.sourceOrganization = "";
    indicator.sourcePublishedAt = null;
    indicator.dataCollectedAt = null;
    indicator.verifiedAt = null;
    indicator.verifiedBy = null;
    indicator.verificationStatus = "UNVERIFIED";
    await indicator.save();
    return indicator;
  }

  const latest = findLatestObservation(verifiedNational);
  const samePeriodType = verifiedNational.filter(
    (obs) => obs.periodType === latest.periodType && obs.unit === latest.unit
  );
  const orderedSameType = sortObservationsChronologically(samePeriodType, "asc");
  const trendResult = computeTrend(orderedSameType);

  const prevObs =
    orderedSameType.length >= 2 ? orderedSameType[orderedSameType.length - 2] : null;
  const previousValue =
    latest.previousValue !== null && latest.previousValue !== undefined
      ? latest.previousValue
      : prevObs
        ? prevObs.value
        : null;
  const changeValue =
    latest.changeValue !== null && latest.changeValue !== undefined
      ? latest.changeValue
      : calculateAbsoluteChange(latest.value, previousValue);
  const changePercentage =
    latest.changePercentage !== null && latest.changePercentage !== undefined
      ? latest.changePercentage
      : calculatePercentageChange(latest.value, previousValue, {
          currentUnit: latest.unit,
          previousUnit: prevObs?.unit || latest.unit,
        });

  indicator.value = latest.value;
  indicator.previousValue = previousValue;
  indicator.changeValue = changeValue;
  indicator.changePercentage = changePercentage;
  indicator.trend = trendResult.sufficientData ? trendResult.trend : "UNKNOWN";
  indicator.reportingYear = latest.reportingYear;
  indicator.periodType = latest.periodType;
  indicator.periodLabel = latest.periodLabel;
  indicator.periodStart = latest.periodStart;
  indicator.periodEnd = latest.periodEnd;
  indicator.publishedAt = latest.sourcePublishedAt || latest.verifiedAt;
  indicator.sourceName = latest.sourceName;
  indicator.sourceUrl = latest.sourceUrl;
  indicator.sourceOrganization = latest.sourceOrganization;
  indicator.sourcePublishedAt = latest.sourcePublishedAt;
  indicator.dataCollectedAt = latest.dataCollectedAt;
  indicator.verifiedAt = latest.verifiedAt;
  indicator.verifiedBy = latest.verifiedBy;
  indicator.verificationStatus = "VERIFIED";

  await indicator.save();
  return indicator;
}

export async function createIndicator(payload, adminUserId) {
  const category = await IndicatorCategory.findById(payload.category).lean();
  if (!category) {
    throw new ApiError(404, "Referenced indicator category not found");
  }

  let slug;
  if (payload.slug) {
    slug = payload.slug.trim().toLowerCase();
    const duplicate = await Indicator.exists({ slug });
    if (duplicate) {
      throw new ApiError(409, "Indicator slug already exists");
    }
  } else {
    slug = await generateUniqueSlug(payload.name, (candidate) =>
      Indicator.exists({ slug: candidate })
    );
  }

  const safeData = pickFields(payload, INDICATOR_MUTABLE_FIELDS);
  const indicator = await Indicator.create({
    ...safeData,
    slug,
    value: null,
    previousValue: null,
    changeValue: null,
    changePercentage: null,
    trend: "UNKNOWN",
    verificationStatus: "UNVERIFIED",
    verifiedAt: null,
    verifiedBy: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return Indicator.findById(indicator._id)
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateIndicator(id, payload, adminUserId) {
  const indicator = await Indicator.findById(id);
  if (!indicator) {
    throw new ApiError(404, "Indicator not found");
  }

  if (payload.category !== undefined) {
    const category = await IndicatorCategory.findById(payload.category).lean();
    if (!category) {
      throw new ApiError(404, "Referenced indicator category not found");
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = payload.slug.trim().toLowerCase();
    const conflict = await Indicator.exists({ slug: nextSlug, _id: { $ne: id } });
    if (conflict) {
      throw new ApiError(409, "Indicator slug already exists");
    }
    indicator.slug = nextSlug;
  }

  if (payload.unit !== undefined && payload.unit.trim() !== indicator.unit) {
    const hasObservations = await IndicatorObservation.exists({ indicator: id });
    if (hasObservations) {
      throw new ApiError(
        409,
        "Cannot change indicator unit while historical observations exist"
      );
    }
  }

  const safeUpdates = pickFields(payload, INDICATOR_MUTABLE_FIELDS);
  Object.assign(indicator, safeUpdates);
  indicator.updatedBy = adminUserId;
  await indicator.save();

  return Indicator.findById(indicator._id)
    .populate({ path: "category", select: "name slug icon isActive" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function setIndicatorFeatured(id, isFeatured, adminUserId) {
  const indicator = await Indicator.findById(id);
  if (!indicator) {
    throw new ApiError(404, "Indicator not found");
  }

  indicator.isFeatured = isFeatured;
  indicator.updatedBy = adminUserId;
  await indicator.save();

  return Indicator.findById(indicator._id)
    .populate({ path: "category", select: "name slug icon isActive" })
    .lean();
}

export async function createObservation(indicatorId, payload, adminUserId) {
  const indicator = await Indicator.findById(indicatorId).lean();
  if (!indicator) {
    throw new ApiError(404, "Indicator not found");
  }

  const valueError = validateValueForDataType(payload.value, indicator.dataType);
  if (valueError) {
    throw new ApiError(400, valueError);
  }

  const unit = payload.unit ? payload.unit.trim() : indicator.unit;
  if (unit !== indicator.unit) {
    throw new ApiError(400, `Observation unit '${unit}' does not match indicator unit '${indicator.unit}'`);
  }

  let resolvedSourceOrg = payload.sourceOrganization ? payload.sourceOrganization.trim() : "";
  if (payload.dataSource) {
    const ds = await DataSource.findById(payload.dataSource).lean();
    if (!ds) {
      throw new ApiError(404, "Referenced data source not found");
    }
    if (!resolvedSourceOrg) resolvedSourceOrg = ds.organization;
  }

  const geographyLevel = payload.geographyLevel || "NATIONAL";
  const state = geographyLevel === "NATIONAL" ? "" : String(payload.state || "").trim();
  const stateCode =
    geographyLevel === "NATIONAL" ? "" : String(payload.stateCode || "").trim().toUpperCase();
  const periodLabel = payload.periodLabel.trim().replace(/\s+/g, " ");

  const duplicate = await IndicatorObservation.exists({
    indicator: indicator._id,
    geographyLevel,
    stateCode,
    reportingYear: payload.reportingYear,
    periodType: payload.periodType,
    periodLabel,
  });
  if (duplicate) {
    throw new ApiError(409, "Observation already exists for this indicator, geography, and reporting period");
  }

  const previousValue = payload.previousValue ?? null;
  let changeValue = payload.changeValue ?? null;
  let changePercentage = payload.changePercentage ?? null;
  let isCalculatedChange = false;

  if (previousValue !== null && changeValue === null) {
    changeValue = calculateAbsoluteChange(payload.value, previousValue);
    isCalculatedChange = true;
  }
  if (previousValue !== null && changePercentage === null) {
    changePercentage = calculatePercentageChange(payload.value, previousValue, {
      currentUnit: unit,
      previousUnit: unit,
    });
    isCalculatedChange = true;
  }

  const safeObs = pickFields(payload, OBSERVATION_MUTABLE_FIELDS);
  const observation = await IndicatorObservation.create({
    ...safeObs,
    indicator: indicator._id,
    unit,
    geographyLevel,
    country: payload.country ? payload.country.trim() : "India",
    state,
    stateCode,
    periodLabel,
    previousValue,
    changeValue,
    changePercentage,
    isCalculatedChange,
    sourceOrganization: resolvedSourceOrg,
    verificationStatus: "UNVERIFIED",
    verifiedAt: null,
    verifiedBy: null,
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return IndicatorObservation.findById(observation._id)
    .populate({ path: "indicator", select: "name slug unit dataType" })
    .populate({ path: "dataSource", select: "name organization website" })
    .populate({ path: "createdBy updatedBy", select: "fullName email role" })
    .lean();
}

export async function updateObservation(id, payload, adminUserId) {
  const observation = await IndicatorObservation.findById(id);
  if (!observation) {
    throw new ApiError(404, "Indicator observation not found");
  }

  const indicator = await Indicator.findById(observation.indicator).lean();
  if (!indicator) {
    throw new ApiError(404, "Parent indicator not found");
  }

  if (payload.value !== undefined) {
    const valueError = validateValueForDataType(payload.value, indicator.dataType);
    if (valueError) {
      throw new ApiError(400, valueError);
    }
  }

  const nextStart = payload.periodStart ? new Date(payload.periodStart) : observation.periodStart;
  const nextEnd = payload.periodEnd ? new Date(payload.periodEnd) : observation.periodEnd;
  if (nextEnd < nextStart) {
    throw new ApiError(400, "periodEnd must be greater than or equal to periodStart");
  }

  const safeUpdates = pickFields(payload, OBSERVATION_MUTABLE_FIELDS);
  if (safeUpdates.periodLabel !== undefined) {
    safeUpdates.periodLabel = safeUpdates.periodLabel.trim().replace(/\s+/g, " ");
  }
  if (safeUpdates.geographyLevel === "NATIONAL") {
    safeUpdates.state = "";
    safeUpdates.stateCode = "";
  } else if (safeUpdates.stateCode) {
    safeUpdates.stateCode = String(safeUpdates.stateCode).trim().toUpperCase();
  }

  const hasSubstantiveChange = OBSERVATION_SENSITIVE_FIELDS.some(
    (field) =>
      Object.prototype.hasOwnProperty.call(safeUpdates, field) &&
      JSON.stringify(safeUpdates[field]) !== JSON.stringify(observation[field])
  );

  Object.assign(observation, safeUpdates);
  const explicitChangeProvided =
    Object.prototype.hasOwnProperty.call(safeUpdates, "changeValue") ||
    Object.prototype.hasOwnProperty.call(safeUpdates, "changePercentage");
  if (explicitChangeProvided) {
    observation.isCalculatedChange = false;
  } else if (
    (observation.isCalculatedChange ||
      Object.prototype.hasOwnProperty.call(safeUpdates, "value") ||
      Object.prototype.hasOwnProperty.call(safeUpdates, "previousValue")) &&
    observation.previousValue !== null &&
    observation.previousValue !== undefined
  ) {
    observation.changeValue = calculateAbsoluteChange(observation.value, observation.previousValue);
    observation.changePercentage = calculatePercentageChange(
      observation.value,
      observation.previousValue,
      { currentUnit: observation.unit, previousUnit: observation.unit }
    );
    observation.isCalculatedChange = true;
  }

  observation.updatedBy = adminUserId;

  if (
    hasSubstantiveChange &&
    (observation.verificationStatus === "VERIFIED" ||
      observation.verificationStatus === "DISPUTED")
  ) {
    observation.verificationStatus = "PENDING";
    observation.verifiedAt = null;
    observation.verifiedBy = null;
  }

  await observation.save();
  await syncIndicatorLatestSnapshot(observation.indicator);

  return IndicatorObservation.findById(observation._id)
    .populate({ path: "indicator", select: "name slug unit dataType" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function verifyObservation(id, verificationStatus, adminUserId) {
  const observation = await IndicatorObservation.findById(id);
  if (!observation) {
    throw new ApiError(404, "Indicator observation not found");
  }

  if (
    verificationStatus === "VERIFIED" &&
    (!observation.sourceName || !isSafeHttpUrl(observation.sourceUrl))
  ) {
    throw new ApiError(400, "Cannot verify observation without valid sourceName and sourceUrl");
  }

  const isReviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  observation.verificationStatus = verificationStatus;
  observation.verifiedAt = isReviewed ? new Date() : null;
  observation.verifiedBy = isReviewed ? adminUserId : null;
  observation.updatedBy = adminUserId;
  await observation.save();

  await syncIndicatorLatestSnapshot(observation.indicator);

  return IndicatorObservation.findById(observation._id)
    .populate({ path: "indicator", select: "name slug unit dataType" })
    .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
    .lean();
}

export async function listAdminIndicators(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.isActive === "true") filter.isActive = true;
  if (query.isActive === "false") filter.isActive = false;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.category && mongoose.Types.ObjectId.isValid(query.category)) {
    filter.category = query.category;
  }
  if (query.search && typeof query.search === "string" && query.search.trim()) {
    filter.$text = { $search: query.search.trim() };
  }

  const [indicators, total] = await Promise.all([
    Indicator.find(filter)
      .populate({ path: "category", select: "name slug icon isActive" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Indicator.countDocuments(filter),
  ]);

  return {
    indicators,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

export async function listAdminObservations(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.indicator && mongoose.Types.ObjectId.isValid(query.indicator)) {
    filter.indicator = query.indicator;
  }
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.geographyLevel) filter.geographyLevel = query.geographyLevel;
  if (query.stateCode) filter.stateCode = String(query.stateCode).trim().toUpperCase();
  if (query.year) {
    const year = Number.parseInt(query.year, 10);
    if (!Number.isNaN(year)) filter.reportingYear = year;
  }

  const [observations, total] = await Promise.all([
    IndicatorObservation.find(filter)
      .populate({ path: "indicator", select: "name slug unit dataType" })
      .populate({ path: "dataSource", select: "name organization website" })
      .populate({ path: "createdBy updatedBy verifiedBy", select: "fullName email role" })
      .sort({ reportingYear: -1, periodEnd: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    IndicatorObservation.countDocuments(filter),
  ]);

  return {
    observations,
    pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
  };
}

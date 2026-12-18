import DataSource from "../models/DataSource.js";
import GeographicRegion from "../models/GeographicRegion.js";
import Indicator from "../models/Indicator.js";
import MapLayer from "../models/MapLayer.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";
import { generateUniqueSlug } from "../utils/slugUtils.js";
import { isSafeHttpUrl } from "../validators/commonValidator.js";

function pickFields(src, allowed) {
  const out = {};
  for (const k of allowed) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

function buildAdminPagination(query = {}, defaultLimit = 20) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function hasChanged(doc, updates, fields) {
  return fields.some((f) => {
    if (!Object.prototype.hasOwnProperty.call(updates, f)) return false;
    return JSON.stringify(doc[f] ?? null) !== JSON.stringify(updates[f] ?? null);
  });
}

function resetVerificationIfSubstantive(doc, substantive) {
  if (substantive && (doc.verificationStatus === "VERIFIED" || doc.verificationStatus === "DISPUTED")) {
    doc.verificationStatus = "PENDING";
    doc.verifiedAt = null;
    doc.verifiedBy = null;
  }
}

function assertValidSources(sourceReferences) {
  if (!Array.isArray(sourceReferences) || sourceReferences.length === 0) {
    throw new ApiError(400, "At least one valid sourceReference is required before verification");
  }
  if (!sourceReferences.every((r) => r?.sourceName && isSafeHttpUrl(r?.sourceUrl))) {
    throw new ApiError(400, "All sourceReferences require sourceName and http(s) sourceUrl");
  }
}

async function assertRegionParentValid(regionId, parentId, regionType) {
  if (!parentId) return null;
  if (regionId && String(regionId) === String(parentId)) {
    throw new ApiError(400, "Geographic region cannot be its own parent");
  }
  let cursor = parentId;
  const seen = new Set(regionId ? [String(regionId)] : []);
  let directParent = null;
  for (let depth = 0; depth < 10 && cursor; depth += 1) {
    const key = String(cursor);
    if (seen.has(key)) throw new ApiError(400, "Circular geographic region hierarchy detected");
    seen.add(key);
    const parentDoc = await GeographicRegion.findById(cursor)
      .select("regionType parentRegion stateCode status isActive")
      .lean();
    if (!parentDoc) throw new ApiError(404, "Referenced parentRegion not found");
    if (depth === 0) directParent = parentDoc;
    cursor = parentDoc.parentRegion;
  }
  if (regionType === "DISTRICT" && !["STATE", "UNION_TERRITORY"].includes(directParent.regionType)) {
    throw new ApiError(400, "DISTRICT parentRegion must be a STATE or UNION_TERRITORY");
  }
  if ((regionType === "STATE" || regionType === "UNION_TERRITORY") && directParent.regionType !== "COUNTRY") {
    throw new ApiError(400, "STATE/UNION_TERRITORY parentRegion must be COUNTRY");
  }
  return directParent;
}

// ---------- Geographic Regions ----------
const REGION_FIELDS = [
  "name",
  "slug",
  "code",
  "officialIdentifier",
  "regionType",
  "parentRegion",
  "countryCode",
  "stateCode",
  "capital",
  "areaSqKm",
  "population",
  "populationCensusYear",
  "latitude",
  "longitude",
  "geometryStatus",
  "geometry",
  "geometrySource",
  "geometryVersion",
  "boundaryEffectiveDate",
  "historicalBoundaryNote",
  "sourceReferences",
  "dataSources",
  "isActive",
];
const REGION_SENSITIVE = REGION_FIELDS.filter((f) => f !== "isActive");

export async function listAdminRegions(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 25);
  const filter = {};
  if (query.regionType) filter.regionType = query.regionType;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  const [regions, total] = await Promise.all([
    GeographicRegion.find(filter)
      .select("-geometry")
      .populate({ path: "parentRegion", select: "name code regionType" })
      .sort({ regionType: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GeographicRegion.countDocuments(filter),
  ]);
  return { regions, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createGeographicRegion(payload, adminUserId) {
  const directParent = await assertRegionParentValid(null, payload.parentRegion, payload.regionType);
  if (payload.dataSources?.length) {
    const cnt = await DataSource.countDocuments({ _id: { $in: payload.dataSources } });
    if (cnt !== new Set(payload.dataSources.map(String)).size) {
      throw new ApiError(404, "One or more referenced DataSource records not found");
    }
  }
  const safe = pickFields(payload, REGION_FIELDS);
  const code = safe.code.trim().toUpperCase();
  if (await GeographicRegion.exists({ code })) {
    throw new ApiError(409, `Geographic region code '${code}' already exists`);
  }
  const stateCode =
    safe.regionType === "STATE" || safe.regionType === "UNION_TERRITORY"
      ? (safe.stateCode || code).trim().toUpperCase()
      : (safe.stateCode || directParent?.stateCode || "").trim().toUpperCase();

  if (
    (safe.regionType === "STATE" || safe.regionType === "UNION_TERRITORY") &&
    (await GeographicRegion.exists({
      regionType: { $in: ["STATE", "UNION_TERRITORY"] },
      stateCode,
      status: "ACTIVE",
    }))
  ) {
    throw new ApiError(409, `Active STATE/UNION_TERRITORY record already exists for stateCode '${stateCode}'`);
  }
  if (
    safe.regionType === "COUNTRY" &&
    (await GeographicRegion.exists({
      regionType: "COUNTRY",
      countryCode: (safe.countryCode || "IND").trim().toUpperCase(),
      status: "ACTIVE",
    }))
  ) {
    throw new ApiError(409, "Active COUNTRY record already exists for this countryCode");
  }

  if (safe.regionType === "DISTRICT" && directParent?.stateCode && stateCode !== directParent.stateCode) {
    throw new ApiError(400, "DISTRICT stateCode must match its parent STATE/UNION_TERRITORY stateCode");
  }

  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(`${safe.name}-${code}`, (c) => GeographicRegion.exists({ slug: c }));
  if (await GeographicRegion.exists({ slug })) throw new ApiError(409, "Geographic region slug already exists");

  const doc = await GeographicRegion.create({
    ...safe,
    code,
    stateCode,
    slug,
    status: "ACTIVE",
    verificationStatus: "UNVERIFIED",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateGeographicRegion(id, payload, adminUserId) {
  const doc = await GeographicRegion.findById(id);
  if (!doc) throw new ApiError(404, "Geographic region not found");
  if (Object.prototype.hasOwnProperty.call(payload, "parentRegion")) {
    await assertRegionParentValid(id, payload.parentRegion, payload.regionType || doc.regionType);
  }
  if (payload.dataSources?.length) {
    const cnt = await DataSource.countDocuments({ _id: { $in: payload.dataSources } });
    if (cnt !== new Set(payload.dataSources.map(String)).size) {
      throw new ApiError(404, "One or more referenced DataSource records not found");
    }
  }

  const safe = pickFields(payload, REGION_FIELDS);
  if (safe.code) safe.code = safe.code.trim().toUpperCase();
  if (safe.code && safe.code !== doc.code && (await GeographicRegion.exists({ code: safe.code, _id: { $ne: id } }))) {
    throw new ApiError(409, `Geographic region code '${safe.code}' already exists`);
  }
  const geometryChanging = hasChanged(doc, safe, ["geometry", "geometryStatus", "geometrySource", "geometryVersion"]);
  if (geometryChanging && (doc.geometrySource || doc.geometryVersion || doc.geometryStatus !== "UNAVAILABLE")) {
    doc.boundaryHistory.push({
      geometryStatus: doc.geometryStatus,
      geometrySource: doc.geometrySource,
      geometryVersion: doc.geometryVersion,
      boundaryEffectiveDate: doc.boundaryEffectiveDate,
      historicalBoundaryNote: doc.historicalBoundaryNote,
      recordedAt: new Date(),
    });
  }
  const substantive = hasChanged(doc, safe, REGION_SENSITIVE);
  Object.assign(doc, safe);
  if (doc.geometryStatus === "VERIFIED_BOUNDARY" && (!doc.geometry || !doc.geometrySource || !doc.geometryVersion)) {
    throw new ApiError(400, "VERIFIED_BOUNDARY region requires geometry, geometrySource, and geometryVersion");
  }
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function verifyGeographicRegion(id, verificationStatus, adminUserId) {
  const doc = await GeographicRegion.findById(id);
  if (!doc) throw new ApiError(404, "Geographic region not found");
  if (verificationStatus === "VERIFIED") {
    assertValidSources(doc.sourceReferences);
    if (doc.geometryStatus === "VERIFIED_BOUNDARY" && (!doc.geometry || !doc.geometrySource || !doc.geometryVersion)) {
      throw new ApiError(400, "VERIFIED_BOUNDARY region requires geometry, geometrySource, and geometryVersion");
    }
  }
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function archiveGeographicRegion(id, adminUserId) {
  const doc = await GeographicRegion.findById(id);
  if (!doc) throw new ApiError(404, "Geographic region not found");
  doc.status = "ARCHIVED";
  doc.isActive = false;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

// ---------- Map Layers ----------
const LAYER_FIELDS = [
  "name",
  "slug",
  "description",
  "layerType",
  "geographicScope",
  "dataSource",
  "indicator",
  "rankingIndex",
  "styleMetadata",
  "availabilityStatus",
  "unavailableReason",
  "sourceReferences",
  "reportingPeriod",
  "isActive",
];
const LAYER_SENSITIVE = LAYER_FIELDS.filter((f) => f !== "isActive");

async function assertLayerRefsValid(payload) {
  if (payload.dataSource && !(await DataSource.exists({ _id: payload.dataSource }))) {
    throw new ApiError(404, "Referenced DataSource not found");
  }
  if (payload.indicator) {
    const ind = await Indicator.findById(payload.indicator).select("isActive").lean();
    if (!ind) throw new ApiError(404, "Referenced Phase 4 Indicator not found");
    if (!ind.isActive) throw new ApiError(400, "Referenced Indicator is inactive");
  }
  if (payload.rankingIndex) {
    const idx = await RankingIndex.findById(payload.rankingIndex)
      .select("status verificationStatus isActive")
      .lean();
    if (!idx) throw new ApiError(404, "Referenced Phase 10 RankingIndex not found");
    if (!idx.isActive || idx.status !== "PUBLISHED" || idx.verificationStatus !== "VERIFIED") {
      throw new ApiError(400, "Referenced RankingIndex must be active, PUBLISHED, and VERIFIED");
    }
  }
}

export async function listAdminMapLayers(query = {}) {
  const { page, limit, skip } = buildAdminPagination(query, 20);
  const filter = {};
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
  if (query.layerType) filter.layerType = query.layerType;
  const [layers, total] = await Promise.all([
    MapLayer.find(filter)
      .populate({ path: "indicator", select: "name slug unit" })
      .populate({ path: "rankingIndex", select: "name slug edition reportingYear" })
      .sort({ layerType: 1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    MapLayer.countDocuments(filter),
  ]);
  return { layers, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
}

export async function createMapLayer(payload, adminUserId) {
  await assertLayerRefsValid(payload);
  const safe = pickFields(payload, LAYER_FIELDS);
  const slug = safe.slug
    ? safe.slug.trim().toLowerCase()
    : await generateUniqueSlug(safe.name, (c) => MapLayer.exists({ slug: c }));
  if (await MapLayer.exists({ slug })) throw new ApiError(409, "Map layer slug already exists");

  const doc = await MapLayer.create({
    ...safe,
    slug,
    publicationStatus: "DRAFT",
    verificationStatus: "UNVERIFIED",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
  return doc.toObject();
}

export async function updateMapLayer(id, payload, adminUserId) {
  const doc = await MapLayer.findById(id);
  if (!doc) throw new ApiError(404, "Map layer not found");
  await assertLayerRefsValid(payload);

  const safe = pickFields(payload, LAYER_FIELDS);
  const substantive = hasChanged(doc, safe, LAYER_SENSITIVE);
  Object.assign(doc, safe);
  resetVerificationIfSubstantive(doc, substantive);
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function verifyMapLayer(id, verificationStatus, adminUserId) {
  const doc = await MapLayer.findById(id);
  if (!doc) throw new ApiError(404, "Map layer not found");
  if (verificationStatus === "VERIFIED") {
    assertValidSources(doc.sourceReferences);
    await assertLayerRefsValid(doc);
  }
  const reviewed = verificationStatus === "VERIFIED" || verificationStatus === "DISPUTED";
  doc.verificationStatus = verificationStatus;
  doc.verifiedAt = reviewed ? new Date() : null;
  doc.verifiedBy = reviewed ? adminUserId : null;
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function publishMapLayer(id, adminUserId) {
  const doc = await MapLayer.findById(id);
  if (!doc) throw new ApiError(404, "Map layer not found");
  if (doc.verificationStatus !== "VERIFIED") {
    throw new ApiError(400, "Map layer must be VERIFIED before publishing");
  }
  assertValidSources(doc.sourceReferences);
  await assertLayerRefsValid(doc);
  doc.publicationStatus = "PUBLISHED";
  doc.publishedAt = doc.publishedAt || new Date();
  doc.updatedBy = adminUserId;
  await doc.save();
  return doc.toObject();
}

export async function deleteMapLayer(id) {
  const doc = await MapLayer.findById(id).lean();
  if (!doc) throw new ApiError(404, "Map layer not found");
  if (doc.publicationStatus === "PUBLISHED" && doc.isActive) {
    throw new ApiError(409, "Cannot delete an active PUBLISHED map layer; deactivate or archive it instead");
  }
  await MapLayer.findByIdAndDelete(id);
  return { deleted: true };
}

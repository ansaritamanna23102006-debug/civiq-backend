import {
  VERIFIED_CATALOG_META,
  VERIFIED_STATES_CATALOG,
} from "../data/verifiedStatesCatalog.js";
import StateProfile from "../models/StateProfile.js";
import { ApiError } from "../utils/apiResponse.js";

const PUBLIC_SELECT = "-__v";

export async function seedVerifiedStatesCatalog() {
  await StateProfile.syncIndexes().catch(() => {});

  const ops = VERIFIED_STATES_CATALOG.map((item) => ({
    updateOne: {
      filter: { stateId: item.stateId },
      update: {
        $set: {
          slug: item.slug,
          stateName: item.stateName,
          jurisdictionType: item.jurisdictionType,
          capital: item.capital,
          areaSqKm: item.areaSqKm,
          areaNotes: item.areaNotes,
          hasLegislature: item.hasLegislature,
          lokSabhaSeats: item.lokSabhaSeats,
          assemblySeats: item.assemblySeats,
          governance: item.governance,
          populationCensus2011: item.populationCensus2011,
          populationProjection2026: item.populationProjection2026,
          healthcareNitiRound4: item.healthcareNitiRound4,
          healthcareImrSrs2021: item.healthcareImrSrs2021,
          healthcareMmr: item.healthcareMmr,
          healthcareInstitutionalBirths: item.healthcareInstitutionalBirths,
          healthcareImmunization: item.healthcareImmunization,
          economyGsdp2023_24: item.economyGsdp2023_24,
          literacyPlfs2023_24: item.literacyPlfs2023_24,
          auditCorrections: item.auditCorrections,
          lastVerifiedAt: item.lastVerifiedAt,
        },
        // Append historical observations only if not already seeded so history is never overwritten
        $setOnInsert: {
          historicalObservations: item.historicalObservations,
        },
      },
      upsert: true,
    },
  }));

  await StateProfile.bulkWrite(ops, { ordered: false });
  const total = await StateProfile.countDocuments();
  return { seeded: true, count: VERIFIED_STATES_CATALOG.length, total };
}

function summarizeJurisdictions(records, storage) {
  const statesCount = records.filter((r) => r.jurisdictionType === "STATE").length;
  const utsCount = records.filter((r) => r.jurisdictionType === "UNION_TERRITORY").length;
  const legislatureCount = records.filter((r) => r.hasLegislature).length;
  const nonLegislatureUtCount = records.filter(
    (r) => r.jurisdictionType === "UNION_TERRITORY" && !r.hasLegislature
  ).length;

  return {
    storage,
    lastVerifiedAt: VERIFIED_CATALOG_META.lastVerifiedAt,
    counts: {
      total: records.length,
      states: statesCount,
      unionTerritories: utsCount,
      withLegislature: legislatureCount,
      withoutLegislature: nonLegislatureUtCount,
      totalLokSabhaSeats: records.reduce((sum, r) => sum + (Number(r.lokSabhaSeats) || 0), 0),
    },
    sources: VERIFIED_CATALOG_META.sources,
  };
}

export async function listVerifiedMapStates(query = {}) {
  const filter = {};
  if (query.jurisdictionType && ["STATE", "UNION_TERRITORY"].includes(String(query.jurisdictionType).toUpperCase())) {
    filter.jurisdictionType = String(query.jurisdictionType).toUpperCase();
  }
  if (query.search) {
    const q = String(query.search).trim().toLowerCase();
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ stateName: rx }, { capital: rx }, { stateId: rx }, { "governance.chiefMinister": rx }];
  }

  let dbRecords = [];
  try {
    if (StateProfile.db?.readyState === 1) {
      dbRecords = await StateProfile.find(filter).select(PUBLIC_SELECT).sort({ stateName: 1 }).lean();
    }
  } catch {
    dbRecords = [];
  }

  if (dbRecords.length === VERIFIED_STATES_CATALOG.length || (Object.keys(filter).length > 0 && dbRecords.length > 0)) {
    return {
      jurisdictions: dbRecords,
      ...summarizeJurisdictions(dbRecords, "mongodb"),
    };
  }

  // Keep read-only production safe until Atlas seed is approved
  let fallback = [...VERIFIED_STATES_CATALOG];
  if (filter.jurisdictionType) {
    fallback = fallback.filter((r) => r.jurisdictionType === filter.jurisdictionType);
  }
  if (query.search) {
    const q = String(query.search).trim().toLowerCase();
    fallback = fallback.filter(
      (r) =>
        r.stateName.toLowerCase().includes(q) ||
        r.capital.toLowerCase().includes(q) ||
        r.stateId.toLowerCase().includes(q) ||
        (r.governance.chiefMinister || "").toLowerCase().includes(q)
    );
  }

  return {
    jurisdictions: fallback.sort((a, b) => a.stateName.localeCompare(b.stateName)),
    ...summarizeJurisdictions(fallback, "verified_catalog"),
  };
}

export async function getVerifiedMapStateDetail(stateCode) {
  const code = String(stateCode || "").trim().toUpperCase();
  const slug = String(stateCode || "").trim().toLowerCase();
  if (!code) throw new ApiError(400, "State or UT code is required");

  let record = null;
  let storage = "verified_catalog";
  try {
    if (StateProfile.db?.readyState === 1) {
      record = await StateProfile.findOne({ $or: [{ stateId: code }, { slug }] })
        .select(PUBLIC_SELECT)
        .lean();
      if (record) storage = "mongodb";
    }
  } catch {
    record = null;
  }

  if (!record) {
    record = VERIFIED_STATES_CATALOG.find((r) => r.stateId === code || r.slug === slug) || null;
  }
  if (!record) throw new ApiError(404, `Verified State or UT '${code}' not found`);

  return {
    jurisdiction: record,
    storage,
    lastVerifiedAt: VERIFIED_CATALOG_META.lastVerifiedAt,
  };
}

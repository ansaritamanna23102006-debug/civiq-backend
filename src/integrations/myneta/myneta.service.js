import env from "../../config/env.js";
import { ApiError } from "../../utils/apiResponse.js";
import logger from "../../utils/logger.js";
import { fetchLokSabhaMpsRaw, fetchMlasRaw } from "./myneta.client.js";
import { MYNETA_ATTRIBUTION, normalizeMyNetaCollection, normalizeStateName } from "./myneta.mapper.js";

const cacheStore = new Map();
const inFlightRequests = new Map();

export function resetMyNetaCache() {
  cacheStore.clear();
  inFlightRequests.clear();
}

async function getDatasetWithCache(cacheKey, loader) {
  const now = Date.now();
  const ttlMs = env.externalCacheTtlSeconds * 1000;
  const staleTtlMs = env.externalStaleTtlSeconds * 1000;

  const cached = cacheStore.get(cacheKey);
  if (cached && now < cached.freshUntil) {
    return {
      ...cached.payload,
      isStale: false,
      staleReason: null,
      cacheHit: true,
    };
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const pending = (async () => {
    try {
      const fresh = await loader();
      cacheStore.set(cacheKey, {
        payload: fresh,
        freshUntil: Date.now() + ttlMs,
        staleUntil: Date.now() + staleTtlMs,
      });
      return {
        ...fresh,
        isStale: false,
        staleReason: null,
        cacheHit: false,
      };
    } catch (err) {
      if (cached && Date.now() < cached.staleUntil) {
        logger.warn("Serving stale MyNeta cache after upstream failure", {
          cacheKey,
          reason: err.message,
        });
        return {
          ...cached.payload,
          isStale: true,
          staleReason: err.message,
          cacheHit: true,
        };
      }
      throw err;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, pending);
  return pending;
}

function applyDirectoryFilters(records, { state, party, search }) {
  const normState = state ? (normalizeStateName(state) || String(state).trim()).toLowerCase() : "";
  const normParty = party ? String(party).trim().toLowerCase() : "";
  const normSearch = search ? String(search).trim().toLowerCase() : "";

  return records.filter((item) => {
    if (normState && (item.stateOrUt || "").toLowerCase() !== normState) return false;
    if (normParty && (item.party || "").toLowerCase() !== normParty) return false;
    if (normSearch) {
      const haystack = [
        item.name,
        item.constituency,
        item.party,
        item.stateOrUt,
        item.originalFields?.state,
        item.originalFields?.state_or_ut,
        item.education,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normSearch)) return false;
    }
    return true;
  });
}

function paginateItems(items, page = 1, limit = 25) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 25));
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / safeLimit);
  const start = (safePage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

function uniqueSorted(values) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

async function loadLokSabhaMpsDataset({ fetchImpl = null } = {}) {
  return getDatasetWithCache("myneta:mps:2024", async () => {
    const raw = await fetchLokSabhaMpsRaw({ fetchImpl });
    const retrievedAt = new Date().toISOString();
    const records = normalizeMyNetaCollection(raw.rawRecords, {
      personType: "MP",
      electionYear: 2024,
      sourceUrl: raw.sourceUrl,
      retrievedAt,
    });
    return {
      records,
      bySlug: new Map(records.map((r) => [r.slug, r])),
      sourceUrl: raw.sourceUrl,
      retrievedAt,
      upstreamDeclaredCount: raw.declaredCount,
      availableStates: uniqueSorted(records.map((r) => r.stateOrUt)),
      availableParties: uniqueSorted(records.map((r) => r.party)),
    };
  });
}

async function loadMlasDataset({ fetchImpl = null } = {}) {
  return getDatasetWithCache("myneta:mlas", async () => {
    const raw = await fetchMlasRaw({ fetchImpl });
    const retrievedAt = new Date().toISOString();
    const records = normalizeMyNetaCollection(raw.rawRecords, {
      personType: "MLA",
      electionYear: null,
      stateFallback: raw.state,
      sourceUrl: raw.sourceUrl,
      retrievedAt,
    });
    return {
      state: raw.state,
      records,
      bySlug: new Map(records.map((r) => [r.slug, r])),
      sourceUrl: raw.sourceUrl,
      retrievedAt,
      upstreamDeclaredCount: raw.declaredCount,
      availableStates: uniqueSorted(records.map((r) => r.stateOrUt)),
      availableParties: uniqueSorted(records.map((r) => r.party)),
    };
  });
}

export async function listLokSabhaMps(query = {}, options = {}) {
  const dataset = await loadLokSabhaMpsDataset(options);
  const filtered = applyDirectoryFilters(dataset.records, query);
  const paged = paginateItems(filtered, query.page, query.limit);

  return {
    items: paged.items,
    pagination: paged.pagination,
    filters: {
      states: dataset.availableStates,
      parties: dataset.availableParties,
    },
    attribution: {
      ...MYNETA_ATTRIBUTION,
      sourceUrl: dataset.sourceUrl,
    },
    meta: {
      electionYear: 2024,
      house: "Lok Sabha",
      totalSourceCount: dataset.records.length,
      retrievedAt: dataset.retrievedAt,
      isStale: dataset.isStale,
      staleReason: dataset.staleReason,
      cacheHit: dataset.cacheHit,
    },
  };
}

export async function getLokSabhaMpBySlug(slug, options = {}) {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  const dataset = await loadLokSabhaMpsDataset(options);
  const match = dataset.bySlug.get(cleanSlug);

  if (!match) {
    throw new ApiError(404, "Lok Sabha MP affidavit profile not found");
  }

  return {
    mp: match,
    attribution: {
      ...MYNETA_ATTRIBUTION,
      sourceUrl: dataset.sourceUrl,
    },
    meta: {
      retrievedAt: dataset.retrievedAt,
      isStale: dataset.isStale,
      staleReason: dataset.staleReason,
    },
  };
}

export async function listMlas(query = {}, options = {}) {
  const dataset = await loadMlasDataset(options);
  const filtered = applyDirectoryFilters(dataset.records, {
    state: query.state,
    party: query.party,
    search: query.search,
  });
  const paged = paginateItems(filtered, query.page, query.limit);

  return {
    ...(dataset.state ? { state: dataset.state } : {}),
    items: paged.items,
    pagination: paged.pagination,
    filters: {
      states: dataset.availableStates,
      parties: dataset.availableParties,
    },
    attribution: {
      ...MYNETA_ATTRIBUTION,
      sourceUrl: dataset.sourceUrl,
    },
    meta: {
      ...(dataset.state ? { state: dataset.state } : {}),
      house: "State Legislative Assembly",
      totalSourceCount: dataset.records.length,
      retrievedAt: dataset.retrievedAt,
      isStale: dataset.isStale,
      staleReason: dataset.staleReason,
      cacheHit: dataset.cacheHit,
    },
  };
}

export async function getMlaBySlug(slug, options = {}) {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  const dataset = await loadMlasDataset(options);
  const match = dataset.bySlug.get(cleanSlug);

  if (!match) {
    throw new ApiError(404, "MLA affidavit profile not found");
  }

  return {
    mla: match,
    attribution: {
      ...MYNETA_ATTRIBUTION,
      sourceUrl: dataset.sourceUrl,
    },
    meta: {
      state: match.stateOrUt || dataset.state || null,
      retrievedAt: dataset.retrievedAt,
      isStale: dataset.isStale,
      staleReason: dataset.staleReason,
    },
  };
}

export function listMaharashtraMlas(query = {}, options = {}) {
  return listMlas({ ...query, state: query.state || "Maharashtra" }, options);
}

export function getMaharashtraMlaBySlug(slug, options = {}) {
  return getMlaBySlug(slug, options);
}

import env from "../../config/env.js";
import logger from "../../utils/logger.js";
import {
  fetchMpladsMpsRaw,
  fetchMpladsWorksRaw,
  resetIndiaElectionsRateWindow,
} from "./indiaElections.client.js";
import {
  buildAttributionMeta,
  normalizeMpladsCollection,
  summarizeReturnedMpladsPage,
} from "./indiaElections.mapper.js";

const queryCache = new Map();
const inFlightQueries = new Map();

export function resetIndiaElectionsCache() {
  queryCache.clear();
  inFlightQueries.clear();
  resetIndiaElectionsRateWindow();
}

function stableCacheKey(prefix, params = {}) {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
    .sort(([a], [b]) => a.localeCompare(b));
  return `${prefix}:${JSON.stringify(entries)}`;
}

async function getWithQueryCache(cacheKey, loader) {
  const now = Date.now();
  const ttlMs = env.externalCacheTtlSeconds * 1000;
  const staleTtlMs = env.externalStaleTtlSeconds * 1000;

  const cached = queryCache.get(cacheKey);
  if (cached && now < cached.freshUntil) {
    return {
      ...cached.payload,
      meta: {
        ...cached.payload.meta,
        isStale: false,
        staleReason: null,
        cacheHit: true,
      },
    };
  }

  if (inFlightQueries.has(cacheKey)) {
    return inFlightQueries.get(cacheKey);
  }

  const pending = (async () => {
    try {
      const fresh = await loader();
      queryCache.set(cacheKey, {
        payload: fresh,
        freshUntil: Date.now() + ttlMs,
        staleUntil: Date.now() + staleTtlMs,
      });
      return fresh;
    } catch (err) {
      if (cached && Date.now() < cached.staleUntil) {
        logger.warn("Serving stale India Elections cache after upstream failure", {
          cacheKey,
          reason: err.message,
        });
        return {
          ...cached.payload,
          meta: {
            ...cached.payload.meta,
            isStale: true,
            staleReason: err.message,
            cacheHit: true,
          },
        };
      }
      throw err;
    } finally {
      inFlightQueries.delete(cacheKey);
    }
  })();

  inFlightQueries.set(cacheKey, pending);
  return pending;
}

export async function listMpladsMps(query = {}, options = {}) {
  const cleanParams = {
    house: query.house,
    session: query.session !== undefined ? Number.parseInt(query.session, 10) : undefined,
    state: query.state,
    search: query.search,
    sort: query.sort || "utilization_desc",
    limit: Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25)),
    offset: Math.max(0, Number.parseInt(query.offset, 10) || 0),
  };

  const cacheKey = stableCacheKey("ie:mplads:mps", cleanParams);
  return getWithQueryCache(cacheKey, async () => {
    const { payload } = await fetchMpladsMpsRaw(cleanParams, options);
    const items = normalizeMpladsCollection(payload.data, "mp");
    const pag = payload.pagination || {};
    const total = Number.isFinite(Number(pag.total)) ? Number(pag.total) : items.length;
    const limit = Number.isFinite(Number(pag.limit)) ? Number(pag.limit) : cleanParams.limit;
    const offset = Number.isFinite(Number(pag.offset)) ? Number(pag.offset) : cleanParams.offset;

    return {
      items,
      pagination: {
        total,
        limit,
        offset,
        count: items.length,
        hasMore: offset + items.length < total,
      },
      pageSummary: summarizeReturnedMpladsPage(items, "mp"),
      attribution: buildAttributionMeta(payload.attribution),
      meta: {
        retrievedAt: new Date().toISOString(),
        upstreamTimestamp: payload.timestamp || null,
        isStale: false,
        staleReason: null,
        cacheHit: false,
      },
    };
  });
}

export async function listMpladsWorks(query = {}, options = {}) {
  const cleanParams = {
    status: query.status || "completed",
    mp_name: query.mp_name,
    state: query.state,
    category: query.category,
    search: query.search,
    limit: Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25)),
    offset: Math.max(0, Number.parseInt(query.offset, 10) || 0),
  };

  const cacheKey = stableCacheKey("ie:mplads:works", cleanParams);
  return getWithQueryCache(cacheKey, async () => {
    const { payload } = await fetchMpladsWorksRaw(cleanParams, options);
    const items = normalizeMpladsCollection(payload.data, "work");
    const pag = payload.pagination || {};
    const total = Number.isFinite(Number(pag.total)) ? Number(pag.total) : items.length;
    const limit = Number.isFinite(Number(pag.limit)) ? Number(pag.limit) : cleanParams.limit;
    const offset = Number.isFinite(Number(pag.offset)) ? Number(pag.offset) : cleanParams.offset;

    return {
      items,
      pagination: {
        total,
        limit,
        offset,
        count: items.length,
        status: pag.status || cleanParams.status,
        hasMore: offset + items.length < total,
      },
      pageSummary: summarizeReturnedMpladsPage(items, "work"),
      attribution: buildAttributionMeta(payload.attribution),
      meta: {
        retrievedAt: new Date().toISOString(),
        upstreamTimestamp: payload.timestamp || null,
        isStale: false,
        staleReason: null,
        cacheHit: false,
      },
    };
  });
}

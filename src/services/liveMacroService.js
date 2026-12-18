import LiveMacroSnapshot from "../models/LiveMacroSnapshot.js";

const SNAPSHOT_KEY = "india_worldbank_macro_v1";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const INDICATORS = {
  nominalGdpUsd: "NY.GDP.MKTP.CD",
  realGdpGrowthPct: "NY.GDP.MKTP.KD.ZG",
  populationTotal: "SP.POP.TOTL",
  inflationCpiPct: "FP.CPI.TOTL.ZG",
  literacyPct: "SE.ADT.LITR.ZS",
  servicesSharePct: "NV.SRV.TOTL.ZS",
  industrySharePct: "NV.IND.TOTL.ZS",
  agricultureSharePct: "NV.AGR.TOTL.ZS",
};

let memoryCache = null;

async function fetchWorldBankSeries(code, perPage = 16) {
  const url = `https://api.worldbank.org/v2/country/IND/indicator/${encodeURIComponent(code)}?format=json&per_page=${perPage}`;
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await globalThis.fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "CIVIQ-Platform/1.0" },
    });
    if (!res.ok) throw new Error(`World Bank HTTP ${res.status} for ${code}`);
    const json = await res.json();
    const rows = Array.isArray(json?.[1]) ? json[1] : [];
    return rows
      .filter((r) => r && r.value !== null && r.value !== undefined)
      .map((r) => ({
        year: Number.parseInt(r.date, 10),
        value: Number(r.value),
      }))
      .sort((a, b) => a.year - b.year);
  } finally {
    clearTimeout(timer);
  }
}

function buildSnapshotPayload(seriesMap) {
  const gdpSeries = seriesMap.nominalGdpUsd || [];
  const growthSeries = seriesMap.realGdpGrowthPct || [];
  const popSeries = seriesMap.populationTotal || [];
  const cpiSeries = seriesMap.inflationCpiPct || [];
  const litSeries = seriesMap.literacyPct || [];
  const srvSeries = seriesMap.servicesSharePct || [];
  const indSeries = seriesMap.industrySharePct || [];
  const agrSeries = seriesMap.agricultureSharePct || [];

  const latestGdp = gdpSeries[gdpSeries.length - 1] || null;
  const prevGdp = gdpSeries[gdpSeries.length - 2] || null;
  const latestGrowth = growthSeries[growthSeries.length - 1] || null;
  const latestPop = popSeries[popSeries.length - 1] || null;
  const prevPop = popSeries[popSeries.length - 2] || null;
  const latestCpi = cpiSeries[cpiSeries.length - 1] || null;
  const prevCpi = cpiSeries[cpiSeries.length - 2] || null;
  const latestLit = litSeries[litSeries.length - 1] || null;
  const prevLit = litSeries[litSeries.length - 2] || null;

  const latestSrv = srvSeries[srvSeries.length - 1] || null;
  const latestInd = indSeries[indSeries.length - 1] || null;
  const latestAgr = agrSeries[agrSeries.length - 1] || null;

  const sectorYear = latestSrv?.year || latestInd?.year || latestAgr?.year || null;
  const rawSrv = latestSrv?.value || 0;
  const rawInd = latestInd?.value || 0;
  const rawAgr = latestAgr?.value || 0;
  const taxShare = Math.max(0, Number((100 - (rawSrv + rawInd + rawAgr)).toFixed(1)));

  return {
    sourceName: "World Bank Open Data API v2",
    sourceUrl: "https://data.worldbank.org/country/india",
    kpis: {
      gdp: latestGdp
        ? {
            valueUsdBn: Number((latestGdp.value / 1e9).toFixed(1)),
            year: latestGdp.year,
            yoyPct:
              prevGdp && prevGdp.value
                ? Number((((latestGdp.value - prevGdp.value) / prevGdp.value) * 100).toFixed(1))
                : null,
            realGrowthPct: latestGrowth ? Number(latestGrowth.value.toFixed(1)) : null,
            realGrowthYear: latestGrowth?.year || null,
          }
        : null,
      population: latestPop
        ? {
            valueCrore: Number((latestPop.value / 1e7).toFixed(2)),
            rawCount: Math.round(latestPop.value),
            year: latestPop.year,
            yoyPct:
              prevPop && prevPop.value
                ? Number((((latestPop.value - prevPop.value) / prevPop.value) * 100).toFixed(2))
                : null,
          }
        : null,
      literacy: latestLit
        ? {
            valuePct: Number(latestLit.value.toFixed(2)),
            year: latestLit.year,
            diffPp:
              prevLit && prevLit.value !== undefined
                ? Number((latestLit.value - prevLit.value).toFixed(2))
                : null,
            prevYear: prevLit?.year || null,
          }
        : null,
      inflation: latestCpi
        ? {
            valuePct: Number(latestCpi.value.toFixed(2)),
            year: latestCpi.year,
            diffPp:
              prevCpi && prevCpi.value !== undefined
                ? Number((latestCpi.value - prevCpi.value).toFixed(2))
                : null,
            prevYear: prevCpi?.year || null,
          }
        : null,
    },
    gdpTrendUsdBn: gdpSeries.map((pt) => ({
      label: String(pt.year),
      year: pt.year,
      value: Number((pt.value / 1e9).toFixed(1)),
    })),
    sectors: {
      year: sectorYear,
      servicesPct: Number(rawSrv.toFixed(1)),
      industryPct: Number(rawInd.toFixed(1)),
      agriculturePct: Number(rawAgr.toFixed(1)),
      netTaxesPct: taxShare,
    },
  };
}

export async function getLiveMacroIndicators() {
  const now = Date.now();
  if (memoryCache && now - memoryCache.timestamp < CACHE_TTL_MS) {
    return {
      ...memoryCache.data,
      cacheStatus: "MEMORY_CACHE",
      fetchedAt: memoryCache.fetchedAt,
    };
  }

  try {
    const entries = await Promise.all(
      Object.entries(INDICATORS).map(async ([k, code]) => [k, await fetchWorldBankSeries(code, 16)])
    );
    const seriesMap = Object.fromEntries(entries);
    const built = buildSnapshotPayload(seriesMap);
    const fetchedAt = new Date().toISOString();

    memoryCache = { data: built, timestamp: now, fetchedAt };

    await LiveMacroSnapshot.updateOne(
      { key: SNAPSHOT_KEY },
      {
        $set: {
          key: SNAPSHOT_KEY,
          sourceName: built.sourceName,
          sourceUrl: built.sourceUrl,
          payload: built,
          fetchedAt: new Date(fetchedAt),
        },
      },
      { upsert: true }
    ).catch(() => {});

    return {
      ...built,
      cacheStatus: "LIVE",
      fetchedAt,
    };
  } catch {
    const dbSnap = await LiveMacroSnapshot.findOne({ key: SNAPSHOT_KEY }).lean().catch(() => null);
    if (dbSnap?.payload) {
      const fetchedAt = dbSnap.fetchedAt ? new Date(dbSnap.fetchedAt).toISOString() : null;
      memoryCache = { data: dbSnap.payload, timestamp: now - CACHE_TTL_MS + 60_000, fetchedAt };
      return {
        ...dbSnap.payload,
        cacheStatus: "MONGODB_STALE_CACHE",
        fetchedAt,
      };
    }
    if (memoryCache?.data) {
      return {
        ...memoryCache.data,
        cacheStatus: "MEMORY_STALE_CACHE",
        fetchedAt: memoryCache.fetchedAt,
      };
    }
    return {
      dataAvailable: false,
      cacheStatus: "UNAVAILABLE",
      sourceName: "World Bank Open Data API v2",
      kpis: null,
      gdpTrendUsdBn: [],
      sectors: null,
    };
  }
}

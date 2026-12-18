import env from "../../config/env.js";
import { fetchExternalJson } from "../httpClient.js";

// IMF World Economic Outlook via DataMapper: free, no key, carries current-year estimates.
const IMF_BASE = "https://www.imf.org/external/datamapper/api/v1";
const INDICATORS = {
  gdp: "NGDPD", // USD billion, current prices
  realGrowth: "NGDP_RPCH", // %
  inflation: "PCPIPCH", // CPI annual %
  population: "LP", // million
  gdpPerCapita: "NGDPDPC", // USD
};

export const IMF_ATTRIBUTION = {
  sourceName: "IMF World Economic Outlook",
  sourceUrl: "https://www.imf.org/external/datamapper/profile/IND",
};

let cache = null;

export function resetImfCache() {
  cache = null;
}

// Keeps 1980..current year; later years are projections, not shown.
export function pickIndiaSeries(raw, code, currentYear = new Date().getFullYear()) {
  const byYear = raw?.values?.[code]?.IND || {};
  return Object.entries(byYear)
    .map(([year, value]) => ({ year: Number(year), value: Number(value) }))
    .filter((p) => p.year >= 1980 && p.year <= currentYear && Number.isFinite(p.value))
    .sort((a, b) => a.year - b.year);
}

// Ranks India among real economies (3-letter ISO codes; drops aggregates like WEOWORLD, EURO).
export function rankCountries(raw, code, year, labels = {}) {
  const rows = Object.entries(raw?.values?.[code] || {})
    .filter(([iso]) => iso.length === 3 && iso in labels)
    .map(([iso, byYear]) => ({ iso, country: labels[iso]?.label || iso, value: Number(byYear?.[year]) }))
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => b.value - a.value)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const india = rows.find((r) => r.iso === "IND");
  if (!india) return null;
  return { year, rank: india.rank, value: india.value, total: rows.length, top: rows.slice(0, Math.max(6, india.rank)) };
}

export async function getIndiaMacro({ fetchImpl = null } = {}) {
  if (cache && Date.now() < cache.freshUntil) return cache.payload;
  try {
    const get = (path) => fetchExternalJson(`${IMF_BASE}/${path}`, { providerName: "IMF DataMapper", fetchImpl });
    const [{ data: countries }, ...raws] = await Promise.all([
      get("countries"),
      ...Object.values(INDICATORS).map((code) => get(`${code}/IND`)), // IMF returns every country here anyway
    ]);
    const rawByKey = Object.fromEntries(Object.keys(INDICATORS).map((key, i) => [key, raws[i].data]));
    const series = Object.fromEntries(
      Object.entries(INDICATORS).map(([key, code]) => [key, pickIndiaSeries(rawByKey[key], code)])
    );
    const year = series.gdp.at(-1)?.year || new Date().getFullYear();
    const rankWithTrend = (key) => {
      const now = rankCountries(rawByKey[key], INDICATORS[key], year, countries?.countries);
      if (!now) return null;
      const trend = [5, 4, 3, 2, 1, 0].map((back) => ({
        label: String(year - back),
        value: rankCountries(rawByKey[key], INDICATORS[key], year - back, countries?.countries)?.rank ?? null,
      }));
      return { ...now, trend };
    };
    const ranks = { gdp: rankWithTrend("gdp"), population: rankWithTrend("population") };
    const payload = { ...IMF_ATTRIBUTION, series, ranks, fetchedAt: new Date().toISOString() };
    cache = { payload, freshUntil: Date.now() + env.externalCacheTtlSeconds * 1000 };
    return payload;
  } catch (err) {
    if (cache) return { ...cache.payload, isStale: true }; // serve last good copy rather than fail
    throw err;
  }
}

import env from "../../config/env.js";
import logger from "../../utils/logger.js";
import { ApiError } from "../../utils/apiResponse.js";
import {
  AQI_CITY_CATALOGUE,
  CITY_ALIASES,
  findSameStateSupportedCities,
  resolveCityLocation,
  resolveStateMeta,
} from "./aqi.locations.js";
import {
  DEFAULT_AQI_PROVIDER_URL,
  DEFAULT_OPEN_METEO_AQI_URL,
  fetchOpenMeteoAirQuality,
  fetchProviderAirQuality,
} from "./aqi.provider.js";

const DEFAULT_FRESH_TTL_MS = 10 * 60 * 1000;
const DEFAULT_STALE_TTL_MS = 60 * 60 * 1000;

const cityCache = new Map();
const inFlightCity = new Map();
let overviewCache = null;
let inFlightOverview = null;
let auditCache = null;
let inFlightAudit = null;

export function resetAqiCache() {
  cityCache.clear();
  inFlightCity.clear();
  overviewCache = null;
  inFlightOverview = null;
  auditCache = null;
  inFlightAudit = null;
}

export const CPCB_BANDS = Object.freeze([
  {
    category: "Good",
    min: 0,
    max: 50,
    guidance: "Minimal respiratory impact; outdoor activities are generally safe for all groups.",
    tone: "good",
  },
  {
    category: "Satisfactory",
    min: 51,
    max: 100,
    guidance: "Minor breathing discomfort may occur for unusually sensitive individuals.",
    tone: "satisfactory",
  },
  {
    category: "Moderate",
    min: 101,
    max: 200,
    guidance: "People with asthma, lung disease, or heart conditions may experience breathing discomfort.",
    tone: "moderate",
  },
  {
    category: "Poor",
    min: 201,
    max: 300,
    guidance: "Prolonged exposure can cause breathing discomfort to most people; sensitive groups should reduce exertion.",
    tone: "poor",
  },
  {
    category: "Very Poor",
    min: 301,
    max: 400,
    guidance: "Risk of respiratory illness on prolonged exposure; limit prolonged outdoor exertion.",
    tone: "very-poor",
  },
  {
    category: "Severe",
    min: 401,
    max: 999,
    guidance: "Affects healthy people and seriously impacts individuals with respiratory or cardiac conditions.",
    tone: "severe",
  },
]);

export const US_EPA_BANDS = Object.freeze([
  {
    category: "Good",
    min: 0,
    max: 50,
    guidance: "Air quality is satisfactory with little or no risk (US EPA AQI scale).",
    tone: "good",
  },
  {
    category: "Moderate",
    min: 51,
    max: 100,
    guidance: "Acceptable air quality; unusually sensitive individuals should consider limiting prolonged exertion.",
    tone: "satisfactory",
  },
  {
    category: "Unhealthy for Sensitive Groups",
    min: 101,
    max: 150,
    guidance: "Members of sensitive groups may experience health effects (US EPA AQI scale).",
    tone: "moderate",
  },
  {
    category: "Unhealthy",
    min: 151,
    max: 200,
    guidance: "Some members of the general public may experience health effects; sensitive groups more seriously.",
    tone: "poor",
  },
  {
    category: "Very Unhealthy",
    min: 201,
    max: 300,
    guidance: "Health alert: risk of health effects is increased for everyone (US EPA AQI scale).",
    tone: "very-poor",
  },
  {
    category: "Hazardous",
    min: 301,
    max: 999,
    guidance: "Health warning of emergency conditions: everyone is more likely to be affected.",
    tone: "severe",
  },
]);

function classifyByBands(aqi, bands, unavailableGuidance) {
  if (typeof aqi !== "number" || !Number.isFinite(aqi)) {
    return {
      category: "Unavailable",
      guidance: unavailableGuidance,
      tone: "unavailable",
    };
  }
  const match = bands.find((b) => aqi >= b.min && aqi <= b.max) || bands[bands.length - 1];
  return {
    category: match.category,
    guidance: match.guidance,
    tone: match.tone,
  };
}

export function classifyCpcbAqi(aqi) {
  return classifyByBands(
    aqi,
    CPCB_BANDS,
    "Composite AQI could not be computed by CPCB (requires at least 3 pollutants with PM2.5 or PM10)."
  );
}

export function classifyUsEpaAqi(aqi) {
  return classifyByBands(
    aqi,
    US_EPA_BANDS,
    "Modeled US EPA AQI is temporarily unavailable from Copernicus CAMS / Open-Meteo."
  );
}

function parseIndianTimestampMs(ts) {
  if (!ts || typeof ts !== "string") return NaN;
  const trimmed = ts.trim();
  const ddmmyyyy = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy, hh = "00", min = "00", ss = "00"] = ddmmyyyy;
    return Date.parse(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`);
  }
  const isoNoTz = trimmed.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/);
  if (isoNoTz) {
    return Date.parse(`${trimmed}+05:30`);
  }
  const isoCandidate = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T") + "+05:30";
  return Date.parse(isoCandidate);
}

function normalizeStationPollutants(raw = {}) {
  const mapping = [
    ["PM2.5", "PM2.5"],
    ["PM10", "PM10"],
    ["NO2", "NO2"],
    ["SO2", "SO2"],
    ["CO", "CO"],
    ["O3", "OZONE"],
    ["NH3", "NH3"],
  ];

  const out = {};
  for (const [targetKey, sourceKey] of mapping) {
    const entry = raw[sourceKey] ?? raw[targetKey];
    if (
      entry &&
      (typeof entry.avg === "number" || typeof entry.min === "number" || typeof entry.max === "number")
    ) {
      out[targetKey] = {
        min: typeof entry.min === "number" ? entry.min : null,
        max: typeof entry.max === "number" ? entry.max : null,
        avg: typeof entry.avg === "number" ? entry.avg : null,
        unit: "CPCB sub-index",
        scale: "CPCB_SUB_INDEX",
      };
    } else {
      out[targetKey] = null;
    }
  }
  return out;
}

function aggregateCityPollutants(stations) {
  const keys = ["PM2.5", "PM10", "NO2", "SO2", "CO", "O3", "NH3"];
  const aggregated = {};

  for (const key of keys) {
    const avgs = [];
    const mins = [];
    const maxs = [];
    for (const st of stations) {
      const p = st.pollutants?.[key];
      if (!p) continue;
      if (typeof p.avg === "number") avgs.push(p.avg);
      if (typeof p.min === "number") mins.push(p.min);
      if (typeof p.max === "number") maxs.push(p.max);
    }
    if (avgs.length === 0 && mins.length === 0 && maxs.length === 0) {
      aggregated[key] = null;
    } else {
      aggregated[key] = {
        avg: avgs.length > 0 ? Math.round(avgs.reduce((s, v) => s + v, 0) / avgs.length) : null,
        min: mins.length > 0 ? Math.min(...mins) : null,
        max: maxs.length > 0 ? Math.max(...maxs) : null,
        reportingStations: avgs.length,
        unit: "CPCB sub-index",
        scale: "CPCB_SUB_INDEX",
      };
    }
  }

  return aggregated;
}

function normalizeStations(rawStations) {
  return rawStations.map((st) => {
    const numericAqi = typeof st.aqi === "number" && Number.isFinite(st.aqi) ? st.aqi : null;
    const band = classifyCpcbAqi(numericAqi);
    return {
      station: st.station || "Unnamed Monitoring Station",
      city: st.city || "",
      state: st.state || "",
      latitude: typeof st.latitude === "number" ? st.latitude : null,
      longitude: typeof st.longitude === "number" ? st.longitude : null,
      updatedAt: st.updated || null,
      aqi: numericAqi,
      category: band.category,
      mainPollutant: st.main_pollutant === "OZONE" ? "O3" : st.main_pollutant || null,
      pollutants: normalizeStationPollutants(st.pollutants),
    };
  });
}

function formatLocationBlock(location, representative, stateName, stateCode, cityName) {
  return {
    id: location?.id || null,
    city: cityName,
    requestedCity: location?.requestedCity || null,
    providerCity: location?.providerCity || representative?.city || cityName,
    state: stateName,
    stateCode,
    stateType: location?.stateType || resolveStateMeta(stateName)?.type || null,
    aliasNote: location?.aliasNote || null,
    coordinates:
      location?.coordinates ||
      (representative?.latitude !== null && representative?.latitude !== undefined
        ? { latitude: representative.latitude, longitude: representative.longitude }
        : null),
  };
}

function buildSupportedCityPayload({ location, rawStations, meta, rateLimit, cachedAtIso }) {
  const stations = normalizeStations(rawStations);
  const validStations = stations.filter((s) => typeof s.aqi === "number");
  const avgAqi =
    validStations.length > 0
      ? Math.round(validStations.reduce((sum, s) => sum + s.aqi, 0) / validStations.length)
      : null;

  const band = classifyCpcbAqi(avgAqi);
  const representative = validStations[0] || stations[0] || null;
  const timestamps = stations
    .map((s) => s.updatedAt)
    .filter(Boolean)
    .sort((a, b) => (parseIndianTimestampMs(a) || 0) - (parseIndianTimestampMs(b) || 0));
  const latestTimestamp = timestamps[timestamps.length - 1] || meta?.retrieved || null;

  const pollutantFreq = new Map();
  for (const st of validStations) {
    if (st.mainPollutant) {
      pollutantFreq.set(st.mainPollutant, (pollutantFreq.get(st.mainPollutant) || 0) + 1);
    }
  }
  const topPollutant =
    [...pollutantFreq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ||
    representative?.mainPollutant ||
    null;

  const stateCode = location?.stateCode || resolveStateMeta(representative?.state)?.code || null;
  const stateName = location?.state || representative?.state || "India";
  const cityName = location?.city || representative?.city || "";

  return {
    locationStatus: "SUPPORTED",
    providerId: "CPCB_DATAGOV_IN",
    providerType: "GROUND_STATION",
    freshness: "LIVE",
    isStale: false,
    staleReason: null,
    cachedAt: cachedAtIso,
    observationTimestamp: latestTimestamp,
    location: formatLocationBlock(location, representative, stateName, stateCode, cityName),
    summary: {
      aqi: avgAqi,
      europeanAqi: null,
      scale: "CPCB_NAQI_0_500",
      scaleLabel: "CPCB NAQI (0–500)",
      category: band.category,
      guidance: band.guidance,
      tone: band.tone,
      mainPollutant: topPollutant,
      updatedAt: latestTimestamp,
      stationCount: stations.length,
      reportingStationCount: validStations.length,
      representativeStation: representative?.station || null,
      aggregationNote:
        validStations.length > 1
          ? `City AQI reflects the mean across ${validStations.length} active CPCB stations (${stations.length} total). Inspect individual stations below.`
          : validStations.length === 1
            ? `Reported directly from monitoring station: ${representative.station}.`
            : "CPCB stations are online with partial pollutant readings; insufficient metrics for a CPCB composite AQI.",
    },
    pollutants: aggregateCityPollutants(stations),
    stations,
    historicalAvailable: false,
    historicalNote:
      "The connected CPCB feed supplies real-time station snapshots (and recent min/max/avg sub-index range); multi-day history is omitted rather than fabricated.",
    source: {
      name: meta?.source?.name || "Real time Air Quality Index from various locations (CPCB / data.gov.in)",
      url: meta?.source?.url || "https://www.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69",
      licence: meta?.source?.licence || "Government Open Data License - India",
      attribution:
        meta?.source?.attribution ||
        "Air quality from CPCB's monitoring stations, published on data.gov.in under the Government Open Data License - India.",
      retrievedAt: meta?.retrieved || cachedAtIso,
      providerEndpoint: DEFAULT_AQI_PROVIDER_URL,
      scale: "CPCB_NAQI_0_500",
      pollutantUnitNote:
        "Pollutant figures are CPCB sub-index points over recent hours (min, max, avg).",
    },
    sameStateCities: stateCode ? findSameStateSupportedCities(stateCode, cityName, 5) : [],
    rateLimit,
  };
}

function buildOpenMeteoCityPayload({ location, openMeteoResult, cachedAtIso }) {
  const cur = openMeteoResult.current || {};
  const usAqi = typeof cur.us_aqi === "number" && Number.isFinite(cur.us_aqi) ? Math.round(cur.us_aqi) : null;
  const eaqi =
    typeof cur.european_aqi === "number" && Number.isFinite(cur.european_aqi)
      ? Math.round(cur.european_aqi)
      : null;

  const band = classifyUsEpaAqi(usAqi);
  const formattedTime = cur.time ? String(cur.time).replace("T", " ") : null;

  const mapConc = (val) =>
    typeof val === "number" && Number.isFinite(val)
      ? {
          avg: Math.round(val * 10) / 10,
          min: null,
          max: null,
          reportingStations: 0,
          unit: "µg/m³",
          scale: "CONCENTRATION_UG_M3",
        }
      : null;

  const pollutants = {
    "PM2.5": mapConc(cur.pm2_5),
    PM10: mapConc(cur.pm10),
    NO2: mapConc(cur.nitrogen_dioxide),
    SO2: mapConc(cur.sulphur_dioxide),
    CO: mapConc(cur.carbon_monoxide),
    O3: mapConc(cur.ozone),
    NH3: null,
  };

  // Determine highest concentration ratio relative to rough urban thresholds strictly for main pollutant hint
  const candidates = [
    ["PM2.5", cur.pm2_5 ? cur.pm2_5 / 25 : 0],
    ["PM10", cur.pm10 ? cur.pm10 / 50 : 0],
    ["O3", cur.ozone ? cur.ozone / 100 : 0],
    ["NO2", cur.nitrogen_dioxide ? cur.nitrogen_dioxide / 40 : 0],
  ].filter(([, score]) => Number.isFinite(score) && score > 0);
  candidates.sort((a, b) => b[1] - a[1]);
  const mainPollutant = candidates[0]?.[0] || null;

  return {
    locationStatus: "SUPPORTED",
    providerId: "OPEN_METEO_CAMS",
    providerType: "ATMOSPHERIC_MODEL",
    freshness: "LIVE",
    isStale: false,
    staleReason: null,
    cachedAt: cachedAtIso,
    observationTimestamp: formattedTime,
    location: {
      ...formatLocationBlock(location, null, location.state, location.stateCode, location.city),
      modelGridCoordinates: openMeteoResult.gridCoordinates || location.coordinates,
    },
    summary: {
      aqi: usAqi,
      europeanAqi: eaqi,
      scale: "US_EPA_AQI_0_500",
      scaleLabel: "US EPA AQI (0–500) • CAMS Atmospheric Model",
      category: band.category,
      guidance: band.guidance,
      tone: band.tone,
      mainPollutant,
      updatedAt: formattedTime,
      stationCount: 0,
      reportingStationCount: 0,
      representativeStation:
        "Copernicus CAMS Global Atmospheric Model (~40 km grid; no active CPCB station in feed)",
      aggregationNote:
        "This city has no live CPCB CAAQMS ground station in the primary feed. Figures come from Open-Meteo Copernicus CAMS atmospheric composition modeling on the US EPA AQI (0–500) scale and µg/m³ surface concentrations—not CPCB NAQI sub-indices.",
    },
    pollutants,
    stations: [],
    historicalAvailable: false,
    historicalNote:
      "Showing latest hourly Copernicus CAMS atmospheric composition model output; local CPCB CAAQMS ground telemetry is absent for this city.",
    source: {
      name: "Open-Meteo Air Quality API (Copernicus CAMS Atmospheric Model)",
      url: "https://open-meteo.com/en/docs/air-quality-api",
      licence: "CC BY 4.0",
      attribution:
        "Atmospheric composition data by Copernicus Atmosphere Monitoring Service (CAMS) via Open-Meteo (CC BY 4.0).",
      retrievedAt: cachedAtIso,
      providerEndpoint: DEFAULT_OPEN_METEO_AQI_URL,
      scale: "US_EPA_AQI_0_500",
      pollutantUnitNote:
        "Pollutant values are modeled surface mass concentrations in µg/m³ (distinct from CPCB sub-index points).",
    },
    sameStateCities: findSameStateSupportedCities(location.stateCode, location.city, 5),
    rateLimit: null,
  };
}

function buildUnsupportedCityPayload(location, customReason = null) {
  return {
    locationStatus: "NOT_SUPPORTED",
    providerId: null,
    providerType: null,
    freshness: "NONE",
    isStale: false,
    staleReason: null,
    cachedAt: null,
    observationTimestamp: null,
    message:
      customReason ||
      "Live AQI data is currently unavailable for this city from the connected provider.",
    location: {
      id: location.id,
      city: location.city,
      providerCity: null,
      state: location.state,
      stateCode: location.stateCode,
      stateType: location.stateType,
      coordinates: location.coordinates,
    },
    summary: {
      aqi: null,
      europeanAqi: null,
      scale: "NONE",
      scaleLabel: "Unavailable",
      category: "Not Supported",
      guidance:
        "This city currently has no live CPCB station published in the connected provider feed. No Mumbai or other-city reading is substituted.",
      tone: "unavailable",
      mainPollutant: null,
      updatedAt: null,
      stationCount: 0,
      reportingStationCount: 0,
    },
    pollutants: null,
    stations: [],
    sameStateCities: findSameStateSupportedCities(location.stateCode, location.city, 5),
    source: {
      name: "Real time Air Quality Index from various locations (CPCB / data.gov.in)",
      url: "https://www.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69",
      scale: "CPCB_NAQI_0_500",
    },
  };
}

function stampFreshness(payload, freshness, { isStale = false, cacheHit = false, staleReason = null, cacheExpiresAt = null } = {}) {
  return {
    ...payload,
    freshness,
    isStale,
    cacheHit,
    staleReason: isStale ? staleReason : null,
    cacheExpiresAt: cacheExpiresAt || payload.cacheExpiresAt || null,
  };
}

async function runCachedCityFetch({
  cacheKey,
  freshTtlMs,
  staleTtlMs,
  fetcher,
  fallbackCity,
  fallbackState,
}) {
  const now = Date.now();
  const cached = cityCache.get(cacheKey);
  if (cached && now < cached.freshUntil) {
    return stampFreshness(cached.payload, "CACHED_FRESH", {
      isStale: false,
      cacheHit: true,
      cacheExpiresAt: new Date(cached.freshUntil).toISOString(),
    });
  }

  if (inFlightCity.has(cacheKey)) {
    return inFlightCity.get(cacheKey);
  }

  const work = (async () => {
    try {
      const payload = await fetcher();
      const finishedAt = Date.now();
      const freshUntil = finishedAt + freshTtlMs;
      const staleUntil = finishedAt + staleTtlMs;
      const enriched = stampFreshness(payload, "LIVE", {
        isStale: false,
        cacheHit: false,
        cacheExpiresAt: new Date(freshUntil).toISOString(),
      });
      cityCache.set(cacheKey, { payload: enriched, freshUntil, staleUntil });
      return enriched;
    } catch (err) {
      if (cached && Date.now() < cached.staleUntil && !(err instanceof ApiError && err.statusCode === 404)) {
        logger.warn("Serving stale AQI cache after upstream failure", {
          cacheKey,
          reason: err.message,
        });
        return stampFreshness(cached.payload, "STALE_CACHE", {
          isStale: true,
          cacheHit: true,
          staleReason: err.message,
          cacheExpiresAt: new Date(cached.freshUntil).toISOString(),
        });
      }

      if (err instanceof ApiError && err.statusCode === 404) {
        throw err;
      }

      throw new ApiError(
        err?.statusCode === 429 ? 429 : 503,
        err?.message || "Live AQI service is temporarily unavailable.",
        {
          details: {
            locationStatus: "TEMPORARILY_UNAVAILABLE",
            city: fallbackCity,
            state: fallbackState || null,
          },
        }
      );
    } finally {
      inFlightCity.delete(cacheKey);
    }
  })();

  inFlightCity.set(cacheKey, work);
  return work;
}

export async function getCityAirQuality(
  { city, state = "", cpcbOnly = false },
  {
    fetchImpl = globalThis.fetch,
    freshTtlMs = (env.aqiCacheTtlSeconds || 600) * 1000 || DEFAULT_FRESH_TTL_MS,
    staleTtlMs = (env.aqiStaleTtlSeconds || 3600) * 1000 || DEFAULT_STALE_TTL_MS,
  } = {}
) {
  const resolved = resolveCityLocation(city, state);
  const stateMeta = resolveStateMeta(state);

  if (resolved && resolved.providerSupported === false) {
    if (cpcbOnly || resolved.secondaryProviderId !== "OPEN_METEO_CAMS" || !resolved.coordinates) {
      return buildUnsupportedCityPayload(resolved);
    }

    const cacheKey = `CAMS:${resolved.stateCode}:${resolved.city.toLowerCase()}`;
    return runCachedCityFetch({
      cacheKey,
      freshTtlMs,
      staleTtlMs,
      fallbackCity: resolved.city,
      fallbackState: resolved.state,
      fetcher: async () => {
        const cachedAtIso = new Date().toISOString();
        const omResult = await fetchOpenMeteoAirQuality({
          latitude: resolved.coordinates.latitude,
          longitude: resolved.coordinates.longitude,
          fetchImpl,
        });
        return buildOpenMeteoCityPayload({
          location: resolved,
          openMeteoResult: omResult,
          cachedAtIso,
        });
      },
    });
  }

  const queryCity = resolved?.providerCity || String(city).trim();
  const targetStateName = resolved?.state || stateMeta?.name || "";
  const cacheKey = `CPCB:${resolved?.stateCode || stateMeta?.code || "ANY"}:${queryCity.toLowerCase()}`;

  return runCachedCityFetch({
    cacheKey,
    freshTtlMs,
    staleTtlMs,
    fallbackCity: resolved?.city || city,
    fallbackState: targetStateName,
    fetcher: async () => {
      const cachedAtIso = new Date().toISOString();
      const { stations: rawStations, meta, rateLimit } = await fetchProviderAirQuality({
        city: queryCity,
        fetchImpl,
      });

      const scopedStations = targetStateName
        ? rawStations.filter(
            (s) => String(s.state || "").trim().toLowerCase() === targetStateName.toLowerCase()
          )
        : rawStations;

      if (scopedStations.length === 0) {
        if (resolved) {
          return buildUnsupportedCityPayload(resolved);
        }
        throw new ApiError(
          404,
          `City '${city}' was not found in the Perspective Prism India location catalogue or connected AQI provider.`,
          { details: { locationStatus: "NOT_SUPPORTED" } }
        );
      }

      return buildSupportedCityPayload({
        location: resolved,
        rawStations: scopedStations,
        meta,
        rateLimit,
        cachedAtIso,
      });
    },
  });
}

export async function compareCitiesAirQuality(citySpecs = [], options = {}) {
  const outcomes = await Promise.allSettled(
    citySpecs.map((spec) => getCityAirQuality(spec, options))
  );

  const items = outcomes.map((res, idx) => {
    const spec = citySpecs[idx];
    if (res.status === "fulfilled") {
      const val = res.value;
      return {
        requestedCity: spec.city,
        locationStatus: val.locationStatus,
        providerId: val.providerId || null,
        providerType: val.providerType || null,
        freshness: val.freshness,
        isStale: val.isStale,
        cachedAt: val.cachedAt || null,
        location: val.location,
        summary: val.summary,
        pollutants: val.pollutants,
        source: val.source,
      };
    }
    return {
      requestedCity: spec.city,
      locationStatus: res.reason?.details?.locationStatus || "TEMPORARILY_UNAVAILABLE",
      providerId: null,
      providerType: null,
      freshness: "NONE",
      isStale: false,
      error: res.reason?.message || "Unable to fetch city AQI",
      location: { city: spec.city, state: spec.state || null },
      summary: { aqi: null, scale: "NONE", scaleLabel: "Unavailable", category: "Unavailable", updatedAt: null },
      pollutants: null,
    };
  });

  const validTimestamps = items
    .map((it) => it.summary?.updatedAt)
    .filter(Boolean)
    .map((t) => parseIndianTimestampMs(t))
    .filter((ms) => Number.isFinite(ms));

  const maxSpreadHours =
    validTimestamps.length >= 2
      ? Math.round(((Math.max(...validTimestamps) - Math.min(...validTimestamps)) / 3600000) * 10) /
        10
      : 0;

  const scalesPresent = [
    ...new Set(items.map((i) => i.summary?.scale).filter((s) => s && s !== "NONE")),
  ];
  const mixedScales = scalesPresent.length > 1;

  const caveats = [];
  if (mixedScales) {
    caveats.push(
      "Mixed methodology warning: selected locations span distinct air-quality scales (CPCB ground-station NAQI sub-indices vs Copernicus CAMS atmospheric model US EPA AQI in µg/m³). Do not treat these scores as directly equivalent."
    );
  }
  caveats.push(
    "CPCB-supported cities use official CPCB National AQI (0–500) ground-station means and omit non-reporting stations or local meteorological differences."
  );
  if (maxSpreadHours > 2) {
    caveats.push(
      `Observation timestamps vary by ${maxSpreadHours} hours across selected cities; compare timing carefully.`
    );
  }
  if (items.some((i) => typeof i.summary?.aqi !== "number")) {
    caveats.push(
      "One or more selected cities lack composite numeric AQI readings and are excluded from numerical comparison."
    );
  }

  return {
    comparedAt: new Date().toISOString(),
    scalesPresent,
    mixedScales,
    timestampSpreadHours: maxSpreadHours,
    caveats,
    cities: items,
  };
}

export async function getNationalAqiOverview({
  fetchImpl = globalThis.fetch,
  freshTtlMs = (env.aqiCacheTtlSeconds || 600) * 1000 || DEFAULT_FRESH_TTL_MS,
  staleTtlMs = (env.aqiStaleTtlSeconds || 3600) * 1000 || DEFAULT_STALE_TTL_MS,
} = {}) {
  const now = Date.now();
  if (overviewCache && now < overviewCache.freshUntil) {
    return {
      ...overviewCache.payload,
      freshness: "CACHED_FRESH",
      isStale: false,
      cacheHit: true,
    };
  }
  if (inFlightOverview) {
    return inFlightOverview;
  }

  inFlightOverview = (async () => {
    try {
      const { stations: rawStations, meta } = await fetchProviderAirQuality({ fetchImpl });
      const cachedAtIso = new Date().toISOString();
      const normalized = normalizeStations(rawStations);
      const cityGroups = new Map();

      for (const st of normalized) {
        const key = `${st.state}||${st.city}`;
        if (!cityGroups.has(key)) {
          cityGroups.set(key, {
            city: st.state === "Maharashtra" && st.city === "Aurangabad" ? "Chhatrapati Sambhajinagar" : st.city,
            providerCity: st.city,
            state: st.state,
            updatedAt: st.updatedAt,
            aqiValues: [],
            stationCount: 0,
            mainPollutant: st.mainPollutant,
          });
        }
        const g = cityGroups.get(key);
        g.stationCount += 1;
        if (typeof st.aqi === "number") g.aqiValues.push(st.aqi);
      }

      const citySummaries = [...cityGroups.values()]
        .filter((g) => g.aqiValues.length > 0)
        .map((g) => {
          const avgAqi = Math.round(g.aqiValues.reduce((s, v) => s + v, 0) / g.aqiValues.length);
          const band = classifyCpcbAqi(avgAqi);
          return {
            city: g.city,
            providerCity: g.providerCity,
            state: g.state,
            aqi: avgAqi,
            category: band.category,
            reportingStations: g.aqiValues.length,
            stationCount: g.stationCount,
            updatedAt: g.updatedAt,
            mainPollutant: g.mainPollutant,
          };
        });

      const poorOrWorse = [...citySummaries]
        .filter((c) => c.aqi > 200)
        .sort((a, b) => b.aqi - a.aqi)
        .slice(0, 8);
      const lowestAqiCities = [...citySummaries].sort((a, b) => a.aqi - b.aqi).slice(0, 6);
      const coveredStates = new Set(normalized.map((s) => s.state).filter(Boolean));

      // State colour for the map: mean of its reporting cities' averages (CPCB feed spells states as "Tamil_Nadu")
      const stateGroups = new Map();
      for (const c of citySummaries) {
        const meta = resolveStateMeta(String(c.state || "").replace(/_/g, " "));
        if (!meta) continue;
        if (!stateGroups.has(meta.code)) stateGroups.set(meta.code, { code: meta.code, state: meta.name, values: [] });
        stateGroups.get(meta.code).values.push(c.aqi);
      }
      const stateAverages = [...stateGroups.values()].map((g) => {
        const aqi = Math.round(g.values.reduce((sum, v) => sum + v, 0) / g.values.length);
        return { code: g.code, state: g.state, aqi, category: classifyCpcbAqi(aqi).category, reportingCities: g.values.length };
      });

      const payload = {
        freshness: "LIVE",
        isStale: false,
        cachedAt: cachedAtIso,
        totalStations: normalized.length,
        reportingStations: normalized.filter((s) => typeof s.aqi === "number").length,
        coveredStatesAndUts: coveredStates.size,
        totalStatesWithModelFallback: 36,
        reportingCitiesWithAqi: citySummaries.length,
        poorOrSevereCitiesCount: citySummaries.filter((c) => c.aqi > 200).length,
        highestAqiCities: poorOrWorse,
        lowestObservedAqiCities: lowestAqiCities,
        stateAverages,
        source: {
          name: meta?.source?.name || "Real time Air Quality Index from various locations (CPCB / data.gov.in)",
          url: meta?.source?.url || "https://www.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69",
          retrievedAt: meta?.retrieved || cachedAtIso,
          scale: "CPCB_NAQI_0_500",
        },
      };

      overviewCache = {
        payload,
        freshUntil: Date.now() + freshTtlMs,
        staleUntil: Date.now() + staleTtlMs,
      };
      return { ...payload, cacheHit: false };
    } catch (err) {
      if (overviewCache && Date.now() < overviewCache.staleUntil) {
        return {
          ...overviewCache.payload,
          freshness: "STALE_CACHE",
          isStale: true,
          cacheHit: true,
          staleReason: err.message,
        };
      }
      throw err;
    } finally {
      inFlightOverview = null;
    }
  })();

  return inFlightOverview;
}

/**
 * Controlled single-request audit reconciling the full 284-city CPCB catalogue
 * plus 12 Copernicus CAMS fallback entries without exceeding the provider's 600-request cap.
 */
export async function auditNationalLocationCoverage({
  fetchImpl = globalThis.fetch,
  freshTtlMs = (env.aqiCacheTtlSeconds || 600) * 1000 || DEFAULT_FRESH_TTL_MS,
} = {}) {
  const now = Date.now();
  if (auditCache && now < auditCache.freshUntil) {
    return { ...auditCache.payload, freshness: "CACHED_FRESH", cacheHit: true };
  }
  if (inFlightAudit) return inFlightAudit;

  inFlightAudit = (async () => {
    try {
      const { stations: rawStations, meta, rateLimit } = await fetchProviderAirQuality({ fetchImpl });
      const livePairs = new Map();
      const cityStatesMap = new Map();

      for (const st of rawStations) {
        const state = String(st.state || "").trim();
        const city = String(st.city || "").trim();
        const key = `${state.toLowerCase()}||${city.toLowerCase()}`;
        if (!livePairs.has(key)) {
          livePairs.set(key, { state, city, stationCount: 0, reportingCount: 0 });
        }
        const entry = livePairs.get(key);
        entry.stationCount += 1;
        if (typeof st.aqi === "number" && Number.isFinite(st.aqi)) {
          entry.reportingCount += 1;
        }
        const lc = city.toLowerCase();
        if (!cityStatesMap.has(lc)) cityStatesMap.set(lc, new Set());
        cityStatesMap.get(lc).add(state);
      }

      const cpcbCities = AQI_CITY_CATALOGUE.filter((c) => c.providerSupported);
      const modelCities = AQI_CITY_CATALOGUE.filter((c) => !c.providerSupported);
      const validMappings = [];
      const invalidMappings = [];
      const zeroObservationCities = [];
      const multiStationCities = [];

      for (const c of cpcbCities) {
        const key = `${c.state.toLowerCase()}||${String(c.providerCity || c.city).toLowerCase()}`;
        const live = livePairs.get(key);
        if (!live) {
          invalidMappings.push({ city: c.city, state: c.state, stateCode: c.stateCode });
        } else {
          validMappings.push({
            city: c.city,
            state: c.state,
            stations: live.stationCount,
            reportingStations: live.reportingCount,
          });
          if (live.reportingCount === 0) {
            zeroObservationCities.push({
              city: c.city,
              state: c.state,
              stateCode: c.stateCode,
              stationCount: live.stationCount,
            });
          }
          if (live.stationCount > 1) {
            multiStationCities.push({
              city: c.city,
              state: c.state,
              stationCount: live.stationCount,
              reportingStations: live.reportingCount,
            });
          }
        }
      }

      const invalidAliases = [];
      let validAliasCount = 0;
      for (const [alias, cfg] of Object.entries(CITY_ALIASES)) {
        const key = `${cfg.state.toLowerCase()}||${cfg.providerCity.toLowerCase()}`;
        if (livePairs.has(key)) validAliasCount += 1;
        else invalidAliases.push({ alias, targetCity: cfg.providerCity, state: cfg.state });
      }

      const duplicateCityNames = [...cityStatesMap.entries()]
        .filter(([, set]) => set.size > 1)
        .map(([cityName, set]) => ({ cityName, states: [...set] }));

      const payload = {
        auditedAt: new Date().toISOString(),
        freshness: "LIVE",
        upstreamRequestsUsed: 1,
        rateLimit,
        providerRetrievedAt: meta?.retrieved || null,
        summary: {
          cataloguedCpcbCities: cpcbCities.length,
          verifiedLiveCpcbMappings: validMappings.length,
          invalidCpcbMappings: invalidMappings.length,
          zeroObservationCpcbCitiesCount: zeroObservationCities.length,
          multiStationCpcbCitiesCount: multiStationCities.length,
          modelFallbackCitiesCount: modelCities.length,
          validAliasCount,
          invalidAliasCount: invalidAliases.length,
          duplicateCityNamesCount: duplicateCityNames.length,
        },
        invalidMappings,
        invalidAliases,
        duplicateCityNames,
        zeroObservationCities,
        multiStationCities: multiStationCities.sort((a, b) => b.stationCount - a.stationCount).slice(0, 20),
      };

      auditCache = { payload, freshUntil: Date.now() + freshTtlMs };
      return { ...payload, cacheHit: false };
    } finally {
      inFlightAudit = null;
    }
  })();

  return inFlightAudit;
}

import env from "../../config/env.js";
import { ApiError } from "../../utils/apiResponse.js";

export const DEFAULT_AQI_PROVIDER_URL = "https://api.dharun.dev/v1/air-quality";
export const DEFAULT_OPEN_METEO_AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";

async function fetchJsonWithTimeout({
  url,
  providerLabel,
  fetchImpl = globalThis.fetch,
  timeoutMs = env.externalApiTimeoutMs || 10000,
}) {
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === "AbortError") {
      throw new ApiError(504, `${providerLabel} request timed out`);
    }
    throw new ApiError(502, `Unable to reach ${providerLabel}`);
  }
  clearTimeout(timer);

  if (response.status === 429) {
    throw new ApiError(
      429,
      `${providerLabel} rate limit exceeded. Serving cached readings where available.`
    );
  }

  if (!response.ok) {
    throw new ApiError(502, `${providerLabel} returned HTTP ${response.status}`);
  }

  try {
    const payload = await response.json();
    return { payload, response };
  } catch {
    throw new ApiError(502, `Invalid JSON received from ${providerLabel}`);
  }
}

export async function fetchProviderAirQuality({
  city = "",
  fetchImpl = globalThis.fetch,
  timeoutMs = env.externalApiTimeoutMs || 10000,
  baseUrl = env.aqiApiBaseUrl || DEFAULT_AQI_PROVIDER_URL,
} = {}) {
  const cleanBase = String(baseUrl || DEFAULT_AQI_PROVIDER_URL).replace(/\/+$/, "");
  const targetUrl = city ? `${cleanBase}?city=${encodeURIComponent(city)}` : cleanBase;

  const { payload, response } = await fetchJsonWithTimeout({
    url: targetUrl,
    providerLabel: "Live AQI provider",
    fetchImpl,
    timeoutMs,
  });

  if (!payload || !Array.isArray(payload.data)) {
    throw new ApiError(502, "Unexpected schema received from live AQI provider");
  }

  return {
    stations: payload.data,
    meta: payload.meta || {},
    rateLimit: {
      limit: response.headers?.get?.("ratelimit-limit") || null,
      remaining: response.headers?.get?.("ratelimit-remaining") || null,
      resetSeconds: response.headers?.get?.("ratelimit-reset") || null,
    },
  };
}

export async function fetchOpenMeteoAirQuality({
  latitude,
  longitude,
  fetchImpl = globalThis.fetch,
  timeoutMs = env.externalApiTimeoutMs || 10000,
  baseUrl = env.openMeteoAqiBaseUrl || DEFAULT_OPEN_METEO_AQI_URL,
} = {}) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new ApiError(400, "Valid latitude and longitude coordinates are required for Open-Meteo AQI");
  }

  const cleanBase = String(baseUrl || DEFAULT_OPEN_METEO_AQI_URL).replace(/\/+$/, "");
  const qs = new globalThis.URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current:
      "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone",
    timezone: "Asia/Kolkata",
  });

  const { payload } = await fetchJsonWithTimeout({
    url: `${cleanBase}?${qs.toString()}`,
    providerLabel: "Open-Meteo Copernicus CAMS provider",
    fetchImpl,
    timeoutMs,
  });

  if (!payload || typeof payload.current !== "object" || !payload.current) {
    throw new ApiError(502, "Unexpected schema received from Open-Meteo Air Quality provider");
  }

  return {
    current: payload.current,
    currentUnits: payload.current_units || {},
    timezone: payload.timezone || "Asia/Kolkata",
    elevation: payload.elevation ?? null,
    gridCoordinates: {
      latitude: payload.latitude ?? latitude,
      longitude: payload.longitude ?? longitude,
    },
  };
}

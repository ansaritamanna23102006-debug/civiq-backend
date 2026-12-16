import { URL } from "node:url";
import env from "../../config/env.js";
import { ApiError } from "../../utils/apiResponse.js";
import { fetchExternalJson } from "../httpClient.js";

// Safety margin below documented 60 requests/min/IP upstream limit
const UPSTREAM_WINDOW_MS = 60 * 1000;
const MAX_UPSTREAM_REQUESTS_PER_WINDOW = 45;
const upstreamRequestTimestamps = [];

export function resetIndiaElectionsRateWindow() {
  upstreamRequestTimestamps.length = 0;
}

function reserveUpstreamRequestSlot() {
  const cutoff = Date.now() - UPSTREAM_WINDOW_MS;
  while (upstreamRequestTimestamps.length > 0 && upstreamRequestTimestamps[0] <= cutoff) {
    upstreamRequestTimestamps.shift();
  }
  if (upstreamRequestTimestamps.length >= MAX_UPSTREAM_REQUESTS_PER_WINDOW) {
    const oldest = upstreamRequestTimestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + UPSTREAM_WINDOW_MS - Date.now()) / 1000));
    const err = new ApiError(
      429,
      "India Elections upstream rate-limit safety threshold reached; please retry shortly"
    );
    err.upstreamStatus = 429;
    err.retryAfter = String(retryAfterSeconds);
    throw err;
  }
  upstreamRequestTimestamps.push(Date.now());
}

function buildValidatedUrl(endpointPath, allowedParams = {}) {
  const url = new URL(`${env.indiaElectionsApiBaseUrl}${endpointPath}`);
  for (const [key, value] of Object.entries(allowedParams)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      url.searchParams.set(key, String(value).trim());
    }
  }
  return url.toString();
}

export async function fetchMpladsMpsRaw(params = {}, { fetchImpl = null, timeoutMs } = {}) {
  reserveUpstreamRequestSlot();
  const sourceUrl = buildValidatedUrl("/mplads/mps", {
    house: params.house,
    session: params.session,
    state: params.state,
    search: params.search,
    sort: params.sort,
    limit: params.limit,
    offset: params.offset,
  });

  const { data } = await fetchExternalJson(sourceUrl, {
    providerName: "India Elections MPLADS MPs API",
    timeoutMs,
    fetchImpl,
  });

  if (!data || typeof data !== "object" || data.success === false || !Array.isArray(data.data)) {
    throw new ApiError(502, "India Elections MPLADS MPs API returned an unexpected payload structure");
  }

  return {
    sourceUrl,
    payload: data,
  };
}

export async function fetchMpladsWorksRaw(params = {}, { fetchImpl = null, timeoutMs } = {}) {
  reserveUpstreamRequestSlot();
  const sourceUrl = buildValidatedUrl("/mplads/works", {
    status: params.status,
    mp_name: params.mp_name,
    state: params.state,
    category: params.category,
    search: params.search,
    limit: params.limit,
    offset: params.offset,
  });

  const { data } = await fetchExternalJson(sourceUrl, {
    providerName: "India Elections MPLADS Works API",
    timeoutMs,
    fetchImpl,
  });

  if (!data || typeof data !== "object" || data.success === false || !Array.isArray(data.data)) {
    throw new ApiError(502, "India Elections MPLADS Works API returned an unexpected payload structure");
  }

  return {
    sourceUrl,
    payload: data,
  };
}

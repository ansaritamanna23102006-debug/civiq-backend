import { ApiError } from "../../utils/apiResponse.js";

const SAFE_LOCATION_RE = /^[a-zA-Z0-9\s.,()-]{1,80}$/;

function cleanParam(value) {
  return String(value ?? "").trim();
}

export function validateAqiCityQuery(query = {}) {
  const city = cleanParam(query.city);
  if (!city) {
    throw new ApiError(400, "city query parameter is required (e.g. ?city=mumbai)");
  }
  if (!SAFE_LOCATION_RE.test(city) || city.includes("..")) {
    throw new ApiError(400, "Invalid city parameter format");
  }

  const state = cleanParam(query.state);
  if (state && (!SAFE_LOCATION_RE.test(state) || state.includes(".."))) {
    throw new ApiError(400, "Invalid state parameter format");
  }

  const source = cleanParam(query.source).toLowerCase();
  if (source && !["auto", "cpcb"].includes(source)) {
    throw new ApiError(400, "source parameter must be 'auto' or 'cpcb'");
  }

  return { city, state, cpcbOnly: source === "cpcb" };
}

export function validateAqiCompareQuery(query = {}) {
  const raw = query.cities;
  const items = Array.isArray(raw)
    ? raw
    : String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  if (items.length < 2) {
    throw new ApiError(400, "Provide at least 2 cities to compare (e.g. ?cities=mumbai,delhi)");
  }
  if (items.length > 5) {
    throw new ApiError(400, "Maximum 5 cities can be compared at once");
  }

  return items.map((entry) => {
    const [rawCity, rawState = ""] = String(entry).split(":");
    const city = cleanParam(rawCity);
    const state = cleanParam(rawState);
    if (!city || !SAFE_LOCATION_RE.test(city) || city.includes("..")) {
      throw new ApiError(400, `Invalid city entry '${entry}' in cities query`);
    }
    if (state && (!SAFE_LOCATION_RE.test(state) || state.includes(".."))) {
      throw new ApiError(400, `Invalid state qualifier in '${entry}'`);
    }
    return { city, state };
  });
}

export function validateAqiLocationsQuery(query = {}) {
  const state = cleanParam(query.state);
  const search = cleanParam(query.search);

  if (state && (!SAFE_LOCATION_RE.test(state) || state.includes(".."))) {
    throw new ApiError(400, "Invalid state filter");
  }
  if (search && (!SAFE_LOCATION_RE.test(search) || search.includes(".."))) {
    throw new ApiError(400, "Invalid search query");
  }
  return { state, search };
}

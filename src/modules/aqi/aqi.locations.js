import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERIFIED_CITIES_RAW = JSON.parse(
  fs.readFileSync(path.join(__dirname, "aqi.verifiedCities.json"), "utf8")
);

export const INDIA_STATES_AND_UTS = Object.freeze([
  { code: "AP", name: "Andhra Pradesh", type: "STATE", capital: "Amaravati" },
  { code: "AR", name: "Arunachal Pradesh", type: "STATE", capital: "Itanagar" },
  { code: "AS", name: "Assam", type: "STATE", capital: "Dispur" },
  { code: "BR", name: "Bihar", type: "STATE", capital: "Patna" },
  { code: "CG", name: "Chhattisgarh", type: "STATE", capital: "Raipur" },
  { code: "GA", name: "Goa", type: "STATE", capital: "Panaji" },
  { code: "GJ", name: "Gujarat", type: "STATE", capital: "Gandhinagar" },
  { code: "HR", name: "Haryana", type: "STATE", capital: "Chandigarh" },
  { code: "HP", name: "Himachal Pradesh", type: "STATE", capital: "Shimla" },
  { code: "JH", name: "Jharkhand", type: "STATE", capital: "Ranchi" },
  { code: "KA", name: "Karnataka", type: "STATE", capital: "Bengaluru" },
  { code: "KL", name: "Kerala", type: "STATE", capital: "Thiruvananthapuram" },
  { code: "MP", name: "Madhya Pradesh", type: "STATE", capital: "Bhopal" },
  { code: "MH", name: "Maharashtra", type: "STATE", capital: "Mumbai" },
  { code: "MN", name: "Manipur", type: "STATE", capital: "Imphal" },
  { code: "ML", name: "Meghalaya", type: "STATE", capital: "Shillong" },
  { code: "MZ", name: "Mizoram", type: "STATE", capital: "Aizawl" },
  { code: "NL", name: "Nagaland", type: "STATE", capital: "Kohima" },
  { code: "OD", name: "Odisha", type: "STATE", capital: "Bhubaneswar" },
  { code: "PB", name: "Punjab", type: "STATE", capital: "Chandigarh" },
  { code: "RJ", name: "Rajasthan", type: "STATE", capital: "Jaipur" },
  { code: "SK", name: "Sikkim", type: "STATE", capital: "Gangtok" },
  { code: "TN", name: "Tamil Nadu", type: "STATE", capital: "Chennai" },
  { code: "TS", name: "Telangana", type: "STATE", capital: "Hyderabad" },
  { code: "TR", name: "Tripura", type: "STATE", capital: "Agartala" },
  { code: "UP", name: "Uttar Pradesh", type: "STATE", capital: "Lucknow" },
  { code: "UK", name: "Uttarakhand", type: "STATE", capital: "Dehradun" },
  { code: "WB", name: "West Bengal", type: "STATE", capital: "Kolkata" },
  { code: "AN", name: "Andaman and Nicobar Islands", type: "UNION_TERRITORY", capital: "Port Blair" },
  { code: "CH", name: "Chandigarh", type: "UNION_TERRITORY", capital: "Chandigarh" },
  {
    code: "DN",
    name: "Dadra and Nagar Haveli and Daman and Diu",
    type: "UNION_TERRITORY",
    capital: "Daman",
  },
  { code: "DL", name: "Delhi", type: "UNION_TERRITORY", capital: "New Delhi" },
  { code: "JK", name: "Jammu and Kashmir", type: "UNION_TERRITORY", capital: "Srinagar" },
  { code: "LA", name: "Ladakh", type: "UNION_TERRITORY", capital: "Leh" },
  { code: "LD", name: "Lakshadweep", type: "UNION_TERRITORY", capital: "Kavaratti" },
  { code: "PY", name: "Puducherry", type: "UNION_TERRITORY", capital: "Puducherry" },
]);

const STATE_BY_LOWER_NAME = new Map(
  INDIA_STATES_AND_UTS.map((s) => [s.name.toLowerCase(), s])
);
const STATE_BY_CODE = new Map(INDIA_STATES_AND_UTS.map((s) => [s.code.toLowerCase(), s]));

const ADDITIONAL_UNCOVERED_CITIES = [
  { state: "Arunachal Pradesh", city: "Itanagar", lat: 27.0844, lng: 93.6053 },
  { state: "Goa", city: "Panaji", lat: 15.4909, lng: 73.8278 },
  { state: "Himachal Pradesh", city: "Shimla", lat: 31.1048, lng: 77.1734 },
  { state: "Jharkhand", city: "Ranchi", lat: 23.3441, lng: 85.3096 },
  { state: "Jammu and Kashmir", city: "Jammu", lat: 32.7266, lng: 74.857 },
  { state: "Kerala", city: "Kochi", lat: 9.9312, lng: 76.2673 },
  { state: "Manipur", city: "Imphal", lat: 24.817, lng: 93.9368 },
  { state: "Andaman and Nicobar Islands", city: "Port Blair", lat: 11.6234, lng: 92.7265 },
  {
    state: "Dadra and Nagar Haveli and Daman and Diu",
    city: "Daman",
    lat: 20.3974,
    lng: 72.8328,
  },
  {
    state: "Dadra and Nagar Haveli and Daman and Diu",
    city: "Silvassa",
    lat: 20.2734,
    lng: 73.0192,
  },
  { state: "Ladakh", city: "Leh", lat: 34.1526, lng: 77.5771 },
  { state: "Lakshadweep", city: "Kavaratti", lat: 10.5593, lng: 72.6358 },
];

// Confirmed aliases mapped cleanly with explicit state context & user-visible labels
export const CITY_ALIASES = Object.freeze({
  "new delhi": {
    displayName: "New Delhi",
    providerCity: "Delhi",
    state: "Delhi",
    aliasNote: "New Delhi is served by the Delhi NCT CPCB station network ('Delhi').",
  },
  bangalore: {
    displayName: "Bengaluru",
    providerCity: "Bengaluru",
    state: "Karnataka",
    aliasNote: "Normalized alias 'Bangalore' to official city name 'Bengaluru'.",
  },
  "chhatrapati sambhajinagar": {
    displayName: "Chhatrapati Sambhajinagar",
    providerCity: "Aurangabad",
    state: "Maharashtra",
    aliasNote: "Connected CPCB feed uses provider city identifier 'Aurangabad' (Maharashtra).",
  },
  sambhajinagar: {
    displayName: "Chhatrapati Sambhajinagar",
    providerCity: "Aurangabad",
    state: "Maharashtra",
    aliasNote: "Connected CPCB feed uses provider city identifier 'Aurangabad' (Maharashtra).",
  },
  pondicherry: {
    displayName: "Puducherry",
    providerCity: "Puducherry",
    state: "Puducherry",
    aliasNote: "Normalized alias 'Pondicherry' to 'Puducherry'.",
  },
  trivandrum: {
    displayName: "Thiruvananthapuram",
    providerCity: "Thiruvananthapuram",
    state: "Kerala",
    aliasNote: "Normalized alias 'Trivandrum' to 'Thiruvananthapuram'.",
  },
  mysore: {
    displayName: "Mysuru",
    providerCity: "Mysuru",
    state: "Karnataka",
    aliasNote: "Normalized alias 'Mysore' to 'Mysuru'.",
  },
  gurgaon: {
    displayName: "Gurugram",
    providerCity: "Gurugram",
    state: "Haryana",
    aliasNote: "Normalized alias 'Gurgaon' to 'Gurugram'.",
  },
  allahabad: {
    displayName: "Prayagraj",
    providerCity: "Prayagraj",
    state: "Uttar Pradesh",
    aliasNote: "Normalized alias 'Allahabad' to 'Prayagraj'.",
  },
  benares: {
    displayName: "Varanasi",
    providerCity: "Varanasi",
    state: "Uttar Pradesh",
    aliasNote: "Normalized alias 'Benares' to 'Varanasi'.",
  },
  bombay: {
    displayName: "Mumbai",
    providerCity: "Mumbai",
    state: "Maharashtra",
    aliasNote: "Normalized alias 'Bombay' to 'Mumbai'.",
  },
  madras: {
    displayName: "Chennai",
    providerCity: "Chennai",
    state: "Tamil Nadu",
    aliasNote: "Normalized alias 'Madras' to 'Chennai'.",
  },
  calcutta: {
    displayName: "Kolkata",
    providerCity: "Kolkata",
    state: "West Bengal",
    aliasNote: "Normalized alias 'Calcutta' to 'Kolkata'.",
  },
  baroda: {
    displayName: "Vadodara",
    providerCity: "Vadodara",
    state: "Gujarat",
    aliasNote: "Normalized alias 'Baroda' to 'Vadodara'.",
  },
  poona: {
    displayName: "Pune",
    providerCity: "Pune",
    state: "Maharashtra",
    aliasNote: "Normalized alias 'Poona' to 'Pune'.",
  },
});

function toSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildLocationCatalogue() {
  const entries = [];
  const existingKeys = new Set();

  for (const row of VERIFIED_CITIES_RAW) {
    const st = STATE_BY_LOWER_NAME.get(row.state.toLowerCase());
    if (!st) continue;
    const key = `${st.code}:${row.city.toLowerCase()}`;
    existingKeys.add(key);

    const isAurangabadMh = st.code === "MH" && row.city === "Aurangabad";
    const entry = {
      id: `${toSlug(row.city)}-${st.code.toLowerCase()}`,
      city: isAurangabadMh ? "Chhatrapati Sambhajinagar" : row.city,
      providerCity: row.city,
      state: st.name,
      stateCode: st.code,
      stateType: st.type,
      coordinates: { latitude: row.lat, longitude: row.lng },
      verifiedStationCount: row.stationCount,
      providerSupported: true,
      primaryProviderId: "CPCB_DATAGOV_IN",
      secondaryProviderId: null,
      telemetrySourceType: "GROUND_STATION",
      availabilityStatus: "SUPPORTED",
      aliasNote: isAurangabadMh
        ? "Provider feed stores stations under 'Aurangabad' (Maharashtra)."
        : null,
    };
    entries.push(entry);

    if (st.code === "DL" && row.city === "Delhi") {
      entries.push({
        id: "new-delhi-dl",
        city: "New Delhi",
        providerCity: "Delhi",
        state: "Delhi",
        stateCode: "DL",
        stateType: "UNION_TERRITORY",
        coordinates: { latitude: 28.6139, longitude: 77.209 },
        verifiedStationCount: row.stationCount,
        providerSupported: true,
        primaryProviderId: "CPCB_DATAGOV_IN",
        secondaryProviderId: null,
        telemetrySourceType: "GROUND_STATION",
        availabilityStatus: "SUPPORTED",
        aliasNote: CITY_ALIASES["new delhi"].aliasNote,
      });
    }
  }

  for (const extra of ADDITIONAL_UNCOVERED_CITIES) {
    const st = STATE_BY_LOWER_NAME.get(extra.state.toLowerCase());
    if (!st) continue;
    const key = `${st.code}:${extra.city.toLowerCase()}`;
    if (existingKeys.has(key)) continue;
    entries.push({
      id: `${toSlug(extra.city)}-${st.code.toLowerCase()}`,
      city: extra.city,
      providerCity: null,
      state: st.name,
      stateCode: st.code,
      stateType: st.type,
      coordinates: { latitude: extra.lat, longitude: extra.lng },
      verifiedStationCount: 0,
      providerSupported: false,
      primaryProviderId: null,
      secondaryProviderId: "OPEN_METEO_CAMS",
      telemetrySourceType: "ATMOSPHERIC_MODEL",
      availabilityStatus: "MODEL_SUPPORTED",
      aliasNote: null,
    });
  }

  return entries.sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city));
}

export const AQI_CITY_CATALOGUE = Object.freeze(buildLocationCatalogue());

export function resolveStateMeta(rawState) {
  if (!rawState) return null;
  const cleaned = String(rawState).trim().toLowerCase();
  return STATE_BY_CODE.get(cleaned) || STATE_BY_LOWER_NAME.get(cleaned) || null;
}

export function resolveCityLocation(rawCity, rawState = "") {
  const cleanedCity = String(rawCity || "").trim();
  const cleanedLower = cleanedCity.toLowerCase();
  const stateMeta = resolveStateMeta(rawState);

  if (!cleanedCity) return null;

  // 1. Direct match in catalogue (filtered by state when supplied)
  const candidates = AQI_CITY_CATALOGUE.filter((item) => {
    const matchesName =
      item.city.toLowerCase() === cleanedLower ||
      item.id === cleanedLower ||
      (item.providerCity && item.providerCity.toLowerCase() === cleanedLower);
    if (!matchesName) return false;
    return stateMeta ? item.stateCode === stateMeta.code : true;
  });

  if (candidates.length > 0) {
    return candidates[0];
  }

  // 2. Alias match (respecting optional state constraint)
  const alias = CITY_ALIASES[cleanedLower];
  if (alias) {
    const aliasState = stateMeta ? stateMeta.name : alias.state;
    const matched = AQI_CITY_CATALOGUE.find(
      (item) =>
        item.providerCity?.toLowerCase() === alias.providerCity.toLowerCase() &&
        item.state.toLowerCase() === aliasState.toLowerCase()
    );
    if (matched) {
      return {
        ...matched,
        requestedCity: cleanedCity,
        aliasNote: alias.aliasNote,
      };
    }
    return {
      id: `${toSlug(alias.displayName)}-${toSlug(aliasState)}`,
      city: alias.displayName,
      providerCity: alias.providerCity,
      state: aliasState,
      stateCode: resolveStateMeta(aliasState)?.code || null,
      stateType: resolveStateMeta(aliasState)?.type || "STATE",
      coordinates: null,
      verifiedStationCount: 0,
      providerSupported: true,
      availabilityStatus: "SUPPORTED",
      requestedCity: cleanedCity,
      aliasNote: alias.aliasNote,
    };
  }

  return null;
}

export function listLocationsCatalogue({ state, search } = {}) {
  const stateMeta = resolveStateMeta(state);
  const normSearch = String(search || "").trim().toLowerCase();

  const cities = AQI_CITY_CATALOGUE.filter((item) => {
    if (stateMeta && item.stateCode !== stateMeta.code) return false;
    if (normSearch) {
      const hay = `${item.city} ${item.providerCity || ""} ${item.state} ${item.stateCode}`.toLowerCase();
      return hay.includes(normSearch);
    }
    return true;
  });

  const stateCounts = new Map();
  for (const c of AQI_CITY_CATALOGUE) {
    if (!stateCounts.has(c.stateCode)) {
      stateCounts.set(c.stateCode, { totalCities: 0, supportedCities: 0, modelSupportedCities: 0 });
    }
    const sc = stateCounts.get(c.stateCode);
    sc.totalCities += 1;
    if (c.providerSupported) sc.supportedCities += 1;
    else if (c.secondaryProviderId) sc.modelSupportedCities += 1;
  }

  const statesAndUts = INDIA_STATES_AND_UTS.map((s) => ({
    ...s,
    ...(stateCounts.get(s.code) || { totalCities: 0, supportedCities: 0, modelSupportedCities: 0 }),
  }));

  const coveredStatesCount = statesAndUts.filter((s) => s.supportedCities > 0).length;
  const totalStatesWithModel = statesAndUts.filter(
    (s) => s.supportedCities > 0 || s.modelSupportedCities > 0
  ).length;
  const supportedCitiesCount = AQI_CITY_CATALOGUE.filter((c) => c.providerSupported).length;
  const modelSupportedCitiesCount = AQI_CITY_CATALOGUE.filter(
    (c) => !c.providerSupported && Boolean(c.secondaryProviderId)
  ).length;

  return {
    statesAndUts,
    cities,
    coverageSummary: {
      totalStatesAndUts: statesAndUts.length,
      coveredStatesAndUts: coveredStatesCount,
      totalCoveredStatesWithModel: totalStatesWithModel,
      uncoveredStatesAndUts: statesAndUts.length - coveredStatesCount,
      totalCatalogueCities: AQI_CITY_CATALOGUE.length,
      supportedCitiesCount,
      modelSupportedCitiesCount,
      totalTelemetryCitiesCount: supportedCitiesCount + modelSupportedCitiesCount,
      unsupportedCitiesCount:
        AQI_CITY_CATALOGUE.length - supportedCitiesCount - modelSupportedCitiesCount,
    },
  };
}

export function findSameStateSupportedCities(stateCode, excludeCity, limit = 5) {
  return AQI_CITY_CATALOGUE.filter(
    (c) =>
      c.stateCode === stateCode &&
      c.providerSupported &&
      c.city.toLowerCase() !== String(excludeCity || "").toLowerCase()
  )
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      city: c.city,
      state: c.state,
      stateCode: c.stateCode,
      verifiedStationCount: c.verifiedStationCount,
    }));
}

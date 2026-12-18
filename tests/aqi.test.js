import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { URL } from "node:url";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = process.env.PORT || "5000";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/civiq_test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
process.env.API_PREFIX = process.env.API_PREFIX || "/api/v1";

const { default: app } = await import("../src/app.js");
const {
  INDIA_STATES_AND_UTS,
  AQI_CITY_CATALOGUE,
  resolveStateMeta,
  resolveCityLocation,
  listLocationsCatalogue,
} = await import("../src/modules/aqi/aqi.locations.js");
const {
  getCityAirQuality,
  classifyCpcbAqi,
  classifyUsEpaAqi,
  resetAqiCache,
} = await import("../src/modules/aqi/aqi.service.js");
const { retrieveCiviqContext } = await import(
  "../src/modules/civicSense/civicSense.context.service.js"
);

const originalFetch = globalThis.fetch;

function mockProviderResponse(body, status = 200, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[String(k).toLowerCase()] || null },
    json: async () => body,
  };
}

function makeStation({
  city,
  state,
  station,
  aqi = 120,
  updated = "18-12-2026 09:00:00",
  pm25 = 120,
  pm10 = 95,
  no2 = 24,
  o3 = 40,
  latitude = "19.0760",
  longitude = "72.8777",
} = {}) {
  return {
    country: "India",
    state,
    city,
    station,
    updated,
    latitude,
    longitude,
    aqi,
    pollutants: {
      "PM2.5": pm25 === null ? null : { min: pm25 - 10, max: pm25 + 15, avg: pm25 },
      PM10: pm10 === null ? null : { min: pm10 - 8, max: pm10 + 12, avg: pm10 },
      NO2: no2 === null ? null : { min: 10, max: 35, avg: no2 },
      OZONE: o3 === null ? null : { min: 20, max: 60, avg: o3 },
      CO: { min: 5, max: 20, avg: 12 },
      SO2: { min: 4, max: 14, avg: 8 },
      NH3: null,
    },
  };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetAqiCache();
});

describe("CIVIQ Nationwide AQI — Location Catalogue, Caching, Service & HTTP", () => {
  it("lists all 28 States and 8 Union Territories accurately and keeps state/city separation", () => {
    assert.equal(INDIA_STATES_AND_UTS.length, 36);
    const statesCount = INDIA_STATES_AND_UTS.filter((s) => s.type === "STATE").length;
    const utCount = INDIA_STATES_AND_UTS.filter((s) => s.type === "UNION_TERRITORY").length;
    assert.equal(statesCount, 28);
    assert.equal(utCount, 8);

    const rajasthan = resolveStateMeta("Rajasthan");
    assert.equal(rajasthan?.code, "RJ");

    const jaipur = resolveCityLocation("Jaipur", "Rajasthan");
    assert.equal(jaipur?.city, "Jaipur");
    assert.equal(jaipur?.state, "Rajasthan");
    assert.equal(jaipur?.providerSupported, true);

    // Rajasthan itself is a state, not a city
    const rjAsCity = resolveCityLocation("Rajasthan");
    assert.equal(rjAsCity, null);

    // Duplicate city names disambiguated by state (Aurangabad in MH vs BR)
    const mhAurangabad = resolveCityLocation("Chhatrapati Sambhajinagar", "Maharashtra");
    assert.equal(mhAurangabad?.state, "Maharashtra");
    assert.equal(mhAurangabad?.providerCity, "Aurangabad");

    const brAurangabad = resolveCityLocation("Aurangabad", "Bihar");
    assert.equal(brAurangabad?.state, "Bihar");
    assert.equal(brAurangabad?.providerCity, "Aurangabad");

    // Alias mapping for New Delhi and Bangalore
    assert.equal(resolveCityLocation("New Delhi")?.providerCity, "Delhi");
    assert.equal(resolveCityLocation("Bangalore")?.providerCity, "Bengaluru");

    // Explicit unsupported cities remain flagged as providerSupported === false
    for (const unsupported of ["Panaji", "Shimla", "Ranchi", "Jammu", "Kochi", "Leh", "Port Blair"]) {
      const entry = resolveCityLocation(unsupported);
      assert.ok(entry, `${unsupported} should be in catalogue`);
      assert.equal(entry.providerSupported, false);
    }

    const rajasthanCatalogue = listLocationsCatalogue({ state: "RJ" });
    assert.ok(rajasthanCatalogue.cities.some((c) => c.city === "Jaipur"));
    assert.ok(rajasthanCatalogue.cities.every((c) => c.stateCode === "RJ"));
    assert.ok(AQI_CITY_CATALOGUE.length >= 290);
  });

  it("classifies CPCB AQI bands accurately and keeps null as Unavailable (never 0)", () => {
    assert.equal(classifyCpcbAqi(null).category, "Unavailable");
    assert.equal(classifyCpcbAqi(undefined).category, "Unavailable");
    assert.equal(classifyCpcbAqi(0).category, "Good");
    assert.equal(classifyCpcbAqi(48).category, "Good");
    assert.equal(classifyCpcbAqi(88).category, "Satisfactory");
    assert.equal(classifyCpcbAqi(154).category, "Moderate");
    assert.equal(classifyCpcbAqi(245).category, "Poor");
    assert.equal(classifyCpcbAqi(340).category, "Very Poor");
    assert.equal(classifyCpcbAqi(430).category, "Severe");
  });

  it("aggregates multi-station cities accurately, skips null stations when others report, and avoids zeroing missing AQI", async () => {
    const mockFetch = async () =>
      mockProviderResponse({
        data: [
          makeStation({ city: "Guwahati", state: "Assam", station: "Pan Bazaar", aqi: 177, pm25: 177 }),
          makeStation({ city: "Guwahati", state: "Assam", station: "IITG", aqi: null, pm25: null }),
        ],
        meta: { retrieved: "2026-12-18T03:30:00.000Z" },
      });

    const guwahati = await getCityAirQuality({ city: "Guwahati" }, { fetchImpl: mockFetch });
    assert.equal(guwahati.locationStatus, "SUPPORTED");
    assert.equal(guwahati.summary.aqi, 177);
    assert.equal(guwahati.summary.stationCount, 2);
    assert.equal(guwahati.summary.reportingStationCount, 1);
    assert.equal(guwahati.pollutants.O3.avg, 40);

    // City with stations online but all composite AQI values null must remain null (Unavailable), not 0
    resetAqiCache();
    const shillong = await getCityAirQuality(
      { city: "Shillong", state: "Meghalaya" },
      {
        fetchImpl: async () =>
          mockProviderResponse({
            data: [
              makeStation({ city: "Shillong", state: "Meghalaya", station: "Lumpyngngad", aqi: null, pm25: null, pm10: 62 }),
            ],
            meta: {},
          }),
      }
    );
    assert.equal(shillong.summary.aqi, null);
    assert.equal(shillong.summary.category, "Unavailable");
  });

  it("deduplicates concurrent requests, serves fresh cache hits, and falls back to stale cache on upstream failure", async () => {
    let calls = 0;
    const okFetch = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return mockProviderResponse(
        {
          data: [makeStation({ city: "Jaipur", state: "Rajasthan", station: "Adarsh Nagar", aqi: 138 })],
          meta: { retrieved: "2026-12-18T03:35:00.000Z" },
        },
        200,
        { "ratelimit-remaining": "590" }
      );
    };

    // Concurrent calls should coalesce to 1 upstream request
    const [r1, r2, r3] = await Promise.all([
      getCityAirQuality({ city: "Jaipur", state: "Rajasthan" }, { fetchImpl: okFetch, freshTtlMs: 60000 }),
      getCityAirQuality({ city: "Jaipur", state: "Rajasthan" }, { fetchImpl: okFetch, freshTtlMs: 60000 }),
      getCityAirQuality({ city: "Jaipur", state: "Rajasthan" }, { fetchImpl: okFetch, freshTtlMs: 60000 }),
    ]);
    assert.equal(calls, 1);
    assert.equal(r1.summary.aqi, 138);
    assert.equal(r2.summary.aqi, 138);
    assert.equal(r3.summary.aqi, 138);

    // Immediate next request hits fresh cache
    const cachedHit = await getCityAirQuality(
      { city: "Jaipur", state: "Rajasthan" },
      { fetchImpl: okFetch, freshTtlMs: 60000 }
    );
    assert.equal(calls, 1);
    assert.equal(cachedHit.cacheHit, true);
    assert.equal(cachedHit.freshness, "CACHED_FRESH");

    // Seed expired fresh TTL, unexpired stale TTL, and simulate upstream 429
    resetAqiCache();
    await getCityAirQuality(
      { city: "Mumbai", state: "Maharashtra" },
      {
        fetchImpl: async () =>
          mockProviderResponse({
            data: [makeStation({ city: "Mumbai", state: "Maharashtra", station: "Colaba", aqi: 109 })],
          }),
        freshTtlMs: 1,
        staleTtlMs: 60000,
      }
    );
    await new Promise((r) => setTimeout(r, 10));

    const stale = await getCityAirQuality(
      { city: "Mumbai", state: "Maharashtra" },
      {
        fetchImpl: async () => mockProviderResponse({ error: "Rate limited" }, 429),
        freshTtlMs: 1,
        staleTtlMs: 60000,
      }
    );
    assert.equal(stale.isStale, true);
    assert.equal(stale.freshness, "STALE_CACHE");
    assert.equal(stale.summary.aqi, 109);
  });

  it("handles CPCB-unsupported cities via Open-Meteo CAMS with distinct scale attribution, and handles errors cleanly via HTTP", async () => {
    // 1a. Strict CPCB-only mode returns NOT_SUPPORTED with zero fallback (never Mumbai data)
    const cpcbOnlyPanaji = await request(app).get("/api/v1/aqi?city=Panaji&state=Goa&source=cpcb");
    assert.equal(cpcbOnlyPanaji.status, 200);
    assert.equal(cpcbOnlyPanaji.body.data.locationStatus, "NOT_SUPPORTED");
    assert.equal(cpcbOnlyPanaji.body.data.summary.aqi, null);
    assert.equal(cpcbOnlyPanaji.body.data.location.state, "Goa");

    // 1b. Default multi-provider routes Panaji to Open-Meteo Copernicus CAMS on US EPA AQI scale
    globalThis.fetch = async (url) => {
      const s = String(url);
      assert.ok(s.includes("air-quality-api.open-meteo.com"), "Expected Open-Meteo CAMS call for Panaji");
      return mockProviderResponse({
        latitude: 15.5,
        longitude: 73.8,
        timezone: "Asia/Kolkata",
        current: {
          time: "2026-12-18T07:30",
          us_aqi: 154,
          european_aqi: 57,
          pm2_5: 45.2,
          pm10: 46.4,
          nitrogen_dioxide: 22.1,
          sulphur_dioxide: 4.4,
          carbon_monoxide: 593,
          ozone: 30,
        },
      });
    };
    const panajiCams = await request(app).get("/api/v1/aqi?city=Panaji&state=Goa");
    assert.equal(panajiCams.status, 200);
    assert.equal(panajiCams.body.data.providerId, "OPEN_METEO_CAMS");
    assert.equal(panajiCams.body.data.providerType, "ATMOSPHERIC_MODEL");
    assert.equal(panajiCams.body.data.summary.scale, "US_EPA_AQI_0_500");
    assert.equal(panajiCams.body.data.summary.aqi, 154);
    assert.equal(panajiCams.body.data.summary.europeanAqi, 57);
    assert.equal(panajiCams.body.data.summary.stationCount, 0);
    assert.equal(panajiCams.body.data.pollutants["PM2.5"].unit, "µg/m³");
    assert.equal(panajiCams.body.data.source.licence, "CC BY 4.0");
    assert.equal(classifyUsEpaAqi(154).category, "Unhealthy");

    // 2. Locations API lists states and filtered cities
    const locRes = await request(app).get("/api/v1/aqi/locations?state=Rajasthan");
    assert.equal(locRes.status, 200);
    assert.equal(locRes.body.data.statesAndUts.length, 36);
    assert.equal(locRes.body.data.coverageSummary.totalCoveredStatesWithModel, 36);
    assert.ok(locRes.body.data.cities.some((c) => c.city === "Jaipur"));

    // 3. Invalid empty query -> 400
    const badRes = await request(app).get("/api/v1/aqi?city=");
    assert.equal(badRes.status, 400);

    // 4. Unknown gibberish city when upstream returns empty -> 404 NOT_SUPPORTED
    globalThis.fetch = async () => mockProviderResponse({ data: [], meta: { total: 0 } });
    const unknownRes = await request(app).get("/api/v1/aqi?city=NotARealPlace999");
    assert.equal(unknownRes.status, 404);
    assert.equal(unknownRes.body.success, false);

    // 5. Uncached 503 when upstream returns invalid JSON
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => {
        throw new SyntaxError("Unexpected token < in JSON");
      },
    });
    const failRes = await request(app).get("/api/v1/aqi?city=Bengaluru&state=Karnataka");
    assert.equal(failRes.status, 503);
    assert.equal(failRes.body.details.locationStatus, "TEMPORARILY_UNAVAILABLE");

    // 6. Overview & controlled 1-call audit endpoint
    let nationalCalls = 0;
    globalThis.fetch = async () => {
      nationalCalls += 1;
      return mockProviderResponse({
        data: [
          makeStation({ city: "Delhi", state: "Delhi", station: "Anand Vihar", aqi: 312 }),
          makeStation({ city: "Bengaluru", state: "Karnataka", station: "Hebbal", aqi: 68 }),
          makeStation({ city: "Aurangabad", state: "Maharashtra", station: "More Chowk", aqi: 80 }),
          makeStation({ city: "Aurangabad", state: "Bihar", station: "Gurua", aqi: 210 }),
          makeStation({ city: "Shillong", state: "Meghalaya", station: "Lumpyngngad", aqi: null }),
        ],
        meta: { retrieved: "2026-12-18T03:40:00.000Z" },
      });
    };
    const ovRes = await request(app).get("/api/v1/aqi/overview");
    assert.equal(ovRes.status, 200);
    assert.equal(ovRes.body.data.coveredStatesAndUts, 5);
    assert.equal(ovRes.body.data.highestAqiCities[0].city, "Delhi");
    const byCode = Object.fromEntries(ovRes.body.data.stateAverages.map((st) => [st.code, st]));
    assert.equal(byCode.DL.aqi, 312);
    assert.equal(byCode.DL.category, "Very Poor");
    assert.equal(byCode.KA.aqi, 68);
    assert.equal(byCode.BR.aqi, 210);
    assert.equal(byCode.ML, undefined); // no numeric reading: left uncoloured, never 0

    const auditRes = await request(app).get("/api/v1/aqi/audit");
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.body.data.upstreamRequestsUsed, 1);
    assert.equal(auditRes.body.data.summary.cataloguedCpcbCities, 284);
    assert.equal(auditRes.body.data.summary.modelFallbackCitiesCount, 12);
    assert.ok(auditRes.body.data.duplicateCityNames.some((d) => d.cityName === "aurangabad"));
    assert.ok(auditRes.body.data.zeroObservationCities.some((z) => z.city === "Shillong"));
    assert.equal(nationalCalls, 2);
  });

  it("compares multiple Indian cities via HTTP and attaches timestamp-spread and mixed-scale caveats", async () => {
    globalThis.fetch = async (url) => {
      const s = String(url);
      if (s.includes("open-meteo.com")) {
        return mockProviderResponse({
          current: { time: "2026-12-18T09:00", us_aqi: 92, european_aqi: 44, pm2_5: 31, pm10: 42 },
        });
      }
      const q = new URL(s).searchParams.get("city");
      if (q === "Mumbai") {
        return mockProviderResponse({
          data: [makeStation({ city: "Mumbai", state: "Maharashtra", station: "Bandra", aqi: 108, updated: "18-12-2026 09:00:00" })],
        });
      }
      if (q === "Delhi") {
        return mockProviderResponse({
          data: [makeStation({ city: "Delhi", state: "Delhi", station: "ITO", aqi: 286, updated: "18-12-2026 04:00:00" })],
        });
      }
      if (q === "Jaipur") {
        return mockProviderResponse({
          data: [makeStation({ city: "Jaipur", state: "Rajasthan", station: "Sanganer", aqi: 145, updated: "18-12-2026 09:00:00" })],
        });
      }
      return mockProviderResponse({
        data: [makeStation({ city: "Bengaluru", state: "Karnataka", station: "Hebbal", aqi: 74, updated: "18-12-2026 09:00:00" })],
      });
    };

    const res = await request(app).get(
      "/api/v1/aqi/compare?cities=mumbai:MH,delhi:DL,jaipur:RJ,bengaluru:KA"
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.data.cities.length, 4);
    assert.equal(res.body.data.mixedScales, false);
    assert.equal(res.body.data.timestampSpreadHours, 5);
    assert.ok(
      res.body.data.caveats.some((c) => c.includes("5 hours")),
      "Should warn when observation timestamps differ by >2 hours"
    );

    const mixedRes = await request(app).get("/api/v1/aqi/compare?cities=mumbai:MH,panaji:GA");
    assert.equal(mixedRes.status, 200);
    assert.equal(mixedRes.body.data.mixedScales, true);
    assert.ok(mixedRes.body.data.scalesPresent.includes("CPCB_NAQI_0_500"));
    assert.ok(mixedRes.body.data.scalesPresent.includes("US_EPA_AQI_0_500"));
    assert.ok(mixedRes.body.data.caveats.some((c) => c.includes("Mixed methodology warning")));
  });

  it("grounds Civic Sense AI retrieval in live AQI endpoints for city, comparison, overview, and CAMS model queries", async () => {
    globalThis.fetch = async (url) => {
      const s = String(url);
      if (s.includes("open-meteo.com")) {
        return mockProviderResponse({
          current: { time: "2026-12-18T07:30", us_aqi: 148, european_aqi: 54, pm2_5: 44.1, pm10: 48.2 },
        });
      }
      const u = new URL(s);
      const q = u.searchParams.get("city");
      if (!q) {
        return mockProviderResponse({
          data: [
            makeStation({ city: "Delhi", state: "Delhi", station: "Anand Vihar", aqi: 312 }),
            makeStation({ city: "Bengaluru", state: "Karnataka", station: "Peenya", aqi: 68 }),
          ],
          meta: {},
        });
      }
      if (q === "Delhi") {
        return mockProviderResponse({
          data: [makeStation({ city: "Delhi", state: "Delhi", station: "Anand Vihar", aqi: 312 })],
          meta: {},
        });
      }
      return mockProviderResponse({
        data: [makeStation({ city: q, state: "Maharashtra", station: "Colaba", aqi: 112 })],
        meta: {},
      });
    };

    const singleCtx = await retrieveCiviqContext("What is the AQI in Mumbai right now?");
    assert.equal(singleCtx.usedLocalData, true);
    assert.ok(singleCtx.summaryText.includes("[LIVE AQI OBSERVATION] Mumbai, Maharashtra"));
    assert.ok(singleCtx.summaryText.includes("AQI: 112"));
    assert.ok(singleCtx.relatedPages.some((p) => p.route === "/aqi"));

    const camsCtx = await retrieveCiviqContext("What is the AQI in Panaji right now?");
    assert.equal(camsCtx.usedLocalData, true);
    assert.ok(camsCtx.summaryText.includes("US EPA AQI (0–500)"));
    assert.ok(camsCtx.summaryText.includes("Open-Meteo Copernicus CAMS Atmospheric Model"));

    const compareCtx = await retrieveCiviqContext("Compare Mumbai and Delhi air quality");
    assert.equal(compareCtx.usedLocalData, true);
    assert.ok(compareCtx.summaryText.includes("[AQI COMPARISON] Mumbai"));
    assert.ok(compareCtx.summaryText.includes("[AQI COMPARISON] Delhi"));

    const overviewCtx = await retrieveCiviqContext("Which cities have poor air quality in India?");
    assert.equal(overviewCtx.usedLocalData, true);
    assert.ok(overviewCtx.summaryText.includes("[NATIONAL AQI OVERVIEW]"));
    assert.ok(overviewCtx.summaryText.includes("Delhi (Delhi): 312"));
  });
});

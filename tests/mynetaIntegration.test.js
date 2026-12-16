import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = process.env.PORT || "5000";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/civiq_test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
process.env.API_PREFIX = process.env.API_PREFIX || "/api/v1";

const { default: app } = await import("../src/app.js");
const { resetMyNetaCache } = await import("../src/integrations/myneta/myneta.service.js");

const originalFetch = globalThis.fetch;

function mockJsonResponse(body, status = 200, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[String(k).toLowerCase()] || null },
    text: async () => JSON.stringify(body),
  };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetMyNetaCache();
});

describe("CIVIQ External Integration — MyNeta MPs & All-India MLAs", () => {
  it("normalizes 2024 Lok Sabha MPs, preserves null assets, deduplicates, and supports search/filters/pagination + profile lookup", async () => {
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls += 1;
      assert.ok(String(url).endsWith("/mps/2024"));
      return mockJsonResponse({
        count: 4,
        mps: [
          {
            state_or_ut: "Maharashtra",
            name: "Supriya Sule",
            constituency: "BARAMATI",
            party: "NCP(SP)",
            criminal_cases: 0,
            education: "Graduate",
            assets: null,
          },
          {
            state_or_ut: "Maharashtra",
            name: "Supriya Sule",
            constituency: "BARAMATI",
            party: "NCP(SP)",
            criminal_cases: 0,
            education: "Graduate",
            assets: null,
          },
          {
            state_or_ut: "Kerala",
            name: "Shashi Tharoor",
            constituency: "THIRUVANANTHAPURAM",
            party: "INC",
            criminal_cases: 3,
            education: "Doctorate",
            assets: null,
          },
          {
            state_or_ut: "Andaman And Nicobar Islands",
            name: "Bishnu Pada Ray",
            constituency: "ANDAMAN AND NICOBAR ISLANDS",
            party: "BJP",
            criminal_cases: 0,
            education: null,
            assets: null,
          },
        ],
      });
    };

    const res = await request(app).get(
      "/api/v1/politics/lok-sabha/mps?state=Maharashtra&party=NCP(SP)&search=Supriya&page=1&limit=10"
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(calls, 1);
    assert.equal(res.body.data.items.length, 1);
    assert.equal(res.body.data.pagination.total, 1);

    const mp = res.body.data.items[0];
    assert.equal(mp.personType, "MP");
    assert.equal(mp.electionYear, 2024);
    assert.equal(mp.declaredCriminalCases, 0);
    assert.equal(mp.declaredAssetsInr, null);
    assert.equal(mp.affidavitDisclaimer, "Declared in election affidavit; not a conviction.");
    assert.equal(res.body.data.attribution.providerName, "nish.space");

    // Second request uses cache; lookup missing education stays null
    const allRes = await request(app).get("/api/v1/politics/lok-sabha/mps?page=1&limit=2");
    assert.equal(allRes.status, 200);
    assert.equal(calls, 1);
    assert.equal(allRes.body.data.items.length, 2);
    assert.equal(allRes.body.data.meta.cacheHit, true);

    // Individual profile lookup by slug
    const profileRes = await request(app).get(`/api/v1/politics/lok-sabha/mps/${mp.slug}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.mp.name, "Supriya Sule");

    const missingProfile = await request(app).get("/api/v1/politics/lok-sabha/mps/nonexistent-mp-slug");
    assert.equal(missingProfile.status, 404);
  });

  it("normalizes all-India MLAs from /mlas, supports state filtering, handles missing fields, and resolves single MLA profile", async () => {
    globalThis.fetch = async (url) => {
      assert.ok(String(url).endsWith("/mlas"));
      return mockJsonResponse({
        count: 3,
        mlas: [
          {
            state: "Maharashtra",
            name: "Govardhan Sharma",
            constituency: "AAKOLA WEST",
            party: "BJP",
            criminal_cases: 1,
            education: "Graduate",
            assets: 20277339,
          },
          {
            state: "Andhra Pradesh",
            name: "Satyanarayana Pithani",
            constituency: "ACHANTA",
            party: "TDP",
            criminal_cases: 0,
            education: "Graduate",
            assets: 48092495,
          },
          {
            state: "Kerala",
            name: "Missing Asset MLA",
            constituency: "TEST SEAT",
            party: null,
            criminal_cases: undefined,
            education: "",
            assets: null,
          },
        ],
      });
    };

    const allRes = await request(app).get("/api/v1/politics/mlas");
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.data.items.length, 3);
    assert.deepEqual(allRes.body.data.filters.states, ["Andhra Pradesh", "Kerala", "Maharashtra"]);

    const stateRes = await request(app).get("/api/v1/politics/mlas?state=Andhra%20Pradesh");
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.body.data.items.length, 1);
    assert.equal(stateRes.body.data.items[0].stateOrUt, "Andhra Pradesh");

    const listRes = await request(app).get("/api/v1/politics/mlas?search=Govardhan");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.items.length, 1);
    const mla = listRes.body.data.items[0];
    assert.equal(mla.stateOrUt, "Maharashtra");
    assert.equal(mla.personType, "MLA");
    assert.equal(mla.declaredAssetsInr, 20277339);
    assert.equal(mla.declaredCriminalCases, 1);

    const profileRes = await request(app).get(`/api/v1/politics/mlas/${mla.slug}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.mla.name, "Govardhan Sharma");

    // Legacy Maharashtra alias continues scoping to Maharashtra
    const legacyRes = await request(app).get("/api/v1/politics/maharashtra/mlas");
    assert.equal(legacyRes.status, 200);
    assert.equal(legacyRes.body.data.items.length, 1);
    assert.equal(legacyRes.body.data.items[0].stateOrUt, "Maharashtra");

    const missingRes = await request(app).get("/api/v1/politics/mlas?party=NONEXISTENT");
    assert.equal(missingRes.status, 200);
    assert.equal(missingRes.body.data.items.length, 0);

    const missingFieldsRes = await request(app).get("/api/v1/politics/mlas?search=Missing");
    assert.equal(missingFieldsRes.body.data.items[0].declaredAssetsInr, null);
    assert.equal(missingFieldsRes.body.data.items[0].declaredCriminalCases, null);
    assert.equal(missingFieldsRes.body.data.items[0].education, null);
  });

  it("handles empty MP/MLA arrays cleanly", async () => {
    globalThis.fetch = async () => mockJsonResponse({ count: 0, mps: [] });
    const res = await request(app).get("/api/v1/politics/lok-sabha/mps");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.items, []);
    assert.equal(res.body.data.pagination.total, 0);
  });

  it("rejects malformed JSON with HTTP 502", async () => {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => "<html>upstream broken</html>",
    });

    const res = await request(app).get("/api/v1/politics/lok-sabha/mps");
    assert.equal(res.status, 502);
    assert.equal(res.body.success, false);
  });

  it("handles provider timeout with HTTP 504", async () => {
    globalThis.fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };

    const res = await request(app).get("/api/v1/politics/lok-sabha/mps");
    assert.equal(res.status, 504);
    assert.equal(res.body.success, false);
  });

  it("handles upstream 429 rate limit with HTTP 429", async () => {
    globalThis.fetch = async () => mockJsonResponse({ error: "rate limited" }, 429, { "retry-after": "30" });
    const res = await request(app).get("/api/v1/politics/mlas");
    assert.equal(res.status, 429);
    assert.equal(res.body.success, false);
  });

  it("serves stale cache fallback with isStale metadata when upstream fails after TTL expires", async () => {
    const origNow = Date.now;
    let fakeTime = 1_700_000_000_000;
    Date.now = () => fakeTime;

    try {
      globalThis.fetch = async () =>
        mockJsonResponse({
          count: 1,
          mps: [
            {
              state_or_ut: "Maharashtra",
              name: "Cached MP Record",
              constituency: "PUNE",
              party: "IND",
              criminal_cases: 0,
              education: "Graduate",
              assets: null,
            },
          ],
        });

      const warmRes = await request(app).get("/api/v1/politics/lok-sabha/mps");
      assert.equal(warmRes.status, 200);
      assert.equal(warmRes.body.data.meta.isStale, false);

      fakeTime += 2 * 3600 * 1000;
      globalThis.fetch = async () => mockJsonResponse({ error: "unavailable" }, 503);

      const staleRes = await request(app).get("/api/v1/politics/lok-sabha/mps");
      assert.equal(staleRes.status, 200);
      assert.equal(staleRes.body.data.meta.isStale, true);
      assert.equal(staleRes.body.data.items[0].name, "Cached MP Record");
    } finally {
      Date.now = origNow;
    }
  });

  it("rejects unknown query params, arbitrary URLs, invalid slugs, and invalid pagination with HTTP 400", async () => {
    const unknownRes = await request(app).get("/api/v1/politics/lok-sabha/mps?unknown=1");
    assert.equal(unknownRes.status, 400);

    const urlInjection = await request(app).get("/api/v1/politics/lok-sabha/mps?state=https://evil.test/api");
    assert.equal(urlInjection.status, 400);

    const badLimit = await request(app).get("/api/v1/politics/mlas?limit=999");
    assert.equal(badLimit.status, 400);

    const badSlug = await request(app).get("/api/v1/politics/lok-sabha/mps/INVALID_SLUG!");
    assert.equal(badSlug.status, 400);
  });

  it("normalizes Chattisgarh and Jammu And Kashmir display labels while preserving original metadata, slug, and dual-spelling filters", async () => {
    globalThis.fetch = async () =>
      mockJsonResponse({
        count: 2,
        mlas: [
          {
            state: "Chattisgarh",
            name: "Dhanendra Sahu",
            constituency: "ABHANPUR",
            party: "INC",
            criminal_cases: 0,
            education: "Graduate",
            assets: 12000000,
          },
          {
            state: "Jammu And Kashmir",
            name: "Rajeev Sharma",
            constituency: "AKHNOOR",
            party: "BJP",
            criminal_cases: 0,
            education: "Post Graduate",
            assets: 8500000,
          },
        ],
      });

    const allRes = await request(app).get("/api/v1/politics/mlas");
    assert.equal(allRes.status, 200);
    assert.deepEqual(allRes.body.data.filters.states, ["Chhattisgarh", "Jammu and Kashmir"]);

    const [cgMla, jkMla] = allRes.body.data.items;
    assert.equal(cgMla.stateOrUt, "Chhattisgarh");
    assert.equal(cgMla.originalFields.state, "Chattisgarh");
    assert.equal(cgMla.slug, "mla-chattisgarh-abhanpur-dhanendra-sahu");

    assert.equal(jkMla.stateOrUt, "Jammu and Kashmir");
    assert.equal(jkMla.originalFields.state, "Jammu And Kashmir");
    assert.equal(jkMla.slug, "mla-jammu-and-kashmir-akhnoor-rajeev-sharma");

    const cgOfficialFilter = await request(app).get("/api/v1/politics/mlas?state=Chhattisgarh");
    const cgRawFilter = await request(app).get("/api/v1/politics/mlas?state=Chattisgarh");
    assert.equal(cgOfficialFilter.status, 200);
    assert.equal(cgRawFilter.status, 200);
    assert.equal(cgOfficialFilter.body.data.pagination.total, 1);
    assert.equal(cgRawFilter.body.data.pagination.total, 1);
    assert.equal(cgOfficialFilter.body.data.items[0].slug, cgRawFilter.body.data.items[0].slug);

    const cgOfficialSearch = await request(app).get("/api/v1/politics/mlas?search=Chhattisgarh");
    const cgRawSearch = await request(app).get("/api/v1/politics/mlas?search=Chattisgarh");
    assert.equal(cgOfficialSearch.body.data.pagination.total, 1);
    assert.equal(cgRawSearch.body.data.pagination.total, 1);

    const jkOfficialFilter = await request(app).get("/api/v1/politics/mlas?state=Jammu%20and%20Kashmir");
    const jkRawFilter = await request(app).get("/api/v1/politics/mlas?state=Jammu%20And%20Kashmir");
    assert.equal(jkOfficialFilter.body.data.pagination.total, 1);
    assert.equal(jkRawFilter.body.data.pagination.total, 1);

    const profileRes = await request(app).get(`/api/v1/politics/mlas/${cgMla.slug}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.mla.stateOrUt, "Chhattisgarh");
    assert.equal(profileRes.body.data.mla.originalFields.state, "Chattisgarh");
  });
});

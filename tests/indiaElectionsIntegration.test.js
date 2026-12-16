import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = process.env.PORT || "5000";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/civiq_test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
process.env.API_PREFIX = process.env.API_PREFIX || "/api/v1";

const { default: app } = await import("../src/app.js");
const { resetIndiaElectionsCache } = await import(
  "../src/integrations/indiaElections/indiaElections.service.js"
);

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
  resetIndiaElectionsCache();
});

describe("CIVIQ External Integration — India Elections MPLADS APIs", () => {
  it("normalizes MPLADS works, preserves CC BY 4.0 attribution & null values, and deduplicates duplicates", async () => {
    let capturedUrl = "";
    globalThis.fetch = async (url) => {
      capturedUrl = String(url);
      return mockJsonResponse({
        success: true,
        data: [
          {
            id: "w-1",
            work_id: "WS/1/2025",
            work_category: "Roads",
            work_description: "Village Approach Road Repair",
            state_name: "Maharashtra",
            constituency: "BARAMATI",
            mp_name: "Supriya Sule",
            completed_date: "2026-08-01",
            amount_disbursed: null,
            work_status: "Completed",
            house: "Lok Sabha",
            session: 18,
            page_url: "https://indiaelections.org/mplads",
          },
          {
            id: "w-1",
            work_id: "WS/1/2025",
            work_category: "Roads",
            work_description: "Duplicate Work Entry",
            state_name: "Maharashtra",
            constituency: "BARAMATI",
            mp_name: "Supriya Sule",
            amount_disbursed: 500000,
            work_status: "Completed",
            house: "Lok Sabha",
            session: 18,
            page_url: "https://indiaelections.org/mplads",
          },
        ],
        pagination: { total: 1, limit: 10, offset: 0, count: 1, status: "completed" },
        attribution: {
          source: "India Elections",
          url: "https://indiaelections.org",
          license: "CC-BY-4.0",
          citation_required: "Attribute India Elections",
        },
        timestamp: "2026-12-16T06:00:00Z",
      });
    };

    const res = await request(app).get(
      "/api/v1/politics/mplads/works?status=completed&state=Maharashtra&category=Roads&search=Road&limit=10&offset=0"
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(capturedUrl.includes("status=completed"));
    assert.ok(capturedUrl.includes("state=Maharashtra"));
    assert.equal(res.body.data.items.length, 1);
    assert.equal(res.body.data.items[0].amountDisbursed, null);
    assert.equal(res.body.data.attribution.license, "CC-BY-4.0");
    assert.equal(res.body.data.attribution.url, "https://indiaelections.org");
    assert.ok(res.body.data.pageSummary.scopeNote.includes("not a national total"));
  });

  it("normalizes MPLADS MP summary, forwards sort/house/session filters, and deduplicates concurrent identical requests", async () => {
    let fetchCount = 0;
    globalThis.fetch = async (url) => {
      fetchCount += 1;
      assert.ok(String(url).includes("sort=expenditure_desc"));
      assert.ok(String(url).includes("house=Lok+Sabha"));
      assert.ok(String(url).includes("session=18"));
      await new Promise((r) => setTimeout(r, 25));
      return mockJsonResponse({
        success: true,
        data: [
          {
            id: "mp-1",
            mp_name: "Test MP",
            slug: "test-mp",
            house: "Lok Sabha",
            session: 18,
            state_name: "Maharashtra",
            constituency: "PUNE",
            allocated_amount: 147000000,
            total_expenditure: 50000000,
            utilization_percentage: 34.01,
            completed_works_count: 5,
            recommended_works_count: 20,
            completion_rate: 25,
            pending_works: 15,
            unspent_amount: 97000000,
            updated_at: "2026-08-14T22:01:50Z",
            page_url: "https://indiaelections.org/mplads/mp/test-mp",
          },
        ],
        pagination: { total: 49, limit: 25, offset: 0, count: 1 },
        attribution: { source: "India Elections", url: "https://indiaelections.org", license: "CC-BY-4.0" },
        timestamp: "2026-12-16T06:00:00Z",
      });
    };

    const [r1, r2] = await Promise.all([
      request(app).get(
        "/api/v1/politics/mplads/mps?state=Maharashtra&house=Lok%20Sabha&session=18&sort=expenditure_desc"
      ),
      request(app).get(
        "/api/v1/politics/mplads/mps?state=Maharashtra&house=Lok%20Sabha&session=18&sort=expenditure_desc"
      ),
    ]);

    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(fetchCount, 1);
    assert.equal(r1.body.data.items[0].allocatedAmount, 147000000);
    assert.equal(r1.body.data.items[0].pageUrl, "https://indiaelections.org/mplads/mp/test-mp");
    assert.equal(r1.body.data.pageSummary.pageAllocatedAmountSum, 147000000);
  });

  it("handles empty MPLADS arrays cleanly", async () => {
    globalThis.fetch = async () =>
      mockJsonResponse({
        success: true,
        data: [],
        pagination: { total: 0, limit: 25, offset: 0, count: 0 },
        attribution: { source: "India Elections", url: "https://indiaelections.org", license: "CC-BY-4.0" },
      });

    const res = await request(app).get("/api/v1/politics/mplads/mps?state=Goa");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.items, []);
    assert.equal(res.body.data.pageSummary.pageAllocatedAmountSum, null);
  });

  it("enforces internal upstream rate-limit margin and propagates 429 properly", async () => {
    globalThis.fetch = async () =>
      mockJsonResponse({ error: "rate limit" }, 429, { "retry-after": "60" });

    const res = await request(app).get("/api/v1/politics/mplads/works");
    assert.equal(res.status, 429);
    assert.equal(res.body.success, false);

    // Exhaust internal 45-req/min safety guard using distinct uncached queries
    resetIndiaElectionsCache();
    globalThis.fetch = async () =>
      mockJsonResponse({
        success: true,
        data: [],
        pagination: { total: 0, limit: 25, offset: 0, count: 0 },
      });

    for (let i = 0; i < 45; i += 1) {
      const ok = await request(app).get(`/api/v1/politics/mplads/works?offset=${i}`);
      assert.equal(ok.status, 200);
    }
    const blocked = await request(app).get("/api/v1/politics/mplads/works?offset=99");
    assert.equal(blocked.status, 429);
    assert.ok(blocked.body.message.includes("rate-limit safety threshold"));
  });

  it("handles provider timeout with HTTP 504", async () => {
    globalThis.fetch = async () => {
      const err = new Error("Timeout");
      err.name = "AbortError";
      throw err;
    };

    const res = await request(app).get("/api/v1/politics/mplads/mps");
    assert.equal(res.status, 504);
    assert.equal(res.body.success, false);
  });

  it("serves stale cache fallback with isStale metadata when upstream fails after TTL expires", async () => {
    const origNow = Date.now;
    let fakeTime = 1_700_000_000_000;
    Date.now = () => fakeTime;

    try {
      globalThis.fetch = async () =>
        mockJsonResponse({
          success: true,
          data: [
            {
              id: "mp-stale-1",
              mp_name: "Stale Fallback MP",
              slug: "stale-fallback-mp",
              state_name: "Maharashtra",
              constituency: "NAGPUR",
              allocated_amount: 1000,
              total_expenditure: 500,
              utilization_percentage: 50,
              page_url: "https://indiaelections.org/mplads/mp/stale",
            },
          ],
          pagination: { total: 1, limit: 25, offset: 0, count: 1 },
          attribution: { source: "India Elections", url: "https://indiaelections.org", license: "CC-BY-4.0" },
        });

      const warmRes = await request(app).get("/api/v1/politics/mplads/mps?state=Maharashtra");
      assert.equal(warmRes.status, 200);
      assert.equal(warmRes.body.data.meta.isStale, false);

      // Advance 2 hours (past 1h fresh TTL, within 24h stale window)
      fakeTime += 2 * 3600 * 1000;
      globalThis.fetch = async () => mockJsonResponse({ error: "down" }, 503);

      const staleRes = await request(app).get("/api/v1/politics/mplads/mps?state=Maharashtra");
      assert.equal(staleRes.status, 200);
      assert.equal(staleRes.body.data.meta.isStale, true);
      assert.equal(staleRes.body.data.items[0].mpName, "Stale Fallback MP");
    } finally {
      Date.now = origNow;
    }
  });

  it("rejects unsupported query parameters, invalid enums, and external URL injections with HTTP 400", async () => {
    const badStatus = await request(app).get("/api/v1/politics/mplads/works?status=unknown");
    assert.equal(badStatus.status, 400);

    const badSort = await request(app).get("/api/v1/politics/mplads/mps?sort=invalid_sort");
    assert.equal(badSort.status, 400);

    const badHouse = await request(app).get("/api/v1/politics/mplads/mps?house=Senate");
    assert.equal(badHouse.status, 400);

    const unknownKey = await request(app).get("/api/v1/politics/mplads/works?targetUrl=https://evil.com");
    assert.equal(unknownKey.status, 400);

    const badLimit = await request(app).get("/api/v1/politics/mplads/works?limit=250");
    assert.equal(badLimit.status, 400);
  });
});

import { describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
const { pickIndiaSeries } = await import("../src/integrations/imf/imf.service.js");

describe("IMF DataMapper India series", () => {
  it("keeps India 1980..current year, sorted, drops projections and bad values", () => {
    const raw = { values: { NGDPD: { IND: { 2027: 4521, 2026: 4060, 1979: 1, 2025: 3909, 2024: "x" }, PAK: { 2025: 1 } } } };
    assert.deepEqual(pickIndiaSeries(raw, "NGDPD", 2026), [
      { year: 2025, value: 3909 },
      { year: 2026, value: 4060 },
    ]);
  });
  it("returns empty for missing data", () => {
    assert.deepEqual(pickIndiaSeries({}, "NGDPD"), []);
  });
});

describe("IMF country ranking", () => {
  it("ranks India among countries only, ignoring aggregates", async () => {
    const { rankCountries } = await import("../src/integrations/imf/imf.service.js");
    const raw = { values: { NGDPD: { USA: { 2026: 30 }, IND: { 2026: 4 }, JPN: { 2026: 4.2 }, WEOWORLD: { 2026: 110 }, EURO: { 2026: 16 } } } };
    const labels = { USA: { label: "United States" }, IND: { label: "India" }, JPN: { label: "Japan" } };
    const r = rankCountries(raw, "NGDPD", 2026, labels);
    assert.equal(r.rank, 3);
    assert.equal(r.total, 3);
    assert.equal(r.top[0].country, "United States");
  });
});

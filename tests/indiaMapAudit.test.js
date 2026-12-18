import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import StateProfile from "../src/models/StateProfile.js";
import { VERIFIED_STATES_CATALOG } from "../src/data/verifiedStatesCatalog.js";
import { seedVerifiedStatesCatalog } from "../src/services/verifiedMapService.js";

const TEST_DB_URI = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017/civiq_test_india_map_audit";

const METRIC_FIELDS = [
  "populationCensus2011",
  "populationProjection2026",
  "healthcareNitiRound4",
  "healthcareImrSrs2021",
  "healthcareMmr",
  "healthcareInstitutionalBirths",
  "healthcareImmunization",
  "economyGsdp2023_24",
  "literacyPlfs2023_24",
];

describe("CIVIQ India Map Audit — 36 Jurisdictions, Governance, Population & Healthcare Integrity", () => {
  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await StateProfile.deleteMany({});
    await seedVerifiedStatesCatalog();
  });

  after(async () => {
    await StateProfile.deleteMany({});
    await mongoose.disconnect();
  });

  it("contains exactly 28 States, 8 Union Territories, 543 Lok Sabha seats, and zero duplicates", () => {
    const states = VERIFIED_STATES_CATALOG.filter((j) => j.jurisdictionType === "STATE");
    const uts = VERIFIED_STATES_CATALOG.filter((j) => j.jurisdictionType === "UNION_TERRITORY");
    assert.equal(states.length, 28);
    assert.equal(uts.length, 8);
    assert.equal(VERIFIED_STATES_CATALOG.length, 36);

    const ids = new Set(VERIFIED_STATES_CATALOG.map((j) => j.stateId));
    const slugs = new Set(VERIFIED_STATES_CATALOG.map((j) => j.slug));
    const names = new Set(VERIFIED_STATES_CATALOG.map((j) => j.stateName));
    assert.equal(ids.size, 36);
    assert.equal(slugs.size, 36);
    assert.equal(names.size, 36);

    const totalLs = VERIFIED_STATES_CATALOG.reduce((sum, j) => sum + j.lokSabhaSeats, 0);
    assert.equal(totalLs, 543);
  });

  it("separates elected Chief Ministers from non-legislative UTs accurately", () => {
    const noAssemblyUts = new Set(["AN", "CH", "DN", "LA", "LD"]);
    const electedUts = new Set(["DL", "JK", "PY"]);

    for (const j of VERIFIED_STATES_CATALOG) {
      assert.ok(j.governance.executiveHeadName, `Missing executive head for ${j.stateId}`);
      assert.ok(j.governance.sourceUrl.startsWith("https://"), `Missing governance sourceUrl for ${j.stateId}`);

      if (j.jurisdictionType === "STATE" || electedUts.has(j.stateId)) {
        assert.equal(j.hasLegislature, true, `${j.stateId} should have legislature`);
        assert.equal(j.governance.cmStatus, "IN_OFFICE");
        assert.ok(j.governance.chiefMinister && !j.governance.chiefMinister.includes("UT Admin"));
      } else {
        assert.ok(noAssemblyUts.has(j.stateId), `Unexpected UT without assembly: ${j.stateId}`);
        assert.equal(j.hasLegislature, false);
        assert.equal(j.governance.chiefMinister, null);
        assert.equal(j.governance.cmStatus, "NO_LEGISLATIVE_ASSEMBLY");
        assert.equal(j.assemblySeats, null);
      }
    }
  });

  it("strictly distinguishes Census 2011 from 2026 Projections, avoids fabricated scores/zeros, and cites sources", () => {
    for (const j of VERIFIED_STATES_CATALOG) {
      assert.equal(j.populationCensus2011.dataType, "CENSUS");
      assert.equal(j.populationCensus2011.dataYear, "2011");
      assert.equal(j.populationCensus2011.status, "HISTORICAL");

      assert.equal(j.populationProjection2026.dataType, "PROJECTION");
      assert.equal(j.populationProjection2026.dataYear, "2026");
      assert.equal(j.populationProjection2026.status, "ESTIMATE");

      assert.equal("crimeRate" in j, false);
      assert.equal("healthIndex" in j, false);
      assert.equal("eduIndex" in j, false);
      assert.equal("developmentScore" in j, false);

      if (["WB", "LA"].includes(j.stateId)) {
        assert.equal(j.healthcareNitiRound4.value, null);
        assert.equal(j.healthcareNitiRound4.status, "UNAVAILABLE");
        assert.equal(j.healthcareNitiRound4.displayValue, "Verified data currently unavailable.");
      } else {
        assert.equal(j.healthcareNitiRound4.status, "HISTORICAL");
        assert.ok(j.healthcareNitiRound4.peerGroup);
      }

      if (["DN", "LD"].includes(j.stateId)) {
        assert.equal(j.economyGsdp2023_24.value, null);
        assert.equal(j.economyGsdp2023_24.status, "UNAVAILABLE");
      }

      for (const field of METRIC_FIELDS) {
        const m = j[field];
        assert.ok(m.sourceName, `Missing sourceName on ${j.stateId}.${field}`);
        assert.ok(m.sourceUrl.startsWith("https://"), `Missing sourceUrl on ${j.stateId}.${field}`);
        assert.ok(m.dataYear, `Missing dataYear on ${j.stateId}.${field}`);
      }
    }
  });

  it("serves all 36 seeded MongoDB jurisdictions via GET /api/v1/map/verified and /:stateCode", async () => {
    const res = await request(app).get("/api/v1/map/verified");
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.storage, "mongodb");
    assert.equal(res.body.data.counts.states, 28);
    assert.equal(res.body.data.counts.unionTerritories, 8);
    assert.equal(res.body.data.counts.total, 36);
    assert.equal(res.body.data.counts.totalLokSabhaSeats, 543);

    const laRes = await request(app).get("/api/v1/map/verified/LA");
    assert.equal(laRes.statusCode, 200);
    assert.equal(laRes.body.data.jurisdiction.governance.chiefMinister, null);
    assert.equal(laRes.body.data.jurisdiction.governance.executiveHeadName, "Vinai Kumar Saxena");
    assert.equal(laRes.body.data.jurisdiction.healthcareNitiRound4.value, null);

    const brRes = await request(app).get("/api/v1/map/verified/BR");
    assert.equal(brRes.statusCode, 200);
    assert.equal(brRes.body.data.jurisdiction.governance.chiefMinister, "Samrat Choudhary");
    assert.ok(brRes.body.data.jurisdiction.historicalObservations.length >= 2);
  });
});

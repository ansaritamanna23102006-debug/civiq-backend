import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_ind_admin";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_ind_admin_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");
const { calculatePercentageChange, computeTrend, sortObservationsChronologically } = await import(
  "../src/utils/indicatorCalculations.js"
);

describe("CIVIQ Backend Phase 4 — Admin Indicator & Observation Management", () => {
  let adminUser;
  let regularUser;
  let adminToken;
  let userToken;
  let category;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      DataSource.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      DataSource.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Admin Stat",
      email: "adminstat@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    regularUser = await User.create({
      fullName: "Regular User",
      email: "userstat@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });

    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(regularUser);

    category = await IndicatorCategory.create({
      name: "Economy & GDP",
      slug: "economy-gdp",
      isActive: true,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      DataSource.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces auth, ADMIN RBAC, mass assignment protection, and duplicate slug checks", async () => {
    const noAuth = await request(app).post("/api/v1/admin/indicators").send({});
    assert.equal(noAuth.status, 401);

    const badJwt = await request(app)
      .get("/api/v1/admin/indicators")
      .set("Authorization", "Bearer invalid.token");
    assert.equal(badJwt.status, 401);

    const userForbidden = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        name: "Blocked Indicator",
        description: "Desc",
        category: category._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
      });
    assert.equal(userForbidden.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Mass Assign Indicator",
        description: "Desc",
        category: category._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
        verificationStatus: "VERIFIED",
        value: 99,
      });
    assert.equal(massAssign.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Fiscal Balance",
        slug: "test-fiscal-balance",
        description: "Test fixture fiscal indicator",
        category: category._id.toString(),
        unit: "% of GDP",
        dataType: "PERCENTAGE",
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.indicator.verificationStatus, "UNVERIFIED");
    assert.equal(created.body.data.indicator.value, null);

    const dupSlug = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Fiscal Balance Copy",
        slug: "test-fiscal-balance",
        description: "Desc",
        category: category._id.toString(),
        unit: "% of GDP",
        dataType: "PERCENTAGE",
      });
    assert.equal(dupSlug.status, 409);

    await assert.rejects(
      () =>
        IndicatorCategory.create({
          name: "Economy Dup",
          slug: "economy-gdp",
        }),
      (err) => err.code === 11000
    );
  });

  it("validates observations, prevents duplicates, tracks verifiedBy, and resets verification on edit", async () => {
    const indRes = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Primary Schools Count",
        slug: "test-primary-schools-count",
        description: "Count fixture",
        category: category._id.toString(),
        unit: "Schools",
        dataType: "COUNT",
      });
    const indId = indRes.body.data.indicator._id;

    // Negative COUNT rejected
    const negCount = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: -10,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Test Source",
        sourceUrl: "https://example.org/edu",
      });
    assert.equal(negCount.status, 400);

    // Impossible period rejected
    const badPeriod = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: 100,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-12-31",
        periodEnd: "2023-01-01",
        sourceName: "Test Source",
        sourceUrl: "https://example.org/edu",
      });
    assert.equal(badPeriod.status, 400);

    // Unsafe URL rejected
    const badUrl = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: 100,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Test Source",
        sourceUrl: "javascript:alert(1)",
      });
    assert.equal(badUrl.status, 400);

    // Create valid 2022 & 2023 observations
    const obs2022 = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: 500,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "2022",
        periodStart: "2022-01-01",
        periodEnd: "2022-12-31",
        sourceName: "Test Source",
        sourceUrl: "https://example.org/2022",
      });
    assert.equal(obs2022.status, 201);
    assert.equal(obs2022.body.data.observation.verificationStatus, "UNVERIFIED");

    // Duplicate reporting period blocked
    const dupPeriod = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: 510,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "2022",
        periodStart: "2022-01-01",
        periodEnd: "2022-12-31",
        sourceName: "Test Source",
        sourceUrl: "https://example.org/2022",
      });
    assert.equal(dupPeriod.status, 409);

    // Verify observation
    const obsId = obs2022.body.data.observation._id;
    const verified = await request(app)
      .patch(`/api/v1/admin/observations/${obsId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.data.observation.verificationStatus, "VERIFIED");
    assert.equal(verified.body.data.observation.verifiedBy.email, "adminstat@civiq.test");
    assert.ok(verified.body.data.observation.verifiedAt);

    // Add and verify newer 2023 observation -> snapshot moves to 2023
    const obs2023 = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        value: 550,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Test Source",
        sourceUrl: "https://example.org/2023",
      });
    assert.equal(obs2023.status, 201);
    const obs2023Id = obs2023.body.data.observation._id;

    await request(app)
      .patch(`/api/v1/admin/observations/${obs2023Id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    let indDoc = await Indicator.findById(indId).lean();
    assert.equal(indDoc.value, 550);
    assert.equal(indDoc.reportingYear, 2023);
    assert.equal(indDoc.trend, "INCREASING");

    // Disputing latest (2023) observation falls snapshot back to 2022
    await request(app)
      .patch(`/api/v1/admin/observations/${obs2023Id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "DISPUTED" });

    indDoc = await Indicator.findById(indId).lean();
    assert.equal(indDoc.value, 500);
    assert.equal(indDoc.reportingYear, 2022);
    assert.equal(indDoc.verificationStatus, "VERIFIED");
    assert.equal(indDoc.trend, "UNKNOWN");

    // Substantive edit on remaining verified (2022) resets to PENDING and clears snapshot safely
    const edited = await request(app)
      .patch(`/api/v1/admin/observations/${obsId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ value: 525, previousValue: 500 });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.observation.verificationStatus, "PENDING");
    assert.equal(edited.body.data.observation.verifiedAt, null);
    assert.equal(edited.body.data.observation.verifiedBy, null);
    assert.equal(edited.body.data.observation.changeValue, 25);
    assert.equal(edited.body.data.observation.changePercentage, 5);
    assert.equal(edited.body.data.observation.isCalculatedChange, true);

    indDoc = await Indicator.findById(indId).lean();
    assert.equal(indDoc.value, null);
    assert.equal(indDoc.verificationStatus, "UNVERIFIED");
    assert.equal(indDoc.sourceName, "");
    assert.equal(indDoc.verifiedBy, null);

    // Public API no longer sees indicator after no verified observations remain
    const publicCheck = await request(app).get("/api/v1/indicators/test-primary-schools-count");
    assert.equal(publicCheck.status, 404);
  });

  it("enforces unique_indicator_geo_period under concurrency and tests calculation edge cases", async () => {
    const indexes = await IndicatorObservation.collection.indexes();
    const uniqueIdx = indexes.find((idx) => idx.name === "unique_indicator_geo_period");
    assert.equal(uniqueIdx?.unique, true);

    const indRes = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Concurrent Observation Metric",
        slug: "test-concurrent-obs-metric",
        description: "Concurrency fixture",
        category: category._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
      });
    const indId = indRes.body.data.indicator._id;

    const payload = {
      value: 12.5,
      previousValue: 10,
      geographyLevel: "STATE",
      state: "Maharashtra",
      stateCode: "MH",
      reportingYear: 2024,
      periodType: "QUARTERLY",
      periodLabel: "Q1  2024",
      periodStart: "2024-01-01",
      periodEnd: "2024-03-31",
      sourceName: "Concurrent Fixture",
      sourceUrl: "https://example.org/concurrent",
    };

    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/v1/admin/indicators/${indId}/observations`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send(payload),
      request(app)
        .post(`/api/v1/admin/indicators/${indId}/observations`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send(payload),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    // Same period for different stateCode (KA) and different periodLabel (Q2 2024) succeed
    const kaRes = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, state: "Karnataka", stateCode: "KA" });
    assert.equal(kaRes.status, 201);

    const q2Res = await request(app)
      .post(`/api/v1/admin/indicators/${indId}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, periodLabel: "Q2 2024", periodStart: "2024-04-01", periodEnd: "2024-06-30" });
    assert.equal(q2Res.status, 201);

    // Calculation edge cases
    assert.equal(calculatePercentageChange(10, 0), null);
    assert.equal(calculatePercentageChange(null, 10), null);
    assert.equal(calculatePercentageChange(10, Number.NaN), null);
    assert.equal(calculatePercentageChange(10, 5, { currentUnit: "%", previousUnit: "INR" }), null);

    assert.equal(
      computeTrend([
        { value: 10, unit: "%", periodType: "ANNUAL", reportingYear: 2022 },
        { value: 12, unit: "%", periodType: "QUARTERLY", reportingYear: 2023 },
      ]).sufficientData,
      false
    );
    assert.equal(
      computeTrend([
        { value: 10, unit: "%", periodType: "ANNUAL", methodology: "M1", reportingYear: 2022 },
        { value: 12, unit: "%", periodType: "ANNUAL", methodology: "M2", reportingYear: 2023 },
      ]).sufficientData,
      false
    );

    const ordered = sortObservationsChronologically([
      { reportingYear: 2024, periodEnd: "2024-06-30" },
      { reportingYear: 2024, periodEnd: "2024-03-31" },
      { reportingYear: 2023, periodEnd: "2023-12-31" },
    ]);
    assert.deepEqual(
      ordered.map((o) => `${o.reportingYear}-${o.periodEnd}`),
      ["2023-2023-12-31", "2024-2024-03-31", "2024-2024-06-30"]
    );
  });

  it("protects referenced data sources from deletion and guards calculation edge cases", async () => {
    const dsRes = await request(app)
      .post("/api/v1/admin/data-sources")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "MoSPI Fixture",
        organization: "MoSPI",
        website: "https://www.mospi.gov.in",
        sourceType: "GOVERNMENT",
      });
    assert.equal(dsRes.status, 201);
    const dsId = dsRes.body.data.dataSource._id;

    const indRes = await request(app)
      .post("/api/v1/admin/indicators")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Source Ref Indicator",
        slug: "test-source-ref",
        description: "Desc",
        category: category._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
      });

    await request(app)
      .post(`/api/v1/admin/indicators/${indRes.body.data.indicator._id}/observations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        dataSource: dsId,
        value: 5.5,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "MoSPI Fixture",
        sourceUrl: "https://www.mospi.gov.in",
      });

    const delBlocked = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delBlocked.status, 409);

    assert.equal(calculatePercentageChange(10, 0), null);
    assert.equal(
      calculatePercentageChange(10, 5, { currentUnit: "%", previousUnit: "INR" }),
      null
    );
    assert.equal(computeTrend([{ value: 10, unit: "%", periodType: "ANNUAL" }]).sufficientData, false);
  });
});

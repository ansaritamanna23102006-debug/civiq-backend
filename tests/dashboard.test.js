import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_dash";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_dashboard_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { seedDataSources, seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createIndicator, createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);

describe("CIVIQ Backend Phase 4 — Public India Dashboard APIs", () => {
  let adminUser;
  let categories;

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
      fullName: "Dashboard Admin",
      email: "dashadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    categories = await seedIndicatorCategories();
    await seedDataSources();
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

  it("seeds 12 categories idempotently and excludes inactive categories", async () => {
    const again = await seedIndicatorCategories();
    assert.equal(again.length, 12);

    await IndicatorCategory.create({
      name: "Hidden Inactive Domain",
      slug: "hidden-inactive-domain",
      isActive: false,
    });

    const catRes = await request(app).get("/api/v1/dashboard/categories");
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.data.categories.length, 12);
    assert.ok(!catRes.body.data.categories.some((c) => c.slug === "hidden-inactive-domain"));
  });

  it("returns honest empty availability when no verified observations exist", async () => {
    const overview = await request(app).get("/api/v1/dashboard/overview");
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.dataAvailable, false);
    assert.equal(overview.body.data.featuredIndicators.length, 0);
    assert.equal(overview.body.data.latestObservations.length, 0);
  });

  it("returns verified highlights, trends (>=2 obs), recent updates, and real states only", async () => {
    const eduCat = categories.find((c) => c.slug === "education");
    const econCat = categories.find((c) => c.slug === "economy-gdp");

    const multiObsInd = await createIndicator(
      {
        name: "Test Verified Multi-Period Metric",
        slug: "test-verified-multi-period",
        description: "Test fixture metric with two verified annual observations.",
        category: eduCat._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
        isFeatured: true,
      },
      adminUser._id
    );

    const obs2022 = await createObservation(
      multiObsInd._id,
      {
        value: 74.0,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "2022",
        periodStart: "2022-01-01",
        periodEnd: "2022-12-31",
        sourceName: "Test Fixture Source",
        sourceUrl: "https://example.org/source-2022",
      },
      adminUser._id
    );
    await verifyObservation(obs2022._id, "VERIFIED", adminUser._id);

    const obs2023 = await createObservation(
      multiObsInd._id,
      {
        value: 76.5,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Test Fixture Source",
        sourceUrl: "https://example.org/source-2023",
      },
      adminUser._id
    );
    await verifyObservation(obs2023._id, "VERIFIED", adminUser._id);

    const singleObsInd = await createIndicator(
      {
        name: "Test Single-Period Metric",
        slug: "test-single-period-metric",
        description: "Test fixture with one verified observation (no trend inferred).",
        category: econCat._id.toString(),
        unit: "INR Crore",
        dataType: "CURRENCY",
        isFeatured: false,
      },
      adminUser._id
    );

    const singleObs = await createObservation(
      singleObsInd._id,
      {
        value: 1000,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "Test Fixture Source",
        sourceUrl: "https://example.org/single",
      },
      adminUser._id
    );
    await verifyObservation(singleObs._id, "VERIFIED", adminUser._id);

    // Unverified observation should never appear in public endpoints
    await createObservation(
      singleObsInd._id,
      {
        value: 9999,
        geographyLevel: "STATE",
        state: "Maharashtra",
        stateCode: "MH",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "Unverified Source",
        sourceUrl: "https://example.org/unverified",
      },
      adminUser._id
    );

    // Verified state observation
    const mhVerified = await createObservation(
      multiObsInd._id,
      {
        value: 82.3,
        geographyLevel: "STATE",
        state: "Maharashtra",
        stateCode: "MH",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Test Fixture State Source",
        sourceUrl: "https://example.org/mh",
      },
      adminUser._id
    );
    await verifyObservation(mhVerified._id, "VERIFIED", adminUser._id);

    const overview = await request(app).get("/api/v1/dashboard/overview");
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.dataAvailable, true);
    assert.equal(overview.body.data.featuredIndicators.length, 1);
    assert.equal(overview.body.data.featuredIndicators[0].verifiedBy, undefined);

    const summary = await request(app).get("/api/v1/dashboard/summary");
    assert.equal(summary.status, 200);
    assert.equal(summary.body.data.totalVerifiedIndicators, 2);

    const highlights = await request(app).get("/api/v1/dashboard/highlights");
    assert.equal(highlights.status, 200);
    assert.equal(highlights.body.data.highlights.length, 1);

    const trends = await request(app).get("/api/v1/dashboard/trends");
    assert.equal(trends.status, 200);
    assert.equal(trends.body.data.trends.length, 1);
    assert.equal(trends.body.data.trends[0].indicator.slug, "test-verified-multi-period");
    assert.equal(trends.body.data.trends[0].trend.trend, "INCREASING");

    const updates = await request(app).get("/api/v1/dashboard/recent-updates");
    assert.equal(updates.status, 200);
    assert.ok(updates.body.data.updates.every((u) => u.verificationStatus === "VERIFIED"));
    assert.ok(!updates.body.data.updates.some((u) => u.value === 9999));

    const states = await request(app).get("/api/v1/dashboard/states");
    assert.equal(states.status, 200);
    assert.equal(states.body.data.states.length, 1);
    assert.equal(states.body.data.states[0].stateCode, "MH");

    // Disputed observation excluded from all public dashboard endpoints
    await verifyObservation(mhVerified._id, "DISPUTED", adminUser._id);
    const statesAfterDispute = await request(app).get("/api/v1/dashboard/states");
    assert.equal(statesAfterDispute.status, 200);
    assert.equal(statesAfterDispute.body.data.states.length, 0);

    const updatesAfterDispute = await request(app).get("/api/v1/dashboard/recent-updates");
    assert.equal(updatesAfterDispute.status, 200);
    assert.ok(!updatesAfterDispute.body.data.updates.some((u) => u.stateCode === "MH"));
  });
});

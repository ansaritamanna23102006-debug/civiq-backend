import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_econ";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_economy_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: EconomyCategory } = await import("../src/models/EconomyCategory.js");
const { default: EconomicReport } = await import("../src/models/EconomicReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { seedEconomyCategories } = await import("../src/services/industryService.js");
const { seedDataSources, seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { SUPPORTED_ECONOMIC_INDICATORS } = await import("../src/services/economyIndicatorService.js");
const { createObservation, verifyObservation } = await import("../src/services/indicatorAdminService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 5 — Economy Overview & Indicators", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      EconomyCategory.syncIndexes(),
      EconomicReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      DataSource.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      EconomyCategory.deleteMany({}),
      EconomicReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      DataSource.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Economy Admin",
      email: "econadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Normal User",
      email: "econuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    await seedDataSources();
    await seedEconomyCategories();
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      EconomyCategory.deleteMany({}),
      EconomicReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      DataSource.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("seeds 12 economy categories idempotently, excludes inactive ones, and protects referenced categories from deletion", async () => {
    const again = await seedEconomyCategories();
    assert.equal(again.length, 12);

    const hidden = await EconomyCategory.create({
      name: "Hidden Economy Cat",
      slug: "hidden-economy-cat",
      isActive: false,
    });
    const unreferenced = await EconomyCategory.create({
      name: "Temp Cat",
      slug: "temp-cat",
      isActive: true,
    });

    const listRes = await request(app).get("/api/v1/economy/categories");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.categories.length, 13);
    assert.ok(!listRes.body.data.categories.some((c) => c.slug === hidden.slug));

    const gdpCat = await EconomyCategory.findOne({ slug: "gdp-economic-growth" });
    await EconomicReport.create({
      title: "Reference Guard Test Report",
      slug: "reference-guard-test-report",
      summary: "Summary",
      content: "Body content",
      category: gdpCat._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const delInUse = await request(app)
      .delete(`/api/v1/admin/economy/categories/${gdpCat._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delInUse.status, 409);

    const delOk = await request(app)
      .delete(`/api/v1/admin/economy/categories/${unreferenced._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOk.status, 200);
  });

  it("reuses Phase 4 Indicator definitions idempotently without duplicating records", async () => {
    const unauth = await request(app).post("/api/v1/admin/economy/indicators/init");
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .post("/api/v1/admin/economy/indicators/init")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(forbidden.status, 403);

    const first = await request(app)
      .post("/api/v1/admin/economy/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.created, SUPPORTED_ECONOMIC_INDICATORS.length);
    assert.equal(first.body.data.existing, 0);

    const second = await request(app)
      .post("/api/v1/admin/economy/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.created, 0);
    assert.equal(second.body.data.existing, SUPPORTED_ECONOMIC_INDICATORS.length);
  });

  it("returns honest null/unavailable metrics when no verified observations exist and reveals verified data + trends chronologically", async () => {
    await request(app)
      .post("/api/v1/admin/economy/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);

    const emptyOverview = await request(app).get("/api/v1/economy/overview");
    assert.equal(emptyOverview.status, 200);
    assert.equal(emptyOverview.body.data.dataAvailable, false);
    assert.equal(emptyOverview.body.data.highlights.gdp, null);
    assert.equal(emptyOverview.body.data.highlights.inflation, null);
    assert.equal(emptyOverview.body.data.highlights.trade, null);

    const gdpInd = await Indicator.findOne({ slug: "real-gdp-growth-rate" });
    const mospi = await DataSource.findOne({ organization: /MoSPI/i });

    const obs2022 = await createObservation(
      gdpInd._id,
      {
        value: 7.0,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "FY 2022-23",
        periodStart: "2022-04-01",
        periodEnd: "2023-03-31",
        sourceName: "MoSPI Provisional Estimate",
        sourceUrl: "https://mospi.gov.in/test-gdp-2022",
        dataSource: mospi?._id ? String(mospi._id) : undefined,
      },
      adminUser._id
    );

    // Unverified observation must NOT appear publicly
    const unverifiedList = await request(app).get("/api/v1/economy/indicators");
    assert.equal(unverifiedList.status, 200);
    assert.equal(unverifiedList.body.data.indicators.length, 0);

    // Verify 2022 observation -> appears publicly, single obs -> not enough for trend
    await verifyObservation(obs2022._id, "VERIFIED", adminUser._id);
    await Indicator.findByIdAndUpdate(gdpInd._id, { isFeatured: true });

    const oneObsTrends = await request(app).get("/api/v1/economy/trends?indicator=real-gdp-growth-rate");
    assert.equal(oneObsTrends.status, 200);
    assert.equal(oneObsTrends.body.data.trends.length, 0);

    // Add & verify 2023 observation
    const obs2023 = await createObservation(
      gdpInd._id,
      {
        value: 8.2,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: "2023-04-01",
        periodEnd: "2024-03-31",
        sourceName: "MoSPI Revised Estimate",
        sourceUrl: "https://mospi.gov.in/test-gdp-2023",
      },
      adminUser._id
    );
    await verifyObservation(obs2023._id, "VERIFIED", adminUser._id);

    const overview = await request(app).get("/api/v1/economy/overview");
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.dataAvailable, true);
    assert.ok(overview.body.data.lastUpdatedAt);
    assert.equal(overview.body.data.highlights.gdp[0].slug, "real-gdp-growth-rate");
    assert.equal(overview.body.data.highlights.inflation, null);
    assert.equal(overview.body.data.featuredIndicators.length, 1);

    const highlights = await request(app).get("/api/v1/economy/highlights");
    assert.equal(highlights.status, 200);
    assert.equal(highlights.body.data.highlights.length, 1);

    const updates = await request(app).get("/api/v1/economy/updates");
    assert.equal(updates.status, 200);
    assert.equal(updates.body.data.updates.length, 2);

    const filteredInds = await request(app).get(
      "/api/v1/economy/indicators?category=gdp-economic-growth&search=GDP&page=1&limit=10"
    );
    assert.equal(filteredInds.status, 200);
    assert.equal(filteredInds.body.data.indicators.length, 1);
    assert.equal(filteredInds.body.data.indicators[0].createdBy, undefined);

    const detail = await request(app).get("/api/v1/economy/indicators/real-gdp-growth-rate");
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.historicalObservations.length, 2);
    assert.equal(detail.body.data.latestObservation.reportingYear, 2023);
    assert.equal(detail.body.data.historicalObservations[0].reportingYear, 2022);

    const trends = await request(app).get("/api/v1/economy/trends?indicator=real-gdp-growth-rate");
    assert.equal(trends.status, 200);
    assert.equal(trends.body.data.trends.length, 1);
    assert.equal(trends.body.data.trends[0].trend.trend, "INCREASING");
    assert.equal(trends.body.data.trends[0].observations[0].reportingYear, 2022);
    assert.equal(trends.body.data.trends[0].observations[1].reportingYear, 2023);

    // Calling initializeEconomyIndicators again must not overwrite existing verified snapshot
    const reinit = await request(app)
      .post("/api/v1/admin/economy/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(reinit.status, 200);
    assert.equal(reinit.body.data.created, 0);
    assert.equal(reinit.body.data.existing, SUPPORTED_ECONOMIC_INDICATORS.length);
    const refreshedGdp = await Indicator.findOne({ slug: "real-gdp-growth-rate" }).lean();
    assert.equal(refreshedGdp.verificationStatus, "VERIFIED");
    assert.equal(refreshedGdp.value, 8.2);
  });
});

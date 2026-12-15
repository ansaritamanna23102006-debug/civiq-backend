import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_ind";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_indicator_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { createIndicator, createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);

describe("CIVIQ Backend Phase 4 — Public Indicator APIs", () => {
  let adminUser;
  let healthCat;
  let infraCat;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Indicator Admin",
      email: "indadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });

    healthCat = await IndicatorCategory.create({
      name: "Healthcare",
      slug: "healthcare",
      isActive: true,
    });
    infraCat = await IndicatorCategory.create({
      name: "Infrastructure",
      slug: "infrastructure",
      isActive: true,
    });

    const verifiedInd = await createIndicator(
      {
        name: "Test Maternal Health Index",
        slug: "test-maternal-health-index",
        description: "Test fixture tracking verified maternal healthcare delivery.",
        shortDescription: "Test health fixture",
        category: healthCat._id.toString(),
        unit: "Index",
        dataType: "INDEX",
        methodology: "Composite fixture methodology.",
        limitations: "Fixture data for automated tests only.",
      },
      adminUser._id
    );

    const o1 = await createObservation(
      verifiedInd._id,
      {
        value: 68,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "2022",
        periodStart: "2022-01-01",
        periodEnd: "2022-12-31",
        sourceName: "MoHFW Test Fixture",
        sourceUrl: "https://example.org/mohfw-2022",
      },
      adminUser._id
    );
    await verifyObservation(o1._id, "VERIFIED", adminUser._id);

    const o2 = await createObservation(
      verifiedInd._id,
      {
        value: 72,
        geographyLevel: "NATIONAL",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "MoHFW Test Fixture",
        sourceUrl: "https://example.org/mohfw-2023",
      },
      adminUser._id
    );
    await verifyObservation(o2._id, "VERIFIED", adminUser._id);

    const kaObs = await createObservation(
      verifiedInd._id,
      {
        value: 81,
        geographyLevel: "STATE",
        state: "Karnataka",
        stateCode: "KA",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: "2023-01-01",
        periodEnd: "2023-12-31",
        sourceName: "Karnataka Health Fixture",
        sourceUrl: "https://example.org/ka-2023",
      },
      adminUser._id
    );
    await verifyObservation(kaObs._id, "VERIFIED", adminUser._id);

    // Unverified indicator should not be returned publicly
    const unverifiedInd = await createIndicator(
      {
        name: "Unverified Highway Length",
        slug: "unverified-highway-length",
        description: "Not yet verified.",
        category: infraCat._id.toString(),
        unit: "km",
        dataType: "NUMBER",
      },
      adminUser._id
    );
    await createObservation(
      unverifiedInd._id,
      {
        value: 140000,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "Pending Source",
        sourceUrl: "https://example.org/pending",
      },
      adminUser._id
    );
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("lists verified indicators with pagination, search, and category filters", async () => {
    const listRes = await request(app).get("/api/v1/indicators?page=1&limit=10");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.indicators.length, 1);
    assert.equal(listRes.body.data.indicators[0].slug, "test-maternal-health-index");
    assert.equal(listRes.body.data.indicators[0].createdBy, undefined);

    const searchRes = await request(app).get("/api/v1/indicators?search=Maternal");
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.indicators.length, 1);

    const catRes = await request(app).get("/api/v1/indicators/categories/healthcare");
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.data.indicators.length, 1);

    const catsRes = await request(app).get("/api/v1/indicators/categories");
    assert.equal(catsRes.status, 200);
    assert.equal(catsRes.body.data.categories.length, 2);
  });

  it("returns indicator details, chronological history, state observations, and comparison", async () => {
    const detail = await request(app).get("/api/v1/indicators/test-maternal-health-index");
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.latestObservation.value, 72);
    assert.equal(detail.body.data.historicalCount, 2);
    assert.equal(detail.body.data.indicator.methodology, "Composite fixture methodology.");

    const history = await request(app).get(
      "/api/v1/indicators/test-maternal-health-index/history?fromYear=2022&toYear=2023"
    );
    assert.equal(history.status, 200);
    assert.equal(history.body.data.observations.length, 2);
    assert.equal(history.body.data.observations[0].reportingYear, 2022);
    assert.equal(history.body.data.observations[1].reportingYear, 2023);

    const states = await request(app).get("/api/v1/indicators/test-maternal-health-index/states");
    assert.equal(states.status, 200);
    assert.equal(states.body.data.observations.length, 1);
    assert.equal(states.body.data.observations[0].stateCode, "KA");

    const compare = await request(app).get(
      "/api/v1/indicators/test-maternal-health-index/compare?year=2023&periodType=ANNUAL&states=KA,MH"
    );
    assert.equal(compare.status, 200);
    assert.equal(compare.body.data.national.available, true);
    assert.equal(compare.body.data.national.value, 72);
    assert.equal(compare.body.data.states[0].stateCode, "KA");
    assert.equal(compare.body.data.states[0].available, true);
    assert.equal(compare.body.data.states[1].stateCode, "MH");
    assert.equal(compare.body.data.states[1].available, false);
    assert.equal(compare.body.data.states[1].value, null);
  });

  it("blocks public access to unverified indicators", async () => {
    const res = await request(app).get("/api/v1/indicators/unverified-highway-length");
    assert.equal(res.status, 404);
  });
});

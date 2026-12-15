import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_states";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_states_123456";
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

describe("CIVIQ Backend Phase 4 — State Comparison APIs", () => {
  let adminUser;
  let indicator;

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
      fullName: "State Admin",
      email: "stateadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });

    const cat = await IndicatorCategory.create({
      name: "Energy",
      slug: "energy",
      isActive: true,
    });

    indicator = await createIndicator(
      {
        name: "Test Renewable Power Share",
        slug: "test-renewable-power-share",
        description: "Test fixture state renewable share",
        category: cat._id.toString(),
        unit: "%",
        dataType: "PERCENTAGE",
      },
      adminUser._id
    );

    const mh = await createObservation(
      indicator._id,
      {
        value: 31.4,
        geographyLevel: "STATE",
        state: "Maharashtra",
        stateCode: "MH",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "CEA Fixture",
        sourceUrl: "https://example.org/cea-mh",
      },
      adminUser._id
    );
    await verifyObservation(mh._id, "VERIFIED", adminUser._id);

    const ka = await createObservation(
      indicator._id,
      {
        value: 48.2,
        geographyLevel: "STATE",
        state: "Karnataka",
        stateCode: "KA",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-12-31",
        sourceName: "CEA Fixture",
        sourceUrl: "https://example.org/cea-ka",
      },
      adminUser._id
    );
    await verifyObservation(ka._id, "VERIFIED", adminUser._id);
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

  it("lists represented states and returns state indicators for valid state codes", async () => {
    const listRes = await request(app).get("/api/v1/states");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.states.length, 2);

    const mhRes = await request(app).get("/api/v1/states/MH/indicators");
    assert.equal(mhRes.status, 200);
    assert.equal(mhRes.body.data.indicators.length, 1);
    assert.equal(mhRes.body.data.indicators[0].value, 31.4);

    const badState = await request(app).get("/api/v1/states/XX/indicators");
    assert.equal(badState.status, 400);
  });

  it("compares compatible states, reports missing observations explicitly, and does not invent ranks", async () => {
    const cmp = await request(app).get(
      "/api/v1/states/compare?indicator=test-renewable-power-share&states=MH,KA,TN&year=2024&periodType=ANNUAL"
    );
    assert.equal(cmp.status, 200);
    const states = cmp.body.data.states;
    assert.equal(states.length, 3);
    assert.equal(states[0].stateCode, "MH");
    assert.equal(states[0].available, true);
    assert.equal(states[0].rank, undefined);
    assert.equal(states[1].stateCode, "KA");
    assert.equal(states[1].available, true);
    assert.equal(states[2].stateCode, "TN");
    assert.equal(states[2].available, false);
    assert.equal(states[2].value, null);

    // Incompatible reporting period returns missing explicitly
    const wrongPeriod = await request(app).get(
      "/api/v1/states/compare?indicator=test-renewable-power-share&states=MH,KA&year=2024&periodType=QUARTERLY"
    );
    assert.equal(wrongPeriod.status, 200);
    assert.ok(wrongPeriod.body.data.states.every((s) => s.available === false));

    // Invalid state code rejected
    const invalidState = await request(app).get(
      "/api/v1/states/compare?indicator=test-renewable-power-share&states=MH,ZZ"
    );
    assert.equal(invalidState.status, 400);

    // Incompatible unit detection
    await IndicatorObservation.updateOne({ stateCode: "KA" }, { $set: { unit: "MW" } });
    const unitMismatch = await request(app).get(
      "/api/v1/states/compare?indicator=test-renewable-power-share&states=MH,KA&year=2024&periodType=ANNUAL"
    );
    assert.equal(unitMismatch.status, 409);

    // Quarterly periodLabel isolation: Q1 has MH+KA, Q2 has MH only
    const mhQ1 = await createObservation(
      indicator._id,
      {
        value: 30,
        geographyLevel: "STATE",
        state: "Maharashtra",
        stateCode: "MH",
        reportingYear: 2024,
        periodType: "QUARTERLY",
        periodLabel: "Q1 2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-03-31",
        sourceName: "CEA Fixture",
        sourceUrl: "https://example.org/q1-mh",
      },
      adminUser._id
    );
    const kaQ1 = await createObservation(
      indicator._id,
      {
        value: 45,
        geographyLevel: "STATE",
        state: "Karnataka",
        stateCode: "KA",
        reportingYear: 2024,
        periodType: "QUARTERLY",
        periodLabel: "Q1 2024",
        periodStart: "2024-01-01",
        periodEnd: "2024-03-31",
        sourceName: "CEA Fixture",
        sourceUrl: "https://example.org/q1-ka",
      },
      adminUser._id
    );
    const mhQ2 = await createObservation(
      indicator._id,
      {
        value: 33,
        geographyLevel: "STATE",
        state: "Maharashtra",
        stateCode: "MH",
        reportingYear: 2024,
        periodType: "QUARTERLY",
        periodLabel: "Q2 2024",
        periodStart: "2024-04-01",
        periodEnd: "2024-06-30",
        sourceName: "CEA Fixture",
        sourceUrl: "https://example.org/q2-mh",
      },
      adminUser._id
    );
    await Promise.all([
      verifyObservation(mhQ1._id, "VERIFIED", adminUser._id),
      verifyObservation(kaQ1._id, "VERIFIED", adminUser._id),
      verifyObservation(mhQ2._id, "VERIFIED", adminUser._id),
    ]);

    const q2Compare = await request(app).get(
      "/api/v1/states/compare?indicator=test-renewable-power-share&states=MH,KA&year=2024&periodType=QUARTERLY&periodLabel=Q2%202024"
    );
    assert.equal(q2Compare.status, 200);
    assert.equal(q2Compare.body.data.periodLabel, "Q2 2024");
    assert.equal(q2Compare.body.data.states[0].available, true);
    assert.equal(q2Compare.body.data.states[0].value, 33);
    assert.equal(q2Compare.body.data.states[1].available, false);
    assert.equal(q2Compare.body.data.states[1].value, null);
  });
});

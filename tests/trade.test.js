import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_trade";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_trade_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: TradeRecord } = await import("../src/models/TradeRecord.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 5 — International Trade Records & Calculations", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      TradeRecord.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      TradeRecord.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Trade Admin",
      email: "tradeadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Trade User",
      email: "tradeuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      TradeRecord.deleteMany({}),
    ]);
    await disconnectDB();
  });

  const baseExport = {
    tradeType: "EXPORT",
    tradeCategory: "MERCHANDISE",
    partnerCountry: "United States",
    productCategory: "All Merchandise",
    value: 77.5,
    currency: "USD",
    unit: "USD Billion",
    reportingYear: 2023,
    periodType: "ANNUAL",
    periodLabel: "FY 2023-24",
    periodStart: "2023-04-01",
    periodEnd: "2024-03-31",
    sourceName: "DGCI&S",
    sourceUrl: "https://commerce.gov.in/test-export",
  };

  it("rejects duplicate trade records, blocks unauthorized/mass-assigned writes, and excludes unverified data", async () => {
    const unauth = await request(app).post("/api/v1/admin/economy/trade").send(baseExport);
    assert.equal(unauth.status, 401);

    const userDenied = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${userToken}`)
      .send(baseExport);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseExport, verificationStatus: "VERIFIED" });
    assert.equal(massAssign.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseExport);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.record.verificationStatus, "UNVERIFIED");

    const dup = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseExport);
    assert.equal(dup.status, 409);

    // Case-insensitive & whitespace duplicate rejected
    const caseDup = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseExport, partnerCountry: " united   states ", productCategory: "all merchandise" });
    assert.equal(caseDup.status, 409);

    // Legitimate distinct tradeCategory & productCategory allowed
    const servicesExport = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseExport, tradeCategory: "SERVICES", productCategory: "IT Services" });
    assert.equal(servicesExport.status, 201);

    // Concurrent duplicate insertion: one succeeds (201), one fails (409) without overwrite
    const concurrentPayload = { ...baseExport, partnerCountry: "Japan" };
    const [concA, concB] = await Promise.all([
      request(app)
        .post("/api/v1/admin/economy/trade")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(concurrentPayload),
      request(app)
        .post("/api/v1/admin/economy/trade")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(concurrentPayload),
    ]);
    assert.deepEqual([concA.status, concB.status].sort((a, b) => a - b), [201, 409]);

    const publicListBefore = await request(app).get("/api/v1/economy/trade");
    assert.equal(publicListBefore.status, 200);
    assert.equal(publicListBefore.body.data.records.length, 0);
  });

  it("computes trade balance when compatible, refuses aggregation on currency/unit/period mismatches, and resets verification on edit", async () => {
    const expRes = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseExport);
    const impRes = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...baseExport,
        tradeType: "IMPORT",
        value: 42.2,
        sourceUrl: "https://commerce.gov.in/test-import",
      });

    await request(app)
      .patch(`/api/v1/admin/economy/trade/${expRes.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .patch(`/api/v1/admin/economy/trade/${impRes.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const summary = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=United%20States&year=2023"
    );
    assert.equal(summary.status, 200);
    assert.equal(summary.body.data.available, true);
    assert.equal(summary.body.data.totalExports, 77.5);
    assert.equal(summary.body.data.totalImports, 42.2);
    assert.equal(summary.body.data.tradeBalance, 35.3);

    const partners = await request(app).get("/api/v1/economy/trade/partners");
    assert.equal(partners.status, 200);
    assert.equal(partners.body.data.partners.length, 1);
    assert.equal(partners.body.data.partners[0].partnerCountry, "United States");

    const missingPartner = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=Unknownland"
    );
    assert.equal(missingPartner.status, 200);
    assert.equal(missingPartner.body.data.available, false);
    assert.equal(missingPartner.body.data.tradeBalance, null);

    // Currency mismatch prevents invalid aggregation
    const inrExport = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...baseExport,
        partnerCountry: "United Arab Emirates",
        currency: "INR",
        unit: "INR Crore",
      });
    await request(app)
      .patch(`/api/v1/admin/economy/trade/${inrExport.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const currencyMismatch = await request(app).get("/api/v1/economy/trade/summary?year=2023");
    assert.equal(currencyMismatch.status, 200);
    assert.equal(currencyMismatch.body.data.available, false);
    assert.match(currencyMismatch.body.data.reason, /currencies/i);

    // Unit mismatch
    const unitMismatchRec = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...baseExport,
        partnerCountry: "Germany",
        unit: "USD Million",
      });
    await request(app)
      .patch(`/api/v1/admin/economy/trade/${unitMismatchRec.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Missing opposite side returns honest unavailable balance while reporting known side
    const oneSide = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=Germany"
    );
    assert.equal(oneSide.status, 200);
    assert.equal(oneSide.body.data.available, false);
    assert.equal(oneSide.body.data.totalExports, 77.5);
    assert.equal(oneSide.body.data.totalImports, null);
    assert.equal(oneSide.body.data.tradeBalance, null);

    // Reporting period mismatch when comparing records with different periodLabels in same year
    const qtrExport = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...baseExport,
        partnerCountry: "Germany",
        unit: "USD Million",
        periodType: "QUARTERLY",
        periodLabel: "Q1 FY 2023-24",
        periodStart: "2023-04-01",
        periodEnd: "2023-06-30",
      });
    await request(app)
      .patch(`/api/v1/admin/economy/trade/${qtrExport.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const periodMismatch = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=Germany&year=2023"
    );
    assert.equal(periodMismatch.status, 200);
    assert.equal(periodMismatch.body.data.available, false);
    assert.match(periodMismatch.body.data.reason, /reporting periods/i);

    // Add Germany import with incompatible reportingPeriod / unit test
    const usUnitMismatch = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...baseExport,
        productCategory: "Electronics",
        unit: "USD Million",
      });
    await request(app)
      .patch(`/api/v1/admin/economy/trade/${usUnitMismatch.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const unitErr = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=United%20States&year=2023"
    );
    assert.equal(unitErr.status, 200);
    assert.equal(unitErr.body.data.available, false);
    assert.match(unitErr.body.data.reason, /units/i);

    // Substantive edit resets verification status to PENDING, clears verifiedBy/At, and hides publicly until re-verified
    const edited = await request(app)
      .patch(`/api/v1/admin/economy/trade/${expRes.body.data.record._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ value: 78.0 });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.record.verificationStatus, "PENDING");
    assert.equal(edited.body.data.record.verifiedBy, null);
    assert.equal(edited.body.data.record.verifiedAt, null);

    const afterEditSummary = await request(app).get(
      "/api/v1/economy/trade/summary?partnerCountry=United%20States&year=2023"
    );
    assert.equal(afterEditSummary.body.data.totalExports, null);

    const reverify = await request(app)
      .patch(`/api/v1/admin/economy/trade/${expRes.body.data.record._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(reverify.status, 200);
    assert.equal(reverify.body.data.record.verificationStatus, "VERIFIED");

    // Protect referenced DataSource from deletion when linked to a TradeRecord
    const dsRes = await request(app)
      .post("/api/v1/admin/data-sources")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "DGCI&S Foreign Trade Portal",
        organization: "DGCI&S",
        website: "https://commerce.gov.in",
        sourceType: "GOVERNMENT",
      });
    assert.equal(dsRes.status, 201);
    const linkedTrade = await request(app)
      .post("/api/v1/admin/economy/trade")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseExport, partnerCountry: "Singapore", dataSource: dsRes.body.data.dataSource._id });
    assert.equal(linkedTrade.status, 201);

    const delDs = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsRes.body.data.dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delDs.status, 409);
  });
});

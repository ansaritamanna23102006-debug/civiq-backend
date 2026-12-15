import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_const";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_const_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: Constituency } = await import("../src/models/Constituency.js");
const { default: PoliticianProfile } = await import("../src/models/PoliticianProfile.js");
const { default: ElectionResult } = await import("../src/models/ElectionResult.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Constituencies Module", () => {
  let adminToken;
  let userToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      Constituency.syncIndexes(),
      PoliticianProfile.syncIndexes(),
      ElectionResult.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);

    const adminUser = await User.create({
      fullName: "Constituency Admin",
      email: "constadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Constituency User",
      email: "constuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Delimitation Commission / ECI",
      organization: "ECI",
      sourceType: "GOVERNMENT",
      website: "https://eci.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("creates LOK_SABHA and linked VIDHAN_SABHA constituencies, enforces uniqueness and DataSource protection", async () => {
    const lsRes = await request(app)
      .post("/api/v1/admin/politics/constituencies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Lucknow",
        constituencyCode: "PC-35",
        constituencyType: "LOK_SABHA",
        state: "Uttar Pradesh",
        district: "Lucknow",
        reservationType: "GENERAL",
        sourceName: "ECI Delimitation Order",
        sourceUrl: "https://eci.gov.in/delimitation/lucknow",
        dataSource: String(dataSource._id),
      });
    assert.equal(lsRes.status, 201);
    const lsConst = lsRes.body.data.constituency;

    // Duplicate (constituencyType, state, constituencyCode) rejected with 409
    const dupRes = await request(app)
      .post("/api/v1/admin/politics/constituencies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Lucknow Duplicate",
        constituencyCode: "pc-35",
        constituencyType: "LOK_SABHA",
        state: "Uttar Pradesh",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/delimitation/lucknow-2",
      });
    assert.equal(dupRes.status, 409);

    // Non-admin blocked
    const forbidden = await request(app)
      .post("/api/v1/admin/politics/constituencies")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        name: "Lucknow Central",
        constituencyCode: "AC-174",
        constituencyType: "VIDHAN_SABHA",
        state: "Uttar Pradesh",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/ac-174",
      });
    assert.equal(forbidden.status, 403);

    // LOK_SABHA cannot reference parliamentaryConstituency
    const badHierarchy = await request(app)
      .post("/api/v1/admin/politics/constituencies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Varanasi",
        constituencyCode: "PC-77",
        constituencyType: "LOK_SABHA",
        state: "Uttar Pradesh",
        parliamentaryConstituency: lsConst._id,
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/varanasi",
      });
    assert.equal(badHierarchy.status, 400);

    // Valid VIDHAN_SABHA referencing LOK_SABHA
    const vsRes = await request(app)
      .post("/api/v1/admin/politics/constituencies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Lucknow Central",
        constituencyCode: "AC-174",
        constituencyType: "VIDHAN_SABHA",
        state: "Uttar Pradesh",
        district: "Lucknow",
        reservationType: "GENERAL",
        parliamentaryConstituency: lsConst._id,
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/ac-174",
      });
    assert.equal(vsRes.status, 201);
    const vsConst = vsRes.body.data.constituency;

    // Verify both and filter publicly
    await request(app)
      .patch(`/api/v1/admin/politics/constituencies/${lsConst._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .patch(`/api/v1/admin/politics/constituencies/${vsConst._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const pubList = await request(app).get(
      "/api/v1/politics/constituencies?state=Uttar%20Pradesh&constituencyType=VIDHAN_SABHA"
    );
    assert.equal(pubList.status, 200);
    assert.equal(pubList.body.data.constituencies.length, 1);

    const detailRes = await request(app).get(`/api/v1/politics/constituencies/${vsConst.slug}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.constituency.parliamentaryConstituency.slug, lsConst.slug);

    // DataSource deletion blocked while referenced
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Parent LOK_SABHA deletion blocked while child VIDHAN_SABHA references it
    const parentDelBlocked = await request(app)
      .delete(`/api/v1/admin/politics/constituencies/${lsConst._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(parentDelBlocked.status, 409);

    // Delete child then parent succeeds
    const childDelOk = await request(app)
      .delete(`/api/v1/admin/politics/constituencies/${vsConst._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(childDelOk.status, 200);

    const parentDelOk = await request(app)
      .delete(`/api/v1/admin/politics/constituencies/${lsConst._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(parentDelOk.status, 200);
  });
});

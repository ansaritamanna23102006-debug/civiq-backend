import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_parl";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_parl_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticianProfile } = await import("../src/models/PoliticianProfile.js");
const { default: ParliamentaryRecord } = await import("../src/models/ParliamentaryRecord.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Parliamentary Records Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let politician;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticianProfile.syncIndexes(),
      ParliamentaryRecord.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Parl Admin",
      email: "parladmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Parl User",
      email: "parluser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Rajya Sabha / Lok Sabha Register",
      organization: "Parliament of India",
      sourceType: "GOVERNMENT",
      website: "https://sansad.in",
    });

    politician = await PoliticianProfile.create({
      fullName: "Kavita Nair",
      slug: "kavita-nair",
      biography: "Member of Parliament participating in standing committee work.",
      house: "LOK_SABHA",
      memberType: "MP",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ls/kavita-nair",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("preserves missing metrics as null, exposes verified records via public routes, hides inactive parent, and guards DataSource", async () => {
    const payload = {
      politician: String(politician._id),
      house: "LOK_SABHA",
      session: "Budget Session 2024",
      parliamentaryTerm: "18th Lok Sabha",
      recordType: "QUESTION",
      subject: "Starred Question on Rural Digital Connectivity",
      description: "Unstarred question submitted regarding BharatNet rollout progress.",
      date: "2024-07-26T00:00:00.000Z",
      questionsAsked: 12,
      sourceName: "Lok Sabha Q&A Portal",
      sourceUrl: "https://sansad.in/ls/questions/q-12",
      dataSource: String(dataSource._id),
    };

    const userRes = await request(app)
      .post("/api/v1/admin/politics/parliament")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userRes.status, 403);

    const createRes = await request(app)
      .post("/api/v1/admin/politics/parliament")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(createRes.status, 201);
    const rec = createRes.body.data.record;

    // Missing optional metrics must stay null rather than fabricated 0
    assert.equal(rec.attendanceValue, null);
    assert.equal(rec.billsIntroduced, null);
    assert.equal(rec.billsParticipatedIn, null);
    assert.equal(rec.questionsAsked, 12);

    // Verify record
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/parliament/${rec._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);

    // Public list & politician-scoped parliamentary route
    const listRes = await request(app).get("/api/v1/politics/parliament?recordType=QUESTION");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.records.length, 1);

    const byPolRes = await request(app).get(
      `/api/v1/politics/politicians/${politician.slug}/parliamentary-records`
    );
    assert.equal(byPolRes.status, 200);
    assert.equal(byPolRes.body.data.records.length, 1);

    // DataSource protected while parliamentary record references it
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Deactivating parent politician hides parliamentary records publicly
    await PoliticianProfile.findByIdAndUpdate(politician._id, { isActive: false });
    const hiddenDetail = await request(app).get(`/api/v1/politics/parliament/${rec._id}`);
    assert.equal(hiddenDetail.status, 404);

    // Substantive edit resets verification to PENDING
    const editRes = await request(app)
      .patch(`/api/v1/admin/politics/parliament/${rec._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ questionsAsked: 14 });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.record.verificationStatus, "PENDING");
  });
});

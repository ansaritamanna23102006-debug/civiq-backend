import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_pol_party";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_pol_party_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: PoliticianProfile } = await import("../src/models/PoliticianProfile.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Political Parties Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      PoliticianProfile.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      PoliticianProfile.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Politics Admin",
      email: "poladmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Politics User",
      email: "poluser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Election Commission of India",
      organization: "ECI",
      sourceType: "GOVERNMENT",
      website: "https://eci.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      PoliticianProfile.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces RBAC, rejects mass-assignment and unsafe URLs, and prevents duplicate party names", async () => {
    const basePayload = {
      name: "Bharatiya Janata Party",
      abbreviation: "BJP",
      description: "Registered national political party recognized by ECI.",
      partyType: "NATIONAL",
      registrationStatus: "REGISTERED",
      recognitionStatus: "RECOGNIZED_NATIONAL",
      sourceName: "ECI Party Register",
      sourceUrl: "https://eci.gov.in/political-parties",
      dataSource: String(dataSource._id),
    };

    // Unauthenticated & non-admin blocked
    const unauthRes = await request(app).post("/api/v1/admin/politics/parties").send(basePayload);
    assert.equal(unauthRes.status, 401);

    const userRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${userToken}`)
      .send(basePayload);
    assert.equal(userRes.status, 403);

    // Mass-assignment blocked
    const massRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, verificationStatus: "VERIFIED" });
    assert.equal(massRes.status, 400);

    // Unsafe URL rejected
    const badUrlRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, sourceUrl: "javascript:alert(1)" });
    assert.equal(badUrlRes.status, 400);

    // Valid creation defaults to UNVERIFIED and stays hidden publicly
    const createRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(basePayload);
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.party.verificationStatus, "UNVERIFIED");

    const pubBefore = await request(app).get("/api/v1/politics/parties");
    assert.equal(pubBefore.status, 200);
    assert.equal(pubBefore.body.data.parties.length, 0);

    // Case-insensitive duplicate party name rejected
    const dupRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, name: "  bharatiya janata party " });
    assert.equal(dupRes.status, 409);
  });

  it("verifies party publicly, resets verification on substantive edits, and guards deletion & DataSource", async () => {
    const createRes = await request(app)
      .post("/api/v1/admin/politics/parties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Indian National Congress",
        abbreviation: "INC",
        description: "Registered national political party in India.",
        partyType: "NATIONAL",
        registrationStatus: "REGISTERED",
        recognitionStatus: "RECOGNIZED_NATIONAL",
        sourceName: "ECI",
        sourceUrl: "https://eci.gov.in/parties/inc",
        dataSource: String(dataSource._id),
      });
    assert.equal(createRes.status, 201);
    const party = createRes.body.data.party;

    // Verify by admin
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/parties/${party._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.party.verificationStatus, "VERIFIED");

    // Public list & slug detail visible without admin internals
    const listRes = await request(app).get("/api/v1/politics/parties?partyType=NATIONAL");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.parties.length, 1);
    assert.equal(listRes.body.data.parties[0].createdBy, undefined);

    const detailRes = await request(app).get(`/api/v1/politics/parties/${party.slug}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.party.name, "Indian National Congress");

    // DataSource deletion blocked while referenced by PoliticalParty
    const dsDelBlocked = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDelBlocked.status, 409);

    const unrefDs = await DataSource.create({
      name: "Unreferenced Source",
      organization: "Test Org",
      sourceType: "GOVERNMENT",
      website: "https://example.gov.in",
    });
    const dsDelOk = await request(app)
      .delete(`/api/v1/admin/data-sources/${unrefDs._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDelOk.status, 200);

    // Substantive edit resets verificationStatus to PENDING and removes from public
    const editRes = await request(app)
      .patch(`/api/v1/admin/politics/parties/${party._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ headquarters: "New Delhi" });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.party.verificationStatus, "PENDING");
    assert.equal(editRes.body.data.party.verifiedBy, null);

    const afterEditPub = await request(app).get(`/api/v1/politics/parties/${party.slug}`);
    assert.equal(afterEditPub.status, 404);

    // Re-verify then deactivate
    await request(app)
      .patch(`/api/v1/admin/politics/parties/${party._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const deactivateRes = await request(app)
      .patch(`/api/v1/admin/politics/parties/${party._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.body.data.party.isActive, false);

    const inactivePub = await request(app).get("/api/v1/politics/parties");
    assert.equal(inactivePub.status, 200);
    assert.equal(inactivePub.body.data.parties.length, 0);

    // Party deletion blocked while referenced by a politician
    const pol = await PoliticianProfile.create({
      fullName: "Test MP",
      slug: "test-mp",
      biography: "Member of Parliament",
      politicalParty: party._id,
      sourceName: "Lok Sabha",
      sourceUrl: "https://sansad.in/ls",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const delBlocked = await request(app)
      .delete(`/api/v1/admin/politics/parties/${party._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delBlocked.status, 409);

    await PoliticianProfile.findByIdAndDelete(pol._id);
    const delOk = await request(app)
      .delete(`/api/v1/admin/politics/parties/${party._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOk.status, 200);
  });
});

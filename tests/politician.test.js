import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_politician";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_politician_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: Constituency } = await import("../src/models/Constituency.js");
const { default: PoliticianProfile } = await import("../src/models/PoliticianProfile.js");
const { default: ParliamentaryRecord } = await import("../src/models/ParliamentaryRecord.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Politician Profiles Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let partyA;
  let partyB;
  let lsConstituency;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Constituency.syncIndexes(),
      PoliticianProfile.syncIndexes(),
      ParliamentaryRecord.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Pol Admin",
      email: "polprofadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Pol User",
      email: "polprofuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Digital Sansad",
      organization: "Parliament of India",
      sourceType: "GOVERNMENT",
      website: "https://sansad.in",
    });

    partyA = await PoliticalParty.create({
      name: "Party Alpha",
      slug: "party-alpha",
      abbreviation: "PA",
      description: "First test party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/pa",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    partyB = await PoliticalParty.create({
      name: "Party Beta",
      slug: "party-beta",
      abbreviation: "PB",
      description: "Second test party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/pb",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    lsConstituency = await Constituency.create({
      name: "New Delhi",
      slug: "delhi-new-delhi",
      constituencyCode: "PC-04",
      constituencyType: "LOK_SABHA",
      state: "Delhi",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/new-delhi",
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
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates dates, missing references, exclusive position overlaps, and RBAC", async () => {
    const validPayload = {
      fullName: "Asha Deshmukh",
      biography: "Elected Member of Parliament representing urban governance portfolios.",
      politicalParty: String(partyA._id),
      constituency: String(lsConstituency._id),
      state: "Delhi",
      house: "LOK_SABHA",
      memberType: "MP",
      currentPosition: "Member of Parliament, Lok Sabha",
      firstElectedYear: 2019,
      termStartDate: "2024-06-04T00:00:00.000Z",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ls/members/asha-deshmukh",
      dataSource: String(dataSource._id),
    };

    const userRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${userToken}`)
      .send(validPayload);
    assert.equal(userRes.status, 403);

    // Invalid date ordering
    const badDateRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...validPayload,
        termStartDate: "2024-06-04T00:00:00.000Z",
        termEndDate: "2024-01-01T00:00:00.000Z",
      });
    assert.equal(badDateRes.status, 400);

    // Overlapping exclusive positions rejected
    const overlapRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...validPayload,
        previousPositions: [
          {
            title: "MLA",
            house: "STATE_LEGISLATIVE_ASSEMBLY",
            startDate: "2015-01-01T00:00:00.000Z",
            endDate: "2020-01-01T00:00:00.000Z",
            isExclusive: true,
          },
          {
            title: "MP",
            house: "LOK_SABHA",
            startDate: "2019-06-01T00:00:00.000Z",
            endDate: "2024-05-01T00:00:00.000Z",
            isExclusive: true,
          },
        ],
      });
    assert.equal(overlapRes.status, 400);

    // Non-exclusive concurrent role allowed
    const nonExclRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...validPayload,
        previousPositions: [
          {
            title: "MP",
            house: "LOK_SABHA",
            startDate: "2019-06-01T00:00:00.000Z",
            endDate: "2024-05-01T00:00:00.000Z",
            isExclusive: true,
          },
          {
            title: "Committee Member",
            house: "LOK_SABHA",
            startDate: "2020-02-01T00:00:00.000Z",
            endDate: "2023-02-01T00:00:00.000Z",
            isExclusive: false,
          },
        ],
      });
    assert.equal(nonExclRes.status, 201);

    // Missing party reference rejected with 404
    const missingRefRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...validPayload, politicalParty: "64b000000000000000000099" });
    assert.equal(missingRefRes.status, 404);
  });

  it("preserves partyHistory on party change, resets verification on substantive edits, and hides inactive relations", async () => {
    const createRes = await request(app)
      .post("/api/v1/admin/politics/politicians")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Vikram Verma",
        biography: "Public representative focused on urban infrastructure.",
        politicalParty: String(partyA._id),
        constituency: String(lsConstituency._id),
        state: "Delhi",
        house: "LOK_SABHA",
        memberType: "MP",
        termStartDate: "2019-05-25T00:00:00.000Z",
        sourceName: "Lok Sabha Portal",
        sourceUrl: "https://sansad.in/ls/vikram-verma",
        dataSource: String(dataSource._id),
      });
    assert.equal(createRes.status, 201);
    const pol = createRes.body.data.politician;

    // Verify
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/politicians/${pol._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.politician.verificationStatus, "VERIFIED");

    // Public filters
    const listRes = await request(app).get(
      `/api/v1/politics/politicians?state=Delhi&house=LOK_SABHA&party=${partyA.slug}`
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.politicians.length, 1);

    // DataSource protected while politician references it
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Change party: old party automatically preserved in partyHistory AND verification reset to PENDING
    const switchPartyRes = await request(app)
      .patch(`/api/v1/admin/politics/politicians/${pol._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ politicalParty: String(partyB._id) });
    assert.equal(switchPartyRes.status, 200);
    assert.equal(switchPartyRes.body.data.politician.verificationStatus, "PENDING");
    assert.equal(switchPartyRes.body.data.politician.verifiedBy, null);
    assert.equal(switchPartyRes.body.data.politician.partyHistory.length, 1);
    assert.equal(switchPartyRes.body.data.politician.partyHistory[0].partyNameSnapshot, "Party Alpha");

    // Re-verify and deactivate partyB to verify relation sanitization publicly
    await request(app)
      .patch(`/api/v1/admin/politics/politicians/${pol._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    await PoliticalParty.findByIdAndUpdate(partyB._id, { isActive: false });

    const detailRes = await request(app).get(`/api/v1/politics/politicians/${pol.slug}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.politician.politicalParty, null);
    assert.equal(detailRes.body.data.politician.partyHistory[0].partyNameSnapshot, "Party Alpha");
    assert.equal(detailRes.body.data.politician.createdBy, undefined);
  });
});

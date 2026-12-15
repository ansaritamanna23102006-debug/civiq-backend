import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_election";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_election_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: Election } = await import("../src/models/Election.js");
const { default: Constituency } = await import("../src/models/Constituency.js");
const { default: ElectionResult } = await import("../src/models/ElectionResult.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Elections Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      Election.syncIndexes(),
      Constituency.syncIndexes(),
      ElectionResult.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      Election.deleteMany({}),
      Constituency.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Election Admin",
      email: "eladmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Election User",
      email: "eluser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "ECI Schedule & Results",
      organization: "Election Commission of India",
      sourceType: "GOVERNMENT",
      website: "https://eci.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      Election.deleteMany({}),
      Constituency.deleteMany({}),
      ElectionResult.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates chronological dates, uniqueness, public filtering, verification reset, and DataSource/result deletion guards", async () => {
    const baseElection = {
      name: "18th Lok Sabha General Election",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      totalConstituencies: 543,
      status: "COMPLETED",
      announcementDate: "2024-03-16T00:00:00.000Z",
      pollingStartDate: "2024-04-19T00:00:00.000Z",
      pollingEndDate: "2024-06-01T00:00:00.000Z",
      countingDate: "2024-06-04T00:00:00.000Z",
      resultPublicationDate: "2024-06-05T00:00:00.000Z",
      sourceName: "Election Commission of India",
      sourceUrl: "https://eci.gov.in/ge-2024",
      dataSource: String(dataSource._id),
    };

    const userRes = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${userToken}`)
      .send(baseElection);
    assert.equal(userRes.status, 403);

    // Invalid timeline order rejected
    const badDates = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseElection, countingDate: "2024-05-01T00:00:00.000Z" });
    assert.equal(badDates.status, 400);

    const createRes = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseElection);
    assert.equal(createRes.status, 201);
    const election = createRes.body.data.election;

    // Duplicate election rejected with 409
    const dupRes = await request(app)
      .post("/api/v1/admin/politics/elections")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...baseElection, name: "18th lok sabha general election" });
    assert.equal(dupRes.status, 409);

    // Verify and query publicly
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/elections/${election._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);

    const listRes = await request(app).get(
      "/api/v1/politics/elections?electionType=LOK_SABHA&year=2024"
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.elections.length, 1);

    // DataSource deletion blocked while referenced
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Merged date update validation against existing pollingEndDate
    const badPatch = await request(app)
      .patch(`/api/v1/admin/politics/elections/${election._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ countingDate: "2024-05-15T00:00:00.000Z" });
    assert.equal(badPatch.status, 400);

    // Substantive update resets verification
    const editRes = await request(app)
      .patch(`/api/v1/admin/politics/elections/${election._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ phase: "7 Phases" });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.election.verificationStatus, "PENDING");

    // Referenced election cannot be deleted
    const constituency = await Constituency.create({
      name: "Pune",
      slug: "mh-pune",
      constituencyCode: "PC-34",
      constituencyType: "LOK_SABHA",
      state: "Maharashtra",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/pune",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const resDoc = await ElectionResult.create({
      election: election._id,
      constituency: constituency._id,
      candidateName: "Candidate One",
      partyNameSnapshot: "Independent",
      totalVotes: 500000,
      position: 1,
      winningStatus: "WON",
      sourceName: "ECI Results",
      sourceUrl: "https://results.eci.gov.in/pune",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const blockedDel = await request(app)
      .delete(`/api/v1/admin/politics/elections/${election._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(blockedDel.status, 409);

    await ElectionResult.findByIdAndDelete(resDoc._id);
    const okDel = await request(app)
      .delete(`/api/v1/admin/politics/elections/${election._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(okDel.status, 200);
  });
});

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_politics";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_politics_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: Constituency } = await import("../src/models/Constituency.js");
const { default: PoliticianProfile } = await import("../src/models/PoliticianProfile.js");
const { default: Election } = await import("../src/models/Election.js");
const { default: ElectionResult } = await import("../src/models/ElectionResult.js");
const { default: ParliamentaryRecord } = await import("../src/models/ParliamentaryRecord.js");
const { default: GovernmentPolicy } = await import("../src/models/GovernmentPolicy.js");
const { seedPoliticsReference } = await import("../src/services/politicsService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Politics Overview & Module Integration", () => {
  let adminUser;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Constituency.syncIndexes(),
      PoliticianProfile.syncIndexes(),
      Election.syncIndexes(),
      ElectionResult.syncIndexes(),
      ParliamentaryRecord.syncIndexes(),
      GovernmentPolicy.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      Election.deleteMany({}),
      ElectionResult.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
      GovernmentPolicy.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Overview Admin",
      email: "overviewadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Constituency.deleteMany({}),
      PoliticianProfile.deleteMany({}),
      Election.deleteMany({}),
      ElectionResult.deleteMany({}),
      ParliamentaryRecord.deleteMany({}),
      GovernmentPolicy.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("returns dataAvailable=false when empty and never inserts unverified data via seedPoliticsReference", async () => {
    const seedRes1 = await seedPoliticsReference();
    const seedRes2 = await seedPoliticsReference();
    assert.equal(seedRes1.seeded, false);
    assert.equal(seedRes2.seeded, false);

    const overviewRes = await request(app).get("/api/v1/politics/overview");
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.body.data.dataAvailable, false);
    assert.deepEqual(overviewRes.body.data.availableCategories, []);
    assert.deepEqual(overviewRes.body.data.parties, []);
    assert.deepEqual(overviewRes.body.data.representatives, []);
    assert.deepEqual(overviewRes.body.data.latestElections, []);
    assert.deepEqual(overviewRes.body.data.parliamentaryActivity, []);
    assert.deepEqual(overviewRes.body.data.governmentPolicies, []);

    const healthRes = await request(app).get("/api/v1/health");
    assert.equal(healthRes.status, 200);
  });

  it("returns only verified active records in /overview and validates invalid parameters", async () => {
    const verifiedAt = new Date();

    const party = await PoliticalParty.create({
      name: "Verified Party",
      slug: "verified-party",
      description: "Verified national party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/vp",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await PoliticalParty.create({
      name: "Unverified Draft Party",
      slug: "unverified-draft-party",
      description: "Should not appear publicly",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/udp",
      isActive: true,
      verificationStatus: "UNVERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const constituency = await Constituency.create({
      name: "Jaipur",
      slug: "rj-jaipur",
      constituencyCode: "PC-07",
      constituencyType: "LOK_SABHA",
      state: "Rajasthan",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/jaipur",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const politician = await PoliticianProfile.create({
      fullName: "Sunita Sharma",
      slug: "sunita-sharma",
      biography: "Verified MP profile",
      politicalParty: party._id,
      constituency: constituency._id,
      state: "Rajasthan",
      house: "LOK_SABHA",
      memberType: "MP",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ls/sunita",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await Election.create({
      name: "General Election 2024",
      slug: "general-election-2024",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ge-2024",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await ParliamentaryRecord.create({
      politician: politician._id,
      politicianNameSnapshot: politician.fullName,
      house: "LOK_SABHA",
      session: "Monsoon Session 2024",
      recordType: "DEBATE",
      subject: "Finance Bill Discussion",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ls/debate/fb-2024",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await GovernmentPolicy.create({
      title: "Clean Mobility Mission Framework",
      slug: "clean-mobility-mission-framework",
      summary: "Government EV manufacturing and charging framework.",
      implementingMinistry: "Ministry of Heavy Industries",
      policyType: "NATIONAL_POLICY",
      governmentLevel: "CENTRAL",
      policyStatus: "IN_IMPLEMENTATION",
      sourceName: "PIB",
      sourceUrl: "https://pib.gov.in/cmmf",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const res = await request(app).get("/api/v1/politics/overview");
    assert.equal(res.status, 200);
    assert.equal(res.body.data.dataAvailable, true);
    assert.equal(res.body.data.parties.length, 1);
    assert.equal(res.body.data.parties[0].name, "Verified Party");
    assert.equal(res.body.data.parties[0].createdBy, undefined);
    assert.equal(res.body.data.representatives.length, 1);
    assert.equal(res.body.data.latestElections.length, 1);
    assert.equal(res.body.data.parliamentaryActivity.length, 1);
    assert.equal(res.body.data.governmentPolicies.length, 1);

    // Invalid parameters return 400
    const badId = await request(app).get("/api/v1/politics/results/not-an-object-id");
    assert.equal(badId.status, 400);

    const adminToken = signAccessToken(adminUser);
    const badQuery = await request(app)
      .get("/api/v1/admin/politics/parties?limit=999")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(badQuery.status, 400);
  });

  it("enforces DataSource 409 deletion protection independently across all 7 Phase 8 collections and allows deleting unreferenced DataSource", async () => {
    const adminToken = signAccessToken(adminUser);

    const makeDs = async (suffix) =>
      DataSource.create({
        name: `Independent DS ${suffix}`,
        organization: "Primary Statistical Source",
        sourceType: "GOVERNMENT",
        website: `https://example.gov.in/${suffix}`,
      });

    // Base referenced entities created with separate sources so each Phase 8 collection is tested independently
    const dsParty = await makeDs("party");
    const party = await PoliticalParty.create({
      name: "DS Guard Party",
      slug: "ds-guard-party",
      description: "Test party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ds-party",
      dataSource: dsParty._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsConst = await makeDs("constituency");
    const constituency = await Constituency.create({
      name: "DS Guard Constituency",
      slug: "ds-guard-constituency",
      constituencyCode: "PC-99",
      constituencyType: "LOK_SABHA",
      state: "Kerala",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ds-const",
      dataSource: dsConst._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsPol = await makeDs("politician");
    const politician = await PoliticianProfile.create({
      fullName: "DS Guard MP",
      slug: "ds-guard-mp",
      biography: "Test politician",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ds-mp",
      dataSource: dsPol._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsElection = await makeDs("election");
    const election = await Election.create({
      name: "DS Guard Election 2024",
      slug: "ds-guard-election-2024",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ds-elec",
      dataSource: dsElection._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsResult = await makeDs("result");
    const result = await ElectionResult.create({
      election: election._id,
      constituency: constituency._id,
      candidateName: "DS Guard Candidate",
      partyNameSnapshot: "Independent",
      totalVotes: 250000,
      position: 1,
      winningStatus: "WON",
      sourceName: "ECI",
      sourceUrl: "https://results.eci.gov.in/ds-res",
      dataSource: dsResult._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsParl = await makeDs("parliament");
    const parl = await ParliamentaryRecord.create({
      politician: politician._id,
      politicianNameSnapshot: politician.fullName,
      house: "LOK_SABHA",
      session: "Budget Session 2024",
      recordType: "QUESTION",
      subject: "DS Guard Question",
      sourceName: "Digital Sansad",
      sourceUrl: "https://sansad.in/ds-q",
      dataSource: dsParl._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const dsPolicy = await makeDs("policy");
    const policy = await GovernmentPolicy.create({
      title: "DS Guard Policy 2024",
      slug: "ds-guard-policy-2024",
      summary: "Test policy",
      implementingMinistry: "Ministry of Finance",
      sourceName: "PIB",
      sourceUrl: "https://pib.gov.in/ds-pol",
      dataSource: dsPolicy._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    for (const ds of [dsParty, dsConst, dsPol, dsElection, dsResult, dsParl, dsPolicy]) {
      const res = await request(app)
        .delete(`/api/v1/admin/data-sources/${ds._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      assert.equal(res.status, 409);
    }

    const dsUnref = await makeDs("unreferenced");
    const delUnref = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsUnref._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delUnref.status, 200);

    // Clean up referencing documents -> all 7 DataSources become deletable
    await Promise.all([
      GovernmentPolicy.findByIdAndDelete(policy._id),
      ParliamentaryRecord.findByIdAndDelete(parl._id),
      ElectionResult.findByIdAndDelete(result._id),
      Election.findByIdAndDelete(election._id),
      PoliticianProfile.findByIdAndDelete(politician._id),
      Constituency.findByIdAndDelete(constituency._id),
      PoliticalParty.findByIdAndDelete(party._id),
    ]);
    const delAfter = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsPolicy._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delAfter.status, 200);
  });
});

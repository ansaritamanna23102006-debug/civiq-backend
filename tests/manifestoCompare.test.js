import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_compare";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_compare_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: Election } = await import("../src/models/Election.js");
const { default: PartyManifesto } = await import("../src/models/PartyManifesto.js");
const { default: ManifestoPromise } = await import("../src/models/ManifestoPromise.js");
const { default: PromiseComparison } = await import("../src/models/PromiseComparison.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 9 — Neutral Manifesto Comparison API", () => {
  let adminUser;
  let adminToken;
  let partyA;
  let partyB;
  let partyNoManifesto;
  let election;
  let promiseA;
  let promiseB;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Election.syncIndexes(),
      PartyManifesto.syncIndexes(),
      ManifestoPromise.syncIndexes(),
      PromiseComparison.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Election.deleteMany({}),
      PartyManifesto.deleteMany({}),
      ManifestoPromise.deleteMany({}),
      PromiseComparison.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Compare Admin",
      email: "cmpadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(adminUser);

    partyA = await PoliticalParty.create({
      name: "Compare Party One",
      slug: "compare-party-one",
      abbreviation: "CP1",
      description: "First comparison party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/cp1",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    partyB = await PoliticalParty.create({
      name: "Compare Party Two",
      slug: "compare-party-two",
      abbreviation: "CP2",
      description: "Second comparison party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/cp2",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    partyNoManifesto = await PoliticalParty.create({
      name: "Party Without Manifesto",
      slug: "party-no-manifesto",
      abbreviation: "PNM",
      description: "No verified manifesto yet",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/pnm",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    election = await Election.create({
      name: "Comparison Election 2024",
      slug: "comparison-election-2024",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/cmp-2024",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const mA = await PartyManifesto.create({
      title: "CP1 Manifesto 2024",
      slug: "cp1-manifesto-2024",
      politicalParty: partyA._id,
      election: election._id,
      electionYear: 2024,
      manifestoVersion: "v1",
      summary: "CP1 manifesto commitments",
      sourceName: "CP1 Portal",
      sourceUrl: "https://cp1.example.org/manifesto",
      status: "PUBLISHED",
      publishedAt: new Date(),
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const mB = await PartyManifesto.create({
      title: "CP2 Manifesto 2024",
      slug: "cp2-manifesto-2024",
      politicalParty: partyB._id,
      election: election._id,
      electionYear: 2024,
      manifestoVersion: "v1",
      summary: "CP2 manifesto commitments",
      sourceName: "CP2 Portal",
      sourceUrl: "https://cp2.example.org/manifesto",
      status: "PUBLISHED",
      publishedAt: new Date(),
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    promiseA = await ManifestoPromise.create({
      manifesto: mA._id,
      politicalParty: partyA._id,
      election: election._id,
      title: "Expand Higher Education Scholarships",
      slug: "cp1-higher-ed-scholarships",
      description: "Double scholarship stipends for STEM undergraduates.",
      category: "EDUCATION",
      measurableTarget: "10 lakh students",
      targetValue: 1000000,
      targetUnit: "Students",
      sourceQuote: "We will extend STEM scholarships to 10 lakh students.",
      sourceUrl: "https://cp1.example.org/manifesto#edu",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    promiseB = await ManifestoPromise.create({
      manifesto: mB._id,
      politicalParty: partyB._id,
      election: election._id,
      title: "University Research Fellowships",
      slug: "cp2-research-fellowships",
      description: "Create undergraduate and postgraduate research grants.",
      category: "EDUCATION",
      sourceQuote: "We commit to expanding university research fellowships nationwide.",
      sourceUrl: "https://cp2.example.org/manifesto#edu",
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
      PoliticalParty.deleteMany({}),
      Election.deleteMany({}),
      PartyManifesto.deleteMany({}),
      ManifestoPromise.deleteMany({}),
      PromiseComparison.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("compares parties neutrally without ranking, handles missing manifestos honestly, and exposes only verified equivalence mappings", async () => {
    // Reject invalid/single partyIds and non-existent parties
    assert.equal(
      (await request(app).get(`/api/v1/manifestos/compare?partyIds=${partyA._id}`)).status,
      400
    );
    assert.equal(
      (await request(app).get("/api/v1/manifestos/compare?partyIds=bad1,bad2")).status,
      400
    );
    assert.equal(
      (
        await request(app).get(
          `/api/v1/manifestos/compare?partyIds=${partyA._id},64b000000000000000000099`
        )
      ).status,
      404
    );

    // Create unverified equivalence mapping -> must NOT appear publicly until VERIFIED
    const mapRes = await request(app)
      .post("/api/v1/admin/manifestos/comparisons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        topicTitle: "Higher Education Financial Support & Fellowships",
        category: "EDUCATION",
        electionYear: 2024,
        promises: [String(promiseA._id), String(promiseB._id)],
        methodology: "Manual semantic review comparing higher-education student support schemes.",
        sourceName: "CIVIQ Editorial Review",
        sourceUrl: "https://civiq.example.org/methodology/education-2024",
      });
    assert.equal(mapRes.status, 201);
    const mapId = mapRes.body.data.comparison._id;

    const beforeVerify = await request(app).get(
      `/api/v1/manifestos/compare?partyIds=${partyA._id},${partyB._id}&category=EDUCATION`
    );
    assert.equal(beforeVerify.status, 200);
    assert.equal(beforeVerify.body.data.equivalentPromiseGroups.length, 0);

    // Verify equivalence mapping -> appears in comparison
    await request(app)
      .patch(`/api/v1/admin/manifestos/comparisons/${mapId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const cmpRes = await request(app).get(
      `/api/v1/manifestos/compare?partyIds=${partyA._id},${partyB._id},${partyNoManifesto._id}&category=EDUCATION`
    );
    assert.equal(cmpRes.status, 200);
    const data = cmpRes.body.data;
    assert.equal(data.partyComparisons.length, 3);
    assert.equal(data.partyComparisons[0].promiseCount, 1);
    assert.equal(data.partyComparisons[1].promises[0].progressPercentage, null);
    assert.equal(data.partyComparisons[2].dataAvailable, false);
    assert.equal(data.partyComparisons[2].promises.length, 0);
    assert.equal(data.equivalentPromiseGroups.length, 1);
    assert.equal(data.scores, undefined);
    assert.equal(data.ranking, undefined);
  });
});

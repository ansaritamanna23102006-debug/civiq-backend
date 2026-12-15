import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_manifesto";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_manifesto_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: Election } = await import("../src/models/Election.js");
const { default: PartyManifesto } = await import("../src/models/PartyManifesto.js");
const { default: ManifestoPromise } = await import("../src/models/ManifestoPromise.js");
const { seedManifestoReference } = await import("../src/services/manifestoService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 9 — Party Manifestos", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let party;
  let election;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Election.syncIndexes(),
      PartyManifesto.syncIndexes(),
      ManifestoPromise.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      Election.deleteMany({}),
      PartyManifesto.deleteMany({}),
      ManifestoPromise.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Manifesto Admin",
      email: "manadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Manifesto User",
      email: "manuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Official Party Manifesto Archive",
      organization: "ECI & Party Portal",
      sourceType: "GOVERNMENT",
      website: "https://eci.gov.in",
    });

    party = await PoliticalParty.create({
      name: "National Demo Party",
      slug: "national-demo-party",
      abbreviation: "NDP",
      description: "Test registered political party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ndp",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    election = await Election.create({
      name: "Lok Sabha Election 2024",
      slug: "lok-sabha-2024",
      electionType: "LOK_SABHA",
      electionYear: 2024,
      status: "COMPLETED",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/ls-2024",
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
      Election.deleteMany({}),
      PartyManifesto.deleteMany({}),
      ManifestoPromise.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces RBAC, validates references, prevents duplicate party-election versions, and guards seeding", async () => {
    const seedRes1 = await seedManifestoReference();
    const seedRes2 = await seedManifestoReference();
    assert.equal(seedRes1.seeded, false);
    assert.equal(seedRes2.seeded, false);

    const payload = {
      title: "National Demo Party Sankalp 2024",
      politicalParty: String(party._id),
      election: String(election._id),
      electionYear: 2024,
      manifestoVersion: "v1",
      summary: "Published policy commitments across education, healthcare, and infrastructure.",
      documentUrl: "https://ndp.org.in/manifesto-2024.pdf",
      documentSource: "Official Party Portal",
      dataSource: String(dataSource._id),
      language: "English",
      categories: ["EDUCATION", "HEALTHCARE"],
      sourceName: "NDP Official Document",
      sourceUrl: "https://ndp.org.in/manifesto-2024",
    };

    assert.equal(
      (await request(app).post("/api/v1/admin/manifestos").send(payload)).status,
      401
    );
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/manifestos")
          .set("Authorization", `Bearer ${userToken}`)
          .send(payload)
      ).status,
      403
    );

    // Mass-assignment blocked
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/manifestos")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...payload, verificationStatus: "VERIFIED" })
      ).status,
      400
    );

    // Missing party/election rejected
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/manifestos")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...payload, politicalParty: "64b000000000000000000011" })
      ).status,
      404
    );
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/manifestos")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...payload, election: "64b000000000000000000022" })
      ).status,
      404
    );

    const createRes = await request(app)
      .post("/api/v1/admin/manifestos")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(createRes.status, 201);

    // Duplicate (party, election, same version) rejected with 409
    const dupRes = await request(app)
      .post("/api/v1/admin/manifestos")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(dupRes.status, 409);

    // Explicit separate version v2 allowed
    const v2Res = await request(app)
      .post("/api/v1/admin/manifestos")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, title: "National Demo Party Addendum 2024", manifestoVersion: "v2" });
    assert.equal(v2Res.status, 201);
  });

  it("verifies, publishes, filters, snapshots versionHistory on edits, guards published deletion, and protects DataSource", async () => {
    const createRes = await request(app)
      .post("/api/v1/admin/manifestos")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "NDP 2024 Citizen Charter",
        politicalParty: String(party._id),
        election: String(election._id),
        summary: "Economic, education, and environmental commitments.",
        dataSource: String(dataSource._id),
        categories: ["ECONOMY", "ENVIRONMENT"],
        sourceName: "Official Party Website",
        sourceUrl: "https://ndp.org.in/charter-2024",
      });
    assert.equal(createRes.status, 201);
    const manifesto = createRes.body.data.manifesto;

    // Cannot publish before verifying
    const earlyPublish = await request(app)
      .post(`/api/v1/admin/manifestos/${manifesto._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(earlyPublish.status, 400);

    // DataSource protected while manifesto references it
    const dsBlocked = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsBlocked.status, 409);

    // Verify & publish
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/manifestos/${manifesto._id}/verify`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ verificationStatus: "VERIFIED" })
      ).status,
      200
    );

    // Verified but still DRAFT remains hidden publicly
    assert.equal((await request(app).get("/api/v1/manifestos")).body.data.manifestos.length, 0);

    const pubRes = await request(app)
      .post(`/api/v1/admin/manifestos/${manifesto._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pubRes.status, 200);

    // Public list, filters, and slug detail
    const pubList = await request(app).get(
      `/api/v1/manifestos?party=${party.slug}&electionYear=2024&category=ECONOMY`
    );
    assert.equal(pubList.status, 200);
    assert.equal(pubList.body.data.manifestos.length, 1);
    assert.equal(pubList.body.data.manifestos[0].createdBy, undefined);

    const detail = await request(app).get(`/api/v1/manifestos/${manifesto.slug}`);
    assert.equal(detail.status, 200);

    // Published manifesto cannot be deleted directly (409)
    const delPublished = await request(app)
      .delete(`/api/v1/admin/manifestos/${manifesto._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delPublished.status, 409);

    // Substantive edit records versionHistory, resets verificationStatus, and hides from public
    const editRes = await request(app)
      .patch(`/api/v1/admin/manifestos/${manifesto._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ manifestoVersion: "v1.1", summary: "Clarified chapter summaries." });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.manifesto.verificationStatus, "PENDING");
    assert.equal(editRes.body.data.manifesto.versionHistory.length, 1);
    assert.equal(
      (await request(app).get(`/api/v1/manifestos/${manifesto.slug}`)).status,
      404
    );

    // Create & verify a child promise while manifesto is published, then archive manifesto -> hides child promises publicly and prevents orphan deletion
    await request(app)
      .post(`/api/v1/admin/manifestos/${manifesto._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/manifestos/${manifesto._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const childPromRes = await request(app)
      .post("/api/v1/admin/promises")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        manifesto: String(manifesto._id),
        title: "Expand Solar Microgrids in Villages",
        description: "Install solar microgrids across off-grid habitations.",
        category: "ENVIRONMENT",
        sourceQuote: "We pledge solar microgrids in off-grid villages.",
        sourceUrl: "https://ndp.org.in/charter-2024#solar",
      });
    assert.equal(childPromRes.status, 201);
    const childPromId = childPromRes.body.data.promise._id;
    await request(app)
      .post(`/api/v1/admin/promises/${childPromId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    assert.equal((await request(app).get(`/api/v1/promises/${childPromId}`)).status, 200);

    // Archive succeeds -> hides manifesto AND hides child promise from /promises, /promises/:id, /evidence, /history
    const archRes = await request(app)
      .post(`/api/v1/admin/manifestos/${manifesto._id}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(archRes.status, 200);
    assert.equal(archRes.body.data.manifesto.status, "ARCHIVED");

    assert.equal((await request(app).get(`/api/v1/manifestos/${manifesto.slug}`)).status, 404);
    assert.equal((await request(app).get("/api/v1/promises")).body.data.promises.length, 0);
    assert.equal((await request(app).get(`/api/v1/promises/${childPromId}`)).status, 404);
    assert.equal((await request(app).get(`/api/v1/promises/${childPromId}/evidence`)).status, 404);
    assert.equal((await request(app).get(`/api/v1/promises/${childPromId}/history`)).status, 404);

    // Archived manifesto still referenced by promises cannot be deleted (409 prevents orphaned promises)
    const delWithPromises = await request(app)
      .delete(`/api/v1/admin/manifestos/${manifesto._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delWithPromises.status, 409);

    // Admin promises endpoint retains intact manifesto link
    const adminProms = await request(app)
      .get("/api/v1/admin/promises")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminProms.status, 200);
    assert.equal(String(adminProms.body.data.promises[0].manifesto._id), String(manifesto._id));
  });
});

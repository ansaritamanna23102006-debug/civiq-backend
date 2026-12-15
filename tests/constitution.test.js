import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_constitution";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_const_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: ConstitutionProvision } = await import("../src/models/ConstitutionProvision.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 11 — Constitution Provisions, Inserted IDs & Amendments", () => {
  let adminToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      ConstitutionProvision.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      ConstitutionProvision.deleteMany({}),
    ]);
    const admin = await User.create({
      fullName: "Const Admin",
      email: "constadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(admin);
    dataSource = await DataSource.create({
      name: "India Code Legislative Portal",
      organization: "Ministry of Law and Justice",
      sourceType: "GOVERNMENT",
      website: "https://indiacode.nic.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      ConstitutionProvision.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("handles empty constitution overview cleanly and rejects invalid source URLs", async () => {
    const ov = await request(app).get("/api/v1/constitution");
    assert.equal(ov.status, 200);
    assert.equal(ov.body.data.dataAvailable, false);

    const badSrc = await request(app)
      .post("/api/v1/admin/constitution")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        provisionType: "ARTICLE",
        articleNumber: "21A",
        originalText: "Official text placeholder",
        sourceReferences: [{ sourceName: "Invalid", sourceUrl: "ftp://bad-url.org" }],
      });
    assert.equal(badSrc.status, 400);
  });

  it("supports inserted alphanumeric identifiers (21A, 239AA), keeps originalText separate, preserves amendment & version history, and protects DataSource", async () => {
    const art21A = await request(app)
      .post("/api/v1/admin/constitution")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        provisionType: "ARTICLE",
        partNumber: "III",
        partTitle: "Fundamental Rights",
        articleNumber: "21A",
        articleTitle: "Right to education",
        legalStatus: "INSERTED",
        originalText:
          "The State shall provide free and compulsory education to all children of the age of six to fourteen years in such manner as the State may, by law, determine.",
        simplifiedExplanation: "Guarantees free and compulsory elementary education for ages 6 to 14.",
        amendmentReferences: ["86th Amendment Act, 2002"],
        amendmentHistory: [
          {
            amendmentNumber: "86th",
            amendmentTitle: "Constitution (Eighty-sixth Amendment) Act, 2002",
            amendmentYear: 2002,
            changeType: "INSERTED",
            summary: "Inserted Article 21A as a Fundamental Right.",
            sourceName: "India Code",
            sourceUrl: "https://indiacode.nic.in/86th-amendment",
          },
        ],
        dataSources: [String(dataSource._id)],
        sourceReferences: [{ sourceName: "Constitution of India (Official)", sourceUrl: "https://legislative.gov.in" }],
      });
    assert.equal(art21A.status, 201);
    const id21A = art21A.body.data.provision._id;

    const art239AA = await request(app)
      .post("/api/v1/admin/constitution")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        provisionType: "ARTICLE",
        partNumber: "VIII",
        partTitle: "The Union Territories",
        articleNumber: "239AA",
        articleTitle: "Special provisions with respect to Delhi",
        legalStatus: "INSERTED",
        originalText: "Official provision text placeholder for Article 239AA.",
        sourceReferences: [{ sourceName: "Legislative Dept", sourceUrl: "https://legislative.gov.in" }],
      });
    assert.equal(art239AA.status, 201);

    // Unverified hidden publicly
    assert.equal((await request(app).get("/api/v1/constitution/articles/21A")).status, 404);

    // Verify & publish 21A
    await request(app)
      .post(`/api/v1/admin/constitution/${id21A}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/constitution/${id21A}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    // Lookup by string "21A" and history
    const pub21A = await request(app).get("/api/v1/constitution/articles/21A");
    assert.equal(pub21A.status, 200);
    assert.equal(pub21A.body.data.provision.articleNumber, "21A");
    assert.equal(pub21A.body.data.provision.legalStatus, "INSERTED");
    assert.equal(pub21A.body.data.provision.versionHistory, undefined);
    assert.ok(pub21A.body.data.provision.originalText !== pub21A.body.data.provision.simplifiedExplanation);

    const hist21A = await request(app).get("/api/v1/constitution/articles/21A/history");
    assert.equal(hist21A.status, 200);
    assert.equal(hist21A.body.data.amendmentHistory.length, 1);

    // Substantive edit creates versionHistory entry & hides until re-verified; public history omits recordedBy user ID
    const editRes = await request(app)
      .patch(`/api/v1/admin/constitution/${id21A}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ simplifiedExplanation: "Revised simplified explanation for citizens." });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.provision.versionNumber, 2);
    assert.equal(editRes.body.data.provision.versionHistory.length, 1);
    assert.equal(editRes.body.data.provision.verificationStatus, "PENDING");
    assert.equal((await request(app).get("/api/v1/constitution/articles/21A")).status, 404);

    // Re-verify & re-publish 21A and verify versionHistory strips internal recordedBy User ID
    await request(app)
      .post(`/api/v1/admin/constitution/${id21A}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/constitution/${id21A}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    const histAfterEdit = await request(app).get("/api/v1/constitution/articles/21A/history");
    assert.equal(histAfterEdit.status, 200);
    assert.equal(histAfterEdit.body.data.versionHistory.length, 1);
    assert.equal(histAfterEdit.body.data.versionHistory[0].recordedBy, undefined);

    // REPEALED provision tracked distinctly in overview & filtered queries
    const art31 = await request(app)
      .post("/api/v1/admin/constitution")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        provisionType: "ARTICLE",
        partNumber: "III",
        articleNumber: "31",
        articleTitle: "Compulsory acquisition of property [Repealed]",
        legalStatus: "REPEALED",
        repealingActReference: "44th Amendment Act, 1978",
        originalText: "Historical repealed Article 31 text.",
        sourceReferences: [{ sourceName: "India Code", sourceUrl: "https://indiacode.nic.in" }],
      });
    assert.equal(art31.status, 201);
    await request(app)
      .post(`/api/v1/admin/constitution/${art31.body.data.provision._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/constitution/${art31.body.data.provision._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const ov = await request(app).get("/api/v1/constitution");
    assert.equal(ov.body.data.counts.repealedCount, 1);

    // DataSource deletion blocked 409
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
  });
});

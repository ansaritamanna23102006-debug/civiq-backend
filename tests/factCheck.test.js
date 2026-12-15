import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_factcheck";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_factcheck_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const { default: FactCheck, FACT_CHECK_VERDICTS } = await import("../src/models/FactCheck.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 9 — Fact-Checking Lifecycle & Security", () => {
  let creatorAdmin;
  let reviewerAdmin;
  let creatorToken;
  let reviewerToken;
  let userToken;
  let dataSource;
  let party;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      FactCheck.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      FactCheck.deleteMany({}),
    ]);

    creatorAdmin = await User.create({
      fullName: "FactCheck Creator Admin",
      email: "fccreator@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    reviewerAdmin = await User.create({
      fullName: "FactCheck Reviewer Admin",
      email: "fcreviewer@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Public Reader",
      email: "fcuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });

    creatorToken = signAccessToken(creatorAdmin);
    reviewerToken = signAccessToken(reviewerAdmin);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "RBI Database on Indian Economy",
      organization: "Reserve Bank of India",
      sourceType: "GOVERNMENT",
      website: "https://dbie.rbi.org.in",
    });

    party = await PoliticalParty.create({
      name: "Test Party FC",
      slug: "test-party-fc",
      abbreviation: "TPF",
      description: "Test party for fact-check reference",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/tpf",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: reviewerAdmin._id,
      verifiedAt: new Date(),
      createdBy: creatorAdmin._id,
      updatedBy: creatorAdmin._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      PoliticalParty.deleteMany({}),
      FactCheck.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces full lifecycle, blocks self-verification, tracks reviewHistory, and validates verdicts/security", async () => {
    const fcPayload = {
      claim: "National FX reserves crossed USD 600 billion in FY 2023-24.",
      claimDescription: "Public statement made at economic policy press briefing.",
      claimantName: "Public Official A",
      claimantRole: "Spokesperson",
      politicalParty: String(party._id),
      claimDate: "2024-04-10T00:00:00.000Z",
      claimSourceUrl: "https://pib.gov.in/briefing-fx",
      claimCategory: "ECONOMY",
      context: "Press briefing discussing external sector balances.",
      investigationSummary: "Cross-checked weekly statistical supplement figures from RBI.",
      methodology: "Compared stated figure against official RBI Weekly Statistical Supplement tables.",
      verdict: "TRUE",
      verdictExplanation: "RBI official weekly data confirms FX reserves exceeded USD 600B.",
      sourceReferences: [
        { sourceName: "RBI WSS Data", sourceUrl: "https://rbi.org.in/wss-fy24" },
      ],
      dataSource: String(dataSource._id),
    };

    assert.equal(
      (await request(app).post("/api/v1/admin/fact-checks").send(fcPayload)).status,
      401
    );
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/fact-checks")
          .set("Authorization", `Bearer ${userToken}`)
          .send(fcPayload)
      ).status,
      403
    );

    // Invalid verdict / missing claimSourceUrl rejected
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/fact-checks")
          .set("Authorization", `Bearer ${creatorToken}`)
          .send({ ...fcPayload, verdict: "COMPLETELY_FAKE" })
      ).status,
      400
    );
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/fact-checks")
          .set("Authorization", `Bearer ${creatorToken}`)
          .send({ ...fcPayload, claimSourceUrl: "" })
      ).status,
      400
    );

    const createRes = await request(app)
      .post("/api/v1/admin/fact-checks")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send(fcPayload);
    assert.equal(createRes.status, 201);
    const fc = createRes.body.data.factCheck;

    // Cannot publish before review & verification
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/fact-checks/${fc._id}/publish`)
          .set("Authorization", `Bearer ${reviewerToken}`)
          .send({})
      ).status,
      400
    );

    // Submit for review (DRAFT -> UNDER_REVIEW)
    const subRes = await request(app)
      .post(`/api/v1/admin/fact-checks/${fc._id}/submit-review`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ reason: "Ready for second reviewer verification" });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.body.data.factCheck.workflowStatus, "UNDER_REVIEW");

    // Creator self-verification blocked with 403
    const selfVerify = await request(app)
      .post(`/api/v1/admin/fact-checks/${fc._id}/verify`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ reason: "Self approval should fail" });
    assert.equal(selfVerify.status, 403);

    // Independent second ADMIN verifies -> VERIFIED
    const verifyRes = await request(app)
      .post(`/api/v1/admin/fact-checks/${fc._id}/verify`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({ reason: "Checked against RBI primary table" });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.factCheck.workflowStatus, "VERIFIED");

    // Verified but not yet PUBLISHED remains hidden publicly
    assert.equal((await request(app).get("/api/v1/fact-checks")).body.data.factChecks.length, 0);

    // Publish -> visible publicly without internal audit fields
    const pubRes = await request(app)
      .post(`/api/v1/admin/fact-checks/${fc._id}/publish`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});
    assert.equal(pubRes.status, 200);

    const listPub = await request(app).get("/api/v1/fact-checks?claimCategory=ECONOMY&verdict=TRUE");
    assert.equal(listPub.status, 200);
    assert.equal(listPub.body.data.factChecks.length, 1);
    assert.equal(listPub.body.data.factChecks[0].createdBy, undefined);
    assert.equal(listPub.body.data.factChecks[0].reviewedBy, undefined);

    const detailPub = await request(app).get(`/api/v1/fact-checks/${fc.slug}`);
    assert.equal(detailPub.status, 200);
    assert.equal(detailPub.body.data.factCheck.reviewHistory[0].reviewer, undefined);

    // DataSource deletion blocked while FactCheck references it
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
          .set("Authorization", `Bearer ${creatorToken}`)
      ).status,
      409
    );

    // Substantive update after publish resets to NEEDS_REVISION/PENDING, logs reviewHistory, hides publicly
    const editRes = await request(app)
      .patch(`/api/v1/admin/fact-checks/${fc._id}`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ verdict: "MOSTLY_TRUE", verdictExplanation: "Added seasonal footnote precision." });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.factCheck.workflowStatus, "NEEDS_REVISION");
    assert.equal(editRes.body.data.factCheck.verificationStatus, "PENDING");
    assert.equal(editRes.body.data.factCheck.reviewHistory.length, 4);
    assert.equal((await request(app).get(`/api/v1/fact-checks/${fc.slug}`)).status, 404);
  });

  it("supports all 8 verdicts cleanly and keeps UNVERIFIABLE distinct from FALSE", async () => {
    for (const verdict of FACT_CHECK_VERDICTS) {
      const isUnverifiable = verdict === "UNVERIFIABLE";
      const createRes = await request(app)
        .post("/api/v1/admin/fact-checks")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          claim: `Sample claim evaluated for verdict ${verdict} in public archive`,
          claimDescription: `Context for claim under ${verdict}.`,
          claimantName: "Official Speaker",
          claimSourceUrl: "https://pib.gov.in/sample-claim",
          claimCategory: "GOVERNANCE",
          investigationSummary: isUnverifiable
            ? "Primary dataset has not been publicly released."
            : "Cross-checked official records.",
          methodology: "Primary source cross-verification.",
          verdict,
          verdictExplanation: isUnverifiable
            ? "Insufficient public data exists to prove or disprove the statement."
            : `Assessment explanation for ${verdict}.`,
          sourceReferences: isUnverifiable
            ? []
            : [{ sourceName: "Official Portal", sourceUrl: "https://india.gov.in/doc" }],
        });
      assert.equal(createRes.status, 201);
      const id = createRes.body.data.factCheck._id;

      await request(app)
        .post(`/api/v1/admin/fact-checks/${id}/submit-review`)
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({});

      const vRes = await request(app)
        .post(`/api/v1/admin/fact-checks/${id}/verify`)
        .set("Authorization", `Bearer ${reviewerToken}`)
        .send({});
      assert.equal(vRes.status, 200);
      assert.equal(vRes.body.data.factCheck.verdict, verdict);

      const pRes = await request(app)
        .post(`/api/v1/admin/fact-checks/${id}/publish`)
        .set("Authorization", `Bearer ${reviewerToken}`)
        .send({});
      assert.equal(pRes.status, 200);
    }

    // Confirm FALSE cannot be verified without external/primary source evidence, unlike UNVERIFIABLE
    const badFalseRes = await request(app)
      .post("/api/v1/admin/fact-checks")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        claim: "Unsupported FALSE claim lacking any evidence reference",
        claimDescription: "Should fail verification when verdict=FALSE without citations.",
        claimantName: "Speaker X",
        claimSourceUrl: "https://pib.gov.in/claim-x",
        investigationSummary: "Checked.",
        methodology: "Methodology.",
        verdict: "FALSE",
        verdictExplanation: "Missing source references.",
        sourceReferences: [],
      });
    assert.equal(badFalseRes.status, 201);
    const badId = badFalseRes.body.data.factCheck._id;
    await request(app)
      .post(`/api/v1/admin/fact-checks/${badId}/submit-review`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({});
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/fact-checks/${badId}/verify`)
          .set("Authorization", `Bearer ${reviewerToken}`)
          .send({})
      ).status,
      400
    );

    // Reject & archive workflow
    const rejRes = await request(app)
      .post(`/api/v1/admin/fact-checks/${badId}/reject`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({ reason: "Citations required for FALSE verdict" });
    assert.equal(rejRes.status, 200);
    assert.equal(rejRes.body.data.factCheck.workflowStatus, "REJECTED");

    const archRes = await request(app)
      .post(`/api/v1/admin/fact-checks/${badId}/archive`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});
    assert.equal(archRes.status, 200);
    assert.equal(archRes.body.data.factCheck.workflowStatus, "ARCHIVED");
  });

  it("preserves immutable publishedVersions snapshot on post-publication edits and recovers historical version cleanly", async () => {
    const fcRes = await request(app)
      .post("/api/v1/admin/fact-checks")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        claim: "Initial published claim wording for audit snapshot test.",
        claimDescription: "Claim context recorded before publication.",
        claimantName: "Ministry Spokesperson",
        claimSourceUrl: "https://pib.gov.in/initial-claim",
        claimCategory: "ECONOMY",
        investigationSummary: "Initial RBI data verification summary.",
        methodology: "Initial table comparison methodology.",
        verdict: "TRUE",
        verdictExplanation: "Confirmed by RBI annual publication.",
        sourceReferences: [{ sourceName: "RBI Report", sourceUrl: "https://rbi.org.in/report-v1" }],
      });
    assert.equal(fcRes.status, 201);
    const fcId = fcRes.body.data.factCheck._id;
    const fcSlug = fcRes.body.data.factCheck.slug;

    await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/submit-review`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({});
    await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/verify`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});
    const pubV1 = await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/publish`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});
    assert.equal(pubV1.status, 200);
    const v1PublishedAt = pubV1.body.data.factCheck.publishedAt;

    // Substantive edit after publication: must snapshot v1 in publishedVersions and hide unverified edit publicly
    const editRes = await request(app)
      .patch(`/api/v1/admin/fact-checks/${fcId}`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        claim: "Revised claim wording after quarterly revision.",
        verdict: "MOSTLY_TRUE",
        verdictExplanation: "Revised data showed minor regional variance.",
        investigationSummary: "Updated summary including Q4 revision.",
        methodology: "Updated table comparison methodology.",
        sourceReferences: [{ sourceName: "RBI Revised", sourceUrl: "https://rbi.org.in/report-v2" }],
      });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.factCheck.versionNumber, 2);
    assert.equal(editRes.body.data.factCheck.publishedVersions.length, 1);
    assert.equal((await request(app).get(`/api/v1/fact-checks/${fcSlug}`)).status, 404);
    assert.equal((await request(app).get("/api/v1/fact-checks")).body.data.factChecks.length, 0);

    // Admin detail preserves full v1 snapshot
    const adminDetail = await request(app)
      .get(`/api/v1/admin/fact-checks/${fcId}`)
      .set("Authorization", `Bearer ${reviewerToken}`);
    assert.equal(adminDetail.status, 200);
    const snap = adminDetail.body.data.factCheck.publishedVersions[0];
    assert.equal(snap.versionNumber, 1);
    assert.equal(snap.claim, "Initial published claim wording for audit snapshot test.");
    assert.equal(snap.verdict, "TRUE");
    assert.equal(snap.verdictExplanation, "Confirmed by RBI annual publication.");
    assert.equal(snap.investigationSummary, "Initial RBI data verification summary.");
    assert.equal(snap.methodology, "Initial table comparison methodology.");
    assert.equal(snap.sourceReferences.length, 1);
    assert.equal(snap.publishedAt, v1PublishedAt);

    // Re-submit, independently verify, and re-publish v2
    await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/submit-review`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({});
    await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/verify`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});
    await request(app)
      .post(`/api/v1/admin/fact-checks/${fcId}/publish`)
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({});

    const pubV2 = await request(app).get(`/api/v1/fact-checks/${fcSlug}`);
    assert.equal(pubV2.status, 200);
    assert.equal(pubV2.body.data.factCheck.verdict, "MOSTLY_TRUE");
    assert.equal(pubV2.body.data.factCheck.publishedVersions.length, 1);
    assert.equal(pubV2.body.data.factCheck.publishedVersions[0].verdict, "TRUE");
    assert.equal(pubV2.body.data.factCheck.publishedVersions[0].verifiedBy, undefined);
    assert.equal(pubV2.body.data.factCheck.publishedVersions[0].supersededBy, undefined);
  });
});

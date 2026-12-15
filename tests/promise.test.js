import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_promise";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_promise_123456";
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
const { default: PromiseEvidence } = await import("../src/models/PromiseEvidence.js");
const {
  createPromiseEvidence,
  deleteEvidence,
  updateEvidence,
  verifyEvidence,
} = await import("../src/services/manifestoAdminService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 9 — Manifesto Promises & Evidence Tracking", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let party;
  let election;
  let manifesto;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      PoliticalParty.syncIndexes(),
      Election.syncIndexes(),
      PartyManifesto.syncIndexes(),
      ManifestoPromise.syncIndexes(),
      PromiseEvidence.syncIndexes(),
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
      PromiseEvidence.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Promise Admin",
      email: "promadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Promise User",
      email: "promuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "MoSPI Official Statistics",
      organization: "Ministry of Statistics & Programme Implementation",
      sourceType: "GOVERNMENT",
      website: "https://mospi.gov.in",
    });

    party = await PoliticalParty.create({
      name: "Civic Party A",
      slug: "civic-party-a",
      abbreviation: "CPA",
      description: "Test party",
      sourceName: "ECI",
      sourceUrl: "https://eci.gov.in/cpa",
      isActive: true,
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    election = await Election.create({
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
      verifiedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    manifesto = await PartyManifesto.create({
      title: "Civic Party A 2024 Manifesto",
      slug: "cpa-manifesto-2024",
      politicalParty: party._id,
      election: election._id,
      electionYear: 2024,
      manifestoVersion: "v1",
      summary: "Core national policy promises.",
      sourceName: "CPA Official",
      sourceUrl: "https://cpa.example.org/manifesto",
      status: "PUBLISHED",
      publishedAt: new Date(),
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
      PromiseEvidence.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces evidence-backed completion, null default progress, history preservation, DataSource 409, and verification resets", async () => {
    const promisePayload = {
      manifesto: String(manifesto._id),
      title: "Establish 500 Rural Skill Centres",
      description: "Set up vocational centres across rural districts with accredited training.",
      category: "EMPLOYMENT",
      sector: "Skill Development",
      geographicalScope: "NATIONAL",
      measurableTarget: "500 centres",
      targetValue: 500,
      targetUnit: "Centres",
      sourcePage: "p. 14",
      sourceQuote: "We commit to establishing 500 accredited rural skill centres across districts.",
      sourceUrl: "https://cpa.example.org/manifesto#p14",
    };

    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/promises")
          .set("Authorization", `Bearer ${userToken}`)
          .send(promisePayload)
      ).status,
      403
    );

    // Missing manifesto rejected
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/promises")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...promisePayload, manifesto: "64b000000000000000000099" })
      ).status,
      404
    );

    // progressPercentage without progressMethodology rejected
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/promises")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...promisePayload, progressPercentage: 25 })
      ).status,
      400
    );

    const createRes = await request(app)
      .post("/api/v1/admin/promises")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(promisePayload);
    assert.equal(createRes.status, 201);
    const promise = createRes.body.data.promise;
    // Missing progress must remain null (never coerced to 0)
    assert.equal(promise.progressPercentage, null);
    assert.equal(promise.implementationStatus, "UNABLE_TO_ASSESS");

    // Cannot mark COMPLETED without verified supporting evidence
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/promises/${promise._id}/status`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            implementationStatus: "COMPLETED",
            progressPercentage: 100,
            progressMethodology: "Percentage ratio",
            reason: "Attempting unverified completion",
          })
      ).status,
      400
    );

    // News report alone is insufficient proof for COMPLETED
    const newsEvRes = await request(app)
      .post(`/api/v1/admin/promises/${promise._id}/evidence`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        evidenceType: "NEWS_REPORT",
        title: "Press report mentioning skill centres",
        description: "Secondary news report citing announcements.",
        sourceName: "National Daily",
        sourceUrl: "https://news.example.org/skill-centres",
        evidenceDirection: "SUPPORTS",
      });
    assert.equal(newsEvRes.status, 201);
    const newsEvId = newsEvRes.body.data.evidence._id;
    await request(app)
      .post(`/api/v1/admin/evidence/${newsEvId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const completedWithOnlyNews = await request(app)
      .post(`/api/v1/admin/promises/${promise._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        implementationStatus: "COMPLETED",
        reason: "Trying completion using only news article",
      });
    assert.equal(completedWithOnlyNews.status, 400);

    // Add primary government report evidence with unsafe URL rejected -> valid URL accepted -> DataSource 409
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/promises/${promise._id}/evidence`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            evidenceType: "GOVERNMENT_REPORT",
            title: "Bad URL Evidence",
            description: "Test",
            sourceName: "MoSPI",
            sourceUrl: "ftp://invalid.org/report",
            evidenceDirection: "SUPPORTS",
          })
      ).status,
      400
    );

    const govEvRes = await request(app)
      .post(`/api/v1/admin/promises/${promise._id}/evidence`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        evidenceType: "GOVERNMENT_REPORT",
        title: "MSDE Annual Report 2025 Confirmation",
        description: "Official ministry count confirming 500 operational centres.",
        sourceName: "Ministry of Skill Development",
        sourceUrl: "https://msde.gov.in/annual-report-2025.pdf",
        dataSource: String(dataSource._id),
        reportingPeriod: "FY 2024-25",
        evidenceDirection: "SUPPORTS",
      });
    assert.equal(govEvRes.status, 201);
    const govEvId = govEvRes.body.data.evidence._id;

    // DataSource deletion blocked while referenced by PromiseEvidence
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );

    await request(app)
      .post(`/api/v1/admin/evidence/${govEvId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Now mark COMPLETED succeeds and records traceable history
    const completeRes = await request(app)
      .post(`/api/v1/admin/promises/${promise._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        implementationStatus: "COMPLETED",
        progressPercentage: 100,
        progressMethodology: "Verified operational count / target count (500 / 500)",
        reason: "Verified via MSDE annual report",
        evidenceIds: [govEvId],
      });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.promise.statusHistory.length, 1);

    // Invalid jump straight from COMPLETED -> NOT_STARTED rejected
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/promises/${promise._id}/status`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            implementationStatus: "NOT_STARTED",
            reason: "Invalid direct regression",
          })
      ).status,
      400
    );

    // Deleting sole primary verified supporting evidence of COMPLETED promise rejected (409)
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/evidence/${govEvId}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );

    // Verify promise -> public routes expose verified promise, evidence, history, categories & neutral summary
    await request(app)
      .post(`/api/v1/admin/promises/${promise._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const pubDetail = await request(app).get(`/api/v1/promises/${promise._id}`);
    assert.equal(pubDetail.status, 200);
    assert.equal(pubDetail.body.data.promise.createdBy, undefined);
    assert.equal(pubDetail.body.data.evidence.length, 2);

    const pubEv = await request(app).get(`/api/v1/promises/${promise._id}/evidence`);
    assert.equal(pubEv.status, 200);
    assert.equal(pubEv.body.data.evidence.length, 2);

    const pubHist = await request(app).get(`/api/v1/promises/${promise._id}/history`);
    assert.equal(pubHist.status, 200);
    assert.equal(pubHist.body.data.history.length, 1);
    assert.equal(pubHist.body.data.history[0].changedBy, undefined);

    const manSummary = await request(app).get(`/api/v1/manifestos/${manifesto.slug}/summary`);
    assert.equal(manSummary.status, 200);
    assert.equal(manSummary.body.data.totalVerifiedPromises, 1);
    assert.equal(manSummary.body.data.byImplementationStatus.COMPLETED, 1);

    // Substantive edit to evidence resets verificationStatus to PENDING, moves COMPLETED promise back to UNDER_REVIEW, and hides from public evidence
    const editEvRes = await request(app)
      .patch(`/api/v1/admin/evidence/${govEvId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reportingPeriod: "FY 2024-25 Revised" });
    assert.equal(editEvRes.status, 200);
    assert.equal(editEvRes.body.data.evidence.verificationStatus, "PENDING");
    assert.equal(editEvRes.body.data.evidence.parentEvidenceSync.implementationStatus, "UNDER_REVIEW");
    assert.equal(
      (await request(app).get(`/api/v1/promises/${promise._id}/evidence`)).body.data.evidence.length,
      1
    );

    // Substantive edit to promise resets verificationStatus to PENDING
    const editPromRes = await request(app)
      .patch(`/api/v1/admin/promises/${promise._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sector: "Rural Employment & Skills" });
    assert.equal(editPromRes.status, 200);
    assert.equal(editPromRes.body.data.promise.verificationStatus, "PENDING");
    assert.equal((await request(app).get(`/api/v1/promises/${promise._id}`)).status, 404);
  });

  it("handles retry-safe partial sync failures, reconciliation recovery, concurrent evidence verification, and multi-evidence deletion", async () => {
    const createProm = await request(app)
      .post("/api/v1/admin/promises")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        manifesto: String(manifesto._id),
        title: "Expand Clean Drinking Water Connections",
        description: "Provide household tap water connections across rural blocks.",
        category: "INFRASTRUCTURE",
        sourceQuote: "We commit to household tap water connections nationwide.",
        sourceUrl: "https://cpa.example.org/manifesto#water",
      });
    assert.equal(createProm.status, 201);
    const promiseId = createProm.body.data.promise._id;

    await request(app)
      .post(`/api/v1/admin/promises/${promiseId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Create two opposing evidence records + second primary supporting record
    const evSupport1 = await createPromiseEvidence(
      promiseId,
      {
        evidenceType: "GOVERNMENT_REPORT",
        title: "Jal Jeevan Progress Bulletin",
        description: "Confirmed coverage milestones.",
        sourceName: "Ministry of Jal Shakti",
        sourceUrl: "https://jalshakti-ddws.gov.in/report-1",
        evidenceDirection: "SUPPORTS",
      },
      adminUser._id
    );
    const evSupport2 = await createPromiseEvidence(
      promiseId,
      {
        evidenceType: "OFFICIAL_STATISTICS",
        title: "MoSPI Infrastructure Survey",
        description: "Independent household tap survey corroboration.",
        sourceName: "MoSPI",
        sourceUrl: "https://mospi.gov.in/water-survey",
        evidenceDirection: "SUPPORTS",
      },
      adminUser._id
    );
    const evContra = await createPromiseEvidence(
      promiseId,
      {
        evidenceType: "AUDIT_REPORT",
        title: "CAG State Compliance Audit",
        description: "Identified incomplete blocks in selected districts.",
        sourceName: "CAG India",
        sourceUrl: "https://cag.gov.in/water-audit",
        evidenceDirection: "CONTRADICTS",
      },
      adminUser._id
    );

    // 1. Concurrent verification of supporting and contradicting evidence must not throw VersionError and converges cleanly to MIXED_EVIDENCE
    await Promise.all([
      verifyEvidence(evSupport1._id, "VERIFIED", adminUser._id),
      verifyEvidence(evContra._id, "VERIFIED", adminUser._id),
    ]);
    let promDoc = await ManifestoPromise.findById(promiseId).lean();
    assert.equal(promDoc.evidenceStatus, "MIXED_EVIDENCE");
    assert.equal(promDoc.evidenceSyncStatus, "SYNCED");

    // 2. Transient retry recovery on verifyEvidence (fails 2 attempts, succeeds on 3rd)
    let callCount = 0;
    const retried = await verifyEvidence(evSupport2._id, "VERIFIED", adminUser._id, {
      maxRetries: 3,
      syncWriter: async (id, payload) => {
        callCount += 1;
        if (callCount < 3) throw new Error("Simulated transient network error");
        return ManifestoPromise.findByIdAndUpdate(
          id,
          { $set: { evidenceStatus: payload.evidenceStatus, evidenceSyncStatus: "SYNCED" } },
          { new: true }
        ).lean();
      },
    });
    assert.equal(callCount, 3);
    assert.equal(retried.parentEvidenceSync.synced, true);
    assert.equal(retried.parentEvidenceSync.attempts, 3);

    // 3. Mark promise COMPLETED with 2 verified primary SUPPORTS records; deleting 1 succeeds, deleting the remaining 1 is blocked (409)
    await request(app)
      .post(`/api/v1/admin/promises/${promiseId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        implementationStatus: "COMPLETED",
        reason: "Verified by Jal Shakti and MoSPI",
      });
    const delOneRes = await request(app)
      .delete(`/api/v1/admin/evidence/${evSupport1._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOneRes.status, 200);
    const delLastBlocked = await request(app)
      .delete(`/api/v1/admin/evidence/${evSupport2._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delLastBlocked.status, 409);

    // 4. Exhausted sync failures on edit / verify / delete report recoverable SYNC_FAILED and recover cleanly via reconcile endpoint
    const alwaysFailWriter = async () => {
      throw new Error("Simulated persistent parent sync outage");
    };

    const failEdit = await updateEvidence(
      evContra._id,
      { reportingPeriod: "FY 2024-25 Q4" },
      adminUser._id,
      { maxRetries: 2, syncWriter: alwaysFailWriter }
    );
    assert.equal(failEdit.verificationStatus, "PENDING");
    assert.equal(failEdit.parentEvidenceSync.synced, false);
    assert.equal(failEdit.parentEvidenceSync.evidenceSyncStatus, "SYNC_FAILED");
    assert.equal(failEdit.parentEvidenceSync.recoverable, true);

    promDoc = await ManifestoPromise.findById(promiseId).lean();
    assert.equal(promDoc.evidenceSyncStatus, "SYNC_FAILED");

    // Public read recomputes accurate live evidenceStatus instead of serving stale cached MIXED_EVIDENCE
    const pubLive = await request(app).get(`/api/v1/promises/${promiseId}`);
    assert.equal(pubLive.status, 200);
    assert.equal(pubLive.body.data.promise.evidenceStatus, "SUPPORTING_EVIDENCE");

    // Explicit reconcile endpoint recovers SYNCED status
    const recRes = await request(app)
      .post(`/api/v1/admin/promises/${promiseId}/reconcile-evidence`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.data.reconciliation.synced, true);
    assert.equal(recRes.body.data.reconciliation.evidenceStatus, "SUPPORTING_EVIDENCE");

    promDoc = await ManifestoPromise.findById(promiseId).lean();
    assert.equal(promDoc.evidenceSyncStatus, "SYNCED");
    assert.equal(promDoc.evidenceStatus, "SUPPORTING_EVIDENCE");

    // Partial sync failure on deleteEvidence also flags SYNC_FAILED cleanly without crashing
    const evTemp = await createPromiseEvidence(
      promiseId,
      {
        evidenceType: "RESEARCH_PAPER",
        title: "Temporary Contextual Note",
        description: "Temporary study.",
        sourceName: "Research Institute",
        sourceUrl: "https://example.org/study",
        evidenceDirection: "CONTEXTUAL",
      },
      adminUser._id
    );
    const failDel = await deleteEvidence(evTemp._id, { maxRetries: 2, syncWriter: alwaysFailWriter });
    assert.equal(failDel.deleted, true);
    assert.equal(failDel.parentEvidenceSync.synced, false);
    assert.equal(failDel.parentEvidenceSync.evidenceSyncStatus, "SYNC_FAILED");
  });
});

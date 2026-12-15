import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_tech_rep";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_tech_rep_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: TechnologyCategory } = await import("../src/models/TechnologyCategory.js");
const { default: TechnologyOrganization } = await import("../src/models/TechnologyOrganization.js");
const { default: TechnologyInitiative } = await import("../src/models/TechnologyInitiative.js");
const { default: TechnologyReport } = await import("../src/models/TechnologyReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { seedTechnologyCategories } = await import("../src/services/technologyService.js");
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createIndicator, createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 6 — Technology Reports", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let aiCat;
  let verifiedOrg;
  let unverifiedOrg;
  let verifiedInit;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      TechnologyCategory.syncIndexes(),
      TechnologyOrganization.syncIndexes(),
      TechnologyInitiative.syncIndexes(),
      TechnologyReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
      TechnologyReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Tech Report Admin",
      email: "techrepadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Tech Report User",
      email: "techrepuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    const cats = await seedTechnologyCategories();
    aiCat = cats.find((c) => c.slug === "artificial-intelligence");

    verifiedOrg = await TechnologyOrganization.create({
      name: "Centre for AI Research",
      slug: "centre-ai-research",
      description: "Verified research organization.",
      category: aiCat._id,
      sourceName: "MeitY",
      sourceUrl: "https://meity.gov.in",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    unverifiedOrg = await TechnologyOrganization.create({
      name: "Pending AI Org",
      slug: "pending-ai-org",
      description: "Unverified org.",
      category: aiCat._id,
      sourceName: "MeitY",
      sourceUrl: "https://meity.gov.in/pending",
      verificationStatus: "UNVERIFIED",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    verifiedInit = await TechnologyInitiative.create({
      title: "IndiaAI Compute Mission Reference",
      slug: "indiaai-compute-ref",
      shortDescription: "Verified compute infrastructure programme.",
      category: aiCat._id,
      organization: verifiedOrg._id,
      initiativeType: "GOVERNMENT_PROGRAMME",
      status: "IN_PROGRESS",
      sourceName: "MeitY",
      sourceUrl: "https://meity.gov.in/indiaai",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
      TechnologyReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("enforces draft/publish/archive, reference & source integrity, and linked verification filtering", async () => {
    const indCats = await seedIndicatorCategories();
    const techIndCat = indCats.find((c) => c.slug === "technology-innovation");
    const rdInd = await createIndicator(
      {
        name: "R&D Expenditure (% of GDP)",
        slug: "rd-expenditure-pct-gdp",
        description: "Verified technology indicator fixture.",
        category: String(techIndCat._id),
        unit: "% of GDP",
        dataType: "PERCENTAGE",
      },
      adminUser._id
    );
    const rdObs = await createObservation(
      rdInd._id,
      {
        value: 0.64,
        geographyLevel: "NATIONAL",
        reportingYear: 2021,
        periodType: "ANNUAL",
        periodLabel: "FY 2020-21",
        periodStart: "2020-04-01",
        periodEnd: "2021-03-31",
        sourceName: "DST",
        sourceUrl: "https://dst.gov.in",
      },
      adminUser._id
    );
    await verifyObservation(rdObs._id, "VERIFIED", adminUser._id);

    const patentInd = await createIndicator(
      {
        name: "Patent Applications Filed",
        slug: "patent-applications-filed",
        description: "Unrelated valid indicator control.",
        category: String(techIndCat._id),
        unit: "Applications",
        dataType: "COUNT",
      },
      adminUser._id
    );
    const patentObs = await createObservation(
      patentInd._id,
      {
        value: 66440,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "FY 2021-22",
        periodStart: "2021-04-01",
        periodEnd: "2022-03-31",
        sourceName: "CGPDTM",
        sourceUrl: "https://ipindia.gov.in",
      },
      adminUser._id
    );
    await verifyObservation(patentObs._id, "VERIFIED", adminUser._id);

    await Indicator.create({
      name: "Unverified Tech Metric",
      slug: "unverified-tech-metric",
      description: "Must not leak via reports.",
      category: techIndCat._id,
      unit: "Count",
      dataType: "COUNT",
      geographyLevel: "NATIONAL",
      verificationStatus: "UNVERIFIED",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const payload = {
      title: "India's AI Compute and Research Infrastructure Overview",
      summary: "Educational report summarizing sovereign AI compute and R&D capacity.",
      content: "Original analytical synthesis explaining public compute infrastructure and open datasets.",
      category: String(aiCat._id),
      reportType: "TECHNOLOGY_OVERVIEW",
      keyFindings: ["Compute capacity expands university and startup access."],
      relatedOrganizations: [String(verifiedOrg._id), String(unverifiedOrg._id)],
      relatedInitiatives: [String(verifiedInit._id)],
      relatedIndicators: ["rd-expenditure-pct-gdp", "patent-applications-filed", "unverified-tech-metric"],
      sources: [{ sourceName: "MeitY Portal", sourceUrl: "https://meity.gov.in/report" }],
    };

    const userDenied = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, status: "PUBLISHED" });
    assert.equal(massAssign.status, 400);

    const badSourceUrl = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, sources: [{ sourceName: "Bad", sourceUrl: "file:///etc/passwd" }] });
    assert.equal(badSourceUrl.status, 400);

    const badOrgRef = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, relatedOrganizations: ["64b000000000000000000000"] });
    assert.equal(badOrgRef.status, 400);

    const badInitRef = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, relatedInitiatives: ["64b000000000000000000000"] });
    assert.equal(badInitRef.status, 400);

    const badIndRef = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, relatedIndicators: ["does-not-exist-tech-ind"] });
    assert.equal(badIndRef.status, 400);

    // Draft without sources cannot publish
    const draftNoSrc = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, title: "Draft No Source Report", sources: [] });
    assert.equal(draftNoSrc.status, 201);
    const failPub = await request(app)
      .patch(`/api/v1/admin/technology/reports/${draftNoSrc.body.data.report._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(failPub.status, 400);

    // Report referencing unverified org or unverified initiative cannot be published
    const unverifiedInit = await TechnologyInitiative.create({
      title: "Unverified Tech Initiative",
      slug: "unverified-tech-init",
      shortDescription: "Pending initiative.",
      category: aiCat._id,
      organization: verifiedOrg._id,
      sourceName: "MeitY",
      sourceUrl: "https://meity.gov.in",
      verificationStatus: "UNVERIFIED",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const unverifiedRefDraft = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...payload,
        title: "Report With Unverified Relation",
        relatedOrganizations: [String(unverifiedOrg._id)],
        relatedInitiatives: [String(unverifiedInit._id)],
      });
    assert.equal(unverifiedRefDraft.status, 201);
    const pubWithUnverifiedRel = await request(app)
      .patch(`/api/v1/admin/technology/reports/${unverifiedRefDraft.body.data.report._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pubWithUnverifiedRel.status, 400);

    // Draft with verified relations only can publish cleanly
    const cleanPayload = {
      ...payload,
      relatedOrganizations: [String(verifiedOrg._id)],
    };
    const created = await request(app)
      .post("/api/v1/admin/technology/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(cleanPayload);
    assert.equal(created.status, 201);
    const reportId = created.body.data.report._id;
    const reportSlug = created.body.data.report.slug;

    const draftPublic = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(draftPublic.status, 404);

    const pub = await request(app)
      .patch(`/api/v1/admin/technology/reports/${reportId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pub.status, 200);
    const origPublishedAt = pub.body.data.report.publishedAt;

    // Public detail returns only verified related entities and verified linked indicators
    const detail = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.report.relatedOrganizations.length, 1);
    assert.equal(detail.body.data.report.relatedOrganizations[0].slug, "centre-ai-research");
    assert.equal(detail.body.data.report.relatedInitiatives.length, 1);
    assert.equal(detail.body.data.report.relatedInitiatives[0].slug, "indiaai-compute-ref");
    assert.equal(detail.body.data.linkedIndicators.length, 2);
    assert.equal(detail.body.data.report.createdBy, undefined);

    // Removing sources or setting unsafe URL on published report fails; valid update preserves publishedAt
    const stripSrc = await request(app)
      .patch(`/api/v1/admin/technology/reports/${reportId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sources: [] });
    assert.equal(stripSrc.status, 400);

    const unsafePublishedSrc = await request(app)
      .patch(`/api/v1/admin/technology/reports/${reportId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sources: [{ sourceName: "Bad", sourceUrl: "javascript:alert(1)" }] });
    assert.equal(unsafePublishedSrc.status, 400);

    const safeUpdate = await request(app)
      .patch(`/api/v1/admin/technology/reports/${reportId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ summary: "Refined summary keeping valid sources." });
    assert.equal(safeUpdate.status, 200);
    assert.equal(safeUpdate.body.data.report.publishedAt, origPublishedAt);

    // Deactivating a related organization or initiative after publication hides it from public responses
    await request(app)
      .patch(`/api/v1/admin/technology/organizations/${verifiedOrg._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    await request(app)
      .patch(`/api/v1/admin/technology/initiatives/${verifiedInit._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });

    const afterDeactivateDetail = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(afterDeactivateDetail.status, 200);
    assert.equal(afterDeactivateDetail.body.data.report.relatedOrganizations.length, 0);
    assert.equal(afterDeactivateDetail.body.data.report.relatedInitiatives.length, 0);

    const afterDeactivateList = await request(app).get("/api/v1/technology/reports");
    assert.equal(afterDeactivateList.status, 200);
    assert.equal(afterDeactivateList.body.data.reports[0].relatedInitiatives.length, 0);

    // Unverifying linked indicator's observation removes its value & history while keeping unrelated valid indicator active
    await verifyObservation(rdObs._id, "PENDING", adminUser._id);

    const afterIndUnverify = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(afterIndUnverify.status, 200);
    assert.equal(afterIndUnverify.body.data.linkedIndicators.length, 1);
    assert.equal(afterIndUnverify.body.data.linkedIndicators[0].slug, "patent-applications-filed");

    const hiddenIndHistory = await request(app).get(
      "/api/v1/technology/indicators/rd-expenditure-pct-gdp/history"
    );
    assert.equal(hiddenIndHistory.status, 404);

    const validIndHistory = await request(app).get(
      "/api/v1/technology/indicators/patent-applications-filed/history"
    );
    assert.equal(validIndHistory.status, 200);
    assert.equal(validIndHistory.body.data.observations.length, 1);

    // Also verify deactivating an indicator directly excludes it while unrelated indicators stay exposed
    await Indicator.findByIdAndUpdate(rdInd._id, {
      isActive: false,
      verificationStatus: "VERIFIED",
    });
    const afterIndDeactivate = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(afterIndDeactivate.status, 200);
    assert.equal(afterIndDeactivate.body.data.linkedIndicators.length, 1);
    assert.equal(afterIndDeactivate.body.data.linkedIndicators[0].slug, "patent-applications-filed");

    // Archive hides publicly
    const archived = await request(app)
      .patch(`/api/v1/admin/technology/reports/${reportId}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(archived.status, 200);
    const afterArchive = await request(app).get(`/api/v1/technology/reports/${reportSlug}`);
    assert.equal(afterArchive.status, 404);
  });
});

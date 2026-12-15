import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_env";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_env_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: EnvironmentCategory } = await import("../src/models/EnvironmentCategory.js");
const { default: EnvironmentInitiative } = await import("../src/models/EnvironmentInitiative.js");
const { default: EnvironmentReport } = await import("../src/models/EnvironmentReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { seedEnvironmentCategories } = await import("../src/services/environmentService.js");
const { SUPPORTED_ENVIRONMENT_INDICATORS } = await import(
  "../src/services/environmentIndicatorService.js"
);
const { initializeTechnologyIndicators } = await import(
  "../src/services/technologyIndicatorService.js"
);
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 7 — Environment Module", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      EnvironmentCategory.syncIndexes(),
      EnvironmentInitiative.syncIndexes(),
      EnvironmentReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      EnvironmentCategory.deleteMany({}),
      EnvironmentInitiative.deleteMany({}),
      EnvironmentReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Env Admin",
      email: "envadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Env User",
      email: "envuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    await seedEnvironmentCategories();
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      EnvironmentCategory.deleteMany({}),
      EnvironmentInitiative.deleteMany({}),
      EnvironmentReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("manages environment categories, initiatives, reports, and DataSource/search safeguards without institution route leakage", async () => {
    const again = await seedEnvironmentCategories();
    assert.equal(again.length, 10);

    // Environment does not expose /institutions routes
    assert.equal((await request(app).get("/api/v1/environment/institutions")).status, 404);

    const airCat = await EnvironmentCategory.findOne({ slug: "air-quality" });
    const forestCat = await EnvironmentCategory.findOne({ slug: "forests-biodiversity" });

    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/environment/initiatives")
          .set("Authorization", `Bearer ${userToken}`)
          .send({})
      ).status,
      403
    );

    const ds = await DataSource.create({
      name: "CPCB Air Quality Network",
      organization: "Central Pollution Control Board",
      website: "https://cpcb.nic.in",
      sourceType: "GOVERNMENT",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const badDate = await request(app)
      .post("/api/v1/admin/environment/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Clean Air Initiative Invalid",
        description: "Test.",
        category: String(airCat._id),
        launchDate: "2024-01-01",
        endDate: "2023-01-01",
        sourceName: "CPCB",
        sourceUrl: "https://cpcb.nic.in",
      });
    assert.equal(badDate.status, 400);

    const createdInit = await request(app)
      .post("/api/v1/admin/environment/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "National Clean Air Programme Reference",
        slug: "ncap-reference",
        description: "National air quality management initiative across non-attainment cities.",
        category: String(airCat._id),
        initiativeType: "POLLUTION_CONTROL",
        status: "ACTIVE",
        geographicalScope: "National",
        affectedRegions: ["Indo-Gangetic Plain", "Urban Centres"],
        environmentalFocus: ["PM2.5", "PM10"],
        launchDate: "2019-01-10",
        dataSource: String(ds._id),
        sourceName: "MoEFCC",
        sourceUrl: "https://moef.gov.in/ncap",
        isFeatured: true,
      });
    assert.equal(createdInit.status, 201);
    const initId = createdInit.body.data.initiative._id;

    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${ds._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    const unusedEnvDs = await DataSource.create({
      name: "Unused Env Source",
      organization: "Unused",
      website: "https://example.org",
      sourceType: "OTHER",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${unusedEnvDs._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    await request(app)
      .patch(`/api/v1/admin/environment/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const filteredInit = await request(app).get(
      "/api/v1/environment/initiatives?geographicalScope=National&affectedRegion=Urban%20Centres"
    );
    assert.equal(filteredInit.status, 200);
    assert.equal(filteredInit.body.data.initiatives.length, 1);

    // Substantive edit resets verification
    const editInit = await request(app)
      .patch(`/api/v1/admin/environment/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated scope pending verification." });
    assert.equal(editInit.status, 200);
    assert.equal(editInit.body.data.initiative.verificationStatus, "PENDING");

    // Re-verify before attaching to report
    await request(app)
      .patch(`/api/v1/admin/environment/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Initialize environment indicators (also checks cross-phase reuse with Phase 6 renewable-energy-capacity-gw)
    await initializeTechnologyIndicators(adminUser._id);
    const initEnvInds = await request(app)
      .post("/api/v1/admin/environment/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(initEnvInds.status, 200);
    assert.equal(initEnvInds.body.data.existing, 1);
    assert.equal(initEnvInds.body.data.created, SUPPORTED_ENVIRONMENT_INDICATORS.length - 1);

    const forestInd = await Indicator.findOne({ slug: "forest-cover-pct-area" });
    const forestObs = await createObservation(
      forestInd._id,
      {
        value: 21.71,
        geographyLevel: "NATIONAL",
        reportingYear: 2021,
        periodType: "ANNUAL",
        periodLabel: "ISFR 2021",
        periodStart: "2021-01-01",
        periodEnd: "2021-12-31",
        sourceName: "Forest Survey of India",
        sourceUrl: "https://fsi.nic.in/isfr",
      },
      adminUser._id
    );
    await verifyObservation(forestObs._id, "VERIFIED", adminUser._id);

    const repRes = await request(app)
      .post("/api/v1/admin/environment/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "India Forest Cover & Clean Air Policy Explainer",
        slug: "india-forest-air-explainer",
        summary: "Analytical summary covering FSI forest assessment and NCAP programmes.",
        content: "Grounded public analysis.",
        category: String(forestCat._id),
        reportType: "ENVIRONMENT_OVERVIEW",
        relatedInitiatives: [initId],
        relatedIndicators: ["forest-cover-pct-area", "renewable-energy-capacity-gw"],
        sources: [{ sourceName: "MoEFCC", sourceUrl: "https://moef.gov.in/report" }],
      });
    assert.equal(repRes.status, 201);
    const repId = repRes.body.data.report._id;

    // Verify shared renewable-energy-capacity-gw indicator across environment & energy filters
    const renewInd = await Indicator.findOne({ slug: "renewable-energy-capacity-gw" });
    const renewObs = await createObservation(
      renewInd._id,
      {
        value: 190.5,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: "2023-04-01",
        periodEnd: "2024-03-31",
        sourceName: "MNRE",
        sourceUrl: "https://mnre.gov.in",
      },
      adminUser._id
    );
    await verifyObservation(renewObs._id, "VERIFIED", adminUser._id);

    const envAllInds = await request(app).get("/api/v1/environment/indicators");
    assert.equal(envAllInds.status, 200);
    assert.equal(envAllInds.body.data.indicators.length, 2);

    const envEnergyInds = await request(app).get("/api/v1/environment/indicators?category=energy");
    assert.equal(envEnergyInds.status, 200);
    assert.equal(envEnergyInds.body.data.indicators.length, 1);

    const envUnknownCatInds = await request(app).get(
      "/api/v1/environment/indicators?category=education"
    );
    assert.equal(envUnknownCatInds.status, 200);
    assert.equal(envUnknownCatInds.body.data.indicators.length, 0);

    // EnvironmentReport rejects unsupported relatedInstitutions
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/environment/reports")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            title: "Reject Inst Ref Report",
            summary: "Test.",
            content: "Test.",
            category: String(forestCat._id),
            relatedInstitutions: [String(initId)],
            sources: [{ sourceName: "MoEFCC", sourceUrl: "https://moef.gov.in" }],
          })
      ).status,
      400
    );

    // Category deletion protection across initiative & report + unreferenced 200
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/environment/categories/${airCat._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/environment/categories/${forestCat._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    const unusedEnvCat = await request(app)
      .post("/api/v1/admin/environment/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Temp Env Cat", slug: "temp-env-cat" });
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/environment/categories/${unusedEnvCat.body.data.category._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/environment/reports/${repId}/publish`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    // Search returns verified/published content only
    const searchRes = await request(app).get("/api/v1/environment/search?q=Clean%20Air&limit=20");
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.data.results.some((r) => r.contentType === "INITIATIVE"));
    assert.ok(searchRes.body.data.results.every((r) => r.createdBy === undefined));

    // Post-publication unverification removes initiative & unverified indicator from public report while renewable capacity remains
    await request(app)
      .patch(`/api/v1/admin/environment/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ geographicalScope: "Pan-India Updated" });
    await verifyObservation(forestObs._id, "PENDING", adminUser._id);

    const afterEnvMut = await request(app).get(
      "/api/v1/environment/reports/india-forest-air-explainer"
    );
    assert.equal(afterEnvMut.body.data.report.relatedInitiatives.length, 0);
    assert.equal(afterEnvMut.body.data.linkedIndicators.length, 1);
    assert.equal(afterEnvMut.body.data.linkedIndicators[0].slug, "renewable-energy-capacity-gw");

    // Missing required Phase 4 category throws 400 on init
    await IndicatorCategory.deleteOne({ slug: "energy" });
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/environment/indicators/init")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );
  });
});

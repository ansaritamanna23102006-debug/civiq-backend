import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_health_mod";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_health_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: HealthcareCategory } = await import("../src/models/HealthcareCategory.js");
const { default: HealthcareInstitution } = await import("../src/models/HealthcareInstitution.js");
const { default: HealthcareInitiative } = await import("../src/models/HealthcareInitiative.js");
const { default: HealthcareReport } = await import("../src/models/HealthcareReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { seedHealthcareCategories } = await import("../src/services/healthcareService.js");
const { SUPPORTED_HEALTHCARE_INDICATORS } = await import(
  "../src/services/healthcareIndicatorService.js"
);
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createIndicator, createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 7 — Healthcare Module", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      HealthcareCategory.syncIndexes(),
      HealthcareInstitution.syncIndexes(),
      HealthcareInitiative.syncIndexes(),
      HealthcareReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      HealthcareCategory.deleteMany({}),
      HealthcareInstitution.deleteMany({}),
      HealthcareInitiative.deleteMany({}),
      HealthcareReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Health Admin",
      email: "healthadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Health User",
      email: "healthuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    await seedHealthcareCategories();
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      HealthcareCategory.deleteMany({}),
      HealthcareInstitution.deleteMany({}),
      HealthcareInitiative.deleteMany({}),
      HealthcareReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates healthcare categories, institutions, initiatives, reports, and strict access controls", async () => {
    const again = await seedHealthcareCategories();
    assert.equal(again.length, 10);

    const publicCat = await HealthcareCategory.findOne({ slug: "public-healthcare" });
    const insuranceCat = await HealthcareCategory.findOne({ slug: "health-insurance" });

    // RBAC checks
    assert.equal((await request(app).post("/api/v1/admin/healthcare/indicators/init")).status, 401);
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/healthcare/indicators/init")
          .set("Authorization", `Bearer ${userToken}`)
      ).status,
      403
    );

    // Invalid institution type & ownership rejected
    const badType = await request(app)
      .post("/api/v1/admin/healthcare/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "AIIMS Test",
        institutionType: "INVALID_TYPE",
        description: "Test hospital.",
        category: String(publicCat._id),
        sourceName: "MoHFW",
        sourceUrl: "https://mohfw.gov.in",
      });
    assert.equal(badType.status, 400);

    const ds = await DataSource.create({
      name: "MoHFW Directory",
      organization: "Ministry of Health and Family Welfare",
      website: "https://mohfw.gov.in",
      sourceType: "GOVERNMENT",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const createdInst = await request(app)
      .post("/api/v1/admin/healthcare/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "All India Institute of Medical Sciences",
        slug: "aiims-new-delhi-ref",
        institutionType: "GOVERNMENT_HOSPITAL",
        ownershipType: "AUTONOMOUS",
        description: "Autonomous public medical college and research hospital.",
        category: String(publicCat._id),
        state: "Delhi",
        city: "New Delhi",
        website: "https://aiims.edu",
        dataSource: String(ds._id),
        sourceName: "MoHFW",
        sourceUrl: "https://mohfw.gov.in/aiims",
      });
    assert.equal(createdInst.status, 201);
    const instId = createdInst.body.data.institution._id;

    // Referenced DataSource protected 409
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${ds._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );

    // Verify institution
    await request(app)
      .patch(`/api/v1/admin/healthcare/institutions/${instId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    assert.equal(
      (await request(app).get("/api/v1/healthcare/institutions/aiims-new-delhi-ref")).status,
      200
    );

    // Substantive edit on HealthcareInstitution resets verification, clears verifiedBy/At, hides publicly, then re-verify restores
    const editHosp = await request(app)
      .patch(`/api/v1/admin/healthcare/institutions/${instId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated hospital profile." });
    assert.equal(editHosp.body.data.institution.verificationStatus, "PENDING");
    assert.equal(editHosp.body.data.institution.verifiedBy, null);
    assert.equal(editHosp.body.data.institution.verifiedAt, null);
    assert.equal(
      (await request(app).get("/api/v1/healthcare/institutions/aiims-new-delhi-ref")).status,
      404
    );
    await request(app)
      .patch(`/api/v1/admin/healthcare/institutions/${instId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(
      (await request(app).get("/api/v1/healthcare/institutions/aiims-new-delhi-ref")).status,
      200
    );

    // Initiative creation, DataSource 409 protection + unreferenced delete, verification & edit reset
    const initRes = await request(app)
      .post("/api/v1/admin/healthcare/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Universal Immunization Programme Reference",
        slug: "uip-reference",
        description: "National public vaccination programme reference.",
        category: String(publicCat._id),
        initiativeType: "VACCINATION_PROGRAMME",
        status: "ACTIVE",
        dataSource: String(ds._id),
        sourceName: "MoHFW",
        sourceUrl: "https://mohfw.gov.in/uip",
        isFeatured: true,
      });
    assert.equal(initRes.status, 201);
    const initId = initRes.body.data.initiative._id;
    await request(app)
      .patch(`/api/v1/admin/healthcare/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${ds._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    const unusedHDs = await DataSource.create({
      name: "Unused Health Source",
      organization: "Unused",
      website: "https://example.org",
      sourceType: "OTHER",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${unusedHDs._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    // Reset verification on HealthcareInitiative edit + restore on re-verify
    const editHInit = await request(app)
      .patch(`/api/v1/admin/healthcare/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated immunization description." });
    assert.equal(editHInit.body.data.initiative.verificationStatus, "PENDING");
    assert.equal(editHInit.body.data.initiative.verifiedBy, null);
    assert.equal((await request(app).get("/api/v1/healthcare/initiatives/uip-reference")).status, 404);
    await request(app)
      .patch(`/api/v1/admin/healthcare/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal((await request(app).get("/api/v1/healthcare/initiatives/uip-reference")).status, 200);

    // Report without sources cannot publish; report with unsafe source URL rejected
    const badSrcRep = await request(app)
      .post("/api/v1/admin/healthcare/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Bad Source Health Report",
        summary: "Summary.",
        content: "Body.",
        category: String(insuranceCat._id),
        sources: [{ sourceName: "Bad", sourceUrl: "file:///etc/passwd" }],
      });
    assert.equal(badSrcRep.status, 400);

    // Healthcare linked Phase 4 indicators + report integrity checks
    const healthIndCat = await IndicatorCategory.findOne({ slug: "healthcare" });
    const imrInd = await createIndicator(
      {
        name: "Infant Mortality Rate (IMR)",
        slug: "infant-mortality-rate",
        description: "IMR fixture.",
        category: String(healthIndCat._id),
        unit: "Per 1,000 live births",
        dataType: "NUMBER",
      },
      adminUser._id
    );
    const imrObs = await createObservation(
      imrInd._id,
      {
        value: 28,
        geographyLevel: "NATIONAL",
        reportingYear: 2020,
        periodType: "ANNUAL",
        periodLabel: "SRS 2020",
        periodStart: "2020-01-01",
        periodEnd: "2020-12-31",
        sourceName: "SRS",
        sourceUrl: "https://censusindia.gov.in/srs",
      },
      adminUser._id
    );
    await verifyObservation(imrObs._id, "VERIFIED", adminUser._id);

    const lifeInd = await createIndicator(
      {
        name: "Life Expectancy at Birth",
        slug: "life-expectancy-at-birth",
        description: "Life expectancy fixture.",
        category: String(healthIndCat._id),
        unit: "Years",
        dataType: "NUMBER",
      },
      adminUser._id
    );
    const lifeObs = await createObservation(
      lifeInd._id,
      {
        value: 70.0,
        geographyLevel: "NATIONAL",
        reportingYear: 2020,
        periodType: "ANNUAL",
        periodLabel: "SRS 2016-20",
        periodStart: "2016-01-01",
        periodEnd: "2020-12-31",
        sourceName: "SRS",
        sourceUrl: "https://censusindia.gov.in/le",
      },
      adminUser._id
    );
    await verifyObservation(lifeObs._id, "VERIFIED", adminUser._id);

    const draftRep = await request(app)
      .post("/api/v1/admin/healthcare/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Public Health Infrastructure & Immunization Explainer",
        slug: "public-health-immunization-explainer",
        summary: "Overview of public vaccination and tertiary hospitals.",
        content: "Factual national health infrastructure summary.",
        category: String(publicCat._id),
        reportType: "PUBLIC_HEALTH_REPORT",
        relatedInstitutions: [instId],
        relatedInitiatives: [initId],
        relatedIndicators: ["infant-mortality-rate", "life-expectancy-at-birth"],
        sources: [{ sourceName: "MoHFW", sourceUrl: "https://mohfw.gov.in/report" }],
      });
    assert.equal(draftRep.status, 201);
    const repId = draftRep.body.data.report._id;

    // Referenced category cannot be deleted (protected by institution, initiative, report); unreferenced category deletes 200
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/healthcare/categories/${publicCat._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    const tempHCategory = await request(app)
      .post("/api/v1/admin/healthcare/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Unused Health Cat", slug: "unused-health-cat" });
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/healthcare/categories/${tempHCategory.body.data.category._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    await request(app)
      .patch(`/api/v1/admin/healthcare/reports/${repId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const pubDetail = await request(app).get(
      "/api/v1/healthcare/reports/public-health-immunization-explainer"
    );
    assert.equal(pubDetail.status, 200);
    assert.equal(pubDetail.body.data.report.createdBy, undefined);
    assert.equal(pubDetail.body.data.linkedIndicators.length, 2);

    // Post-publication unverification/deactivation hides institution, initiative & unverified indicator
    await request(app)
      .patch(`/api/v1/admin/healthcare/institutions/${instId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ address: "New Delhi Updated" });
    await request(app)
      .patch(`/api/v1/admin/healthcare/initiatives/${initId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    await verifyObservation(imrObs._id, "PENDING", adminUser._id);

    const afterHealthMut = await request(app).get(
      "/api/v1/healthcare/reports/public-health-immunization-explainer"
    );
    assert.equal(afterHealthMut.body.data.report.relatedInstitutions.length, 0);
    assert.equal(afterHealthMut.body.data.report.relatedInitiatives.length, 0);
    assert.equal(afterHealthMut.body.data.linkedIndicators.length, 1);
    assert.equal(afterHealthMut.body.data.linkedIndicators[0].slug, "life-expectancy-at-birth");

    // Archive excludes publicly
    await request(app)
      .patch(`/api/v1/admin/healthcare/reports/${repId}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(
      (
        await request(app).get(
          "/api/v1/healthcare/reports/public-health-immunization-explainer"
        )
      ).status,
      404
    );

    // Indicator init idempotent (2 already created + 6 remaining = 6 created) + missing category returns 400
    const indFirst = await request(app)
      .post("/api/v1/admin/healthcare/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(indFirst.status, 200);
    assert.equal(indFirst.body.data.created, SUPPORTED_HEALTHCARE_INDICATORS.length - 2);
    assert.equal(indFirst.body.data.existing, 2);

    assert.equal(
      (await request(app).get("/api/v1/healthcare/indicators?category=unknown-cat")).body.data
        .indicators.length,
      0
    );

    await IndicatorCategory.deleteOne({ slug: "healthcare" });
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/healthcare/indicators/init")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );
  });
});

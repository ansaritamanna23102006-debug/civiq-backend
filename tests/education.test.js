import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_edu";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_edu_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: EducationCategory } = await import("../src/models/EducationCategory.js");
const { default: EducationalInstitution } = await import("../src/models/EducationalInstitution.js");
const { default: EducationInitiative } = await import("../src/models/EducationInitiative.js");
const { default: EducationReport } = await import("../src/models/EducationReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { seedEducationCategories } = await import("../src/services/educationService.js");
const { SUPPORTED_EDUCATION_INDICATORS } = await import(
  "../src/services/educationIndicatorService.js"
);
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createIndicator, createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 7 — Education Module", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      EducationCategory.syncIndexes(),
      EducationalInstitution.syncIndexes(),
      EducationInitiative.syncIndexes(),
      EducationReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      EducationCategory.deleteMany({}),
      EducationalInstitution.deleteMany({}),
      EducationInitiative.deleteMany({}),
      EducationReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Edu Admin",
      email: "eduadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Edu User",
      email: "eduuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    await seedEducationCategories();
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      EducationCategory.deleteMany({}),
      EducationalInstitution.deleteMany({}),
      EducationInitiative.deleteMany({}),
      EducationReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("seeds 10 categories idempotently, excludes inactive categories, and protects referenced categories", async () => {
    const again = await seedEducationCategories();
    assert.equal(again.length, 10);

    const dup = await request(app)
      .post("/api/v1/admin/education/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "School Dup", slug: "school-education" });
    assert.equal(dup.status, 409);

    const hidden = await request(app)
      .post("/api/v1/admin/education/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Hidden Edu Cat", slug: "hidden-edu-cat", isActive: false });
    assert.equal(hidden.status, 201);

    const publicList = await request(app).get("/api/v1/education/categories");
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.categories.length, 10);
    assert.ok(!publicList.body.data.categories.some((c) => c.slug === "hidden-edu-cat"));

    const higherCat = await EducationCategory.findOne({ slug: "higher-education" });
    const literacyCat = await EducationCategory.findOne({ slug: "literacy" });
    const schemeCat = await EducationCategory.findOne({ slug: "government-schemes" });

    const refInst = await EducationalInstitution.create({
      name: "Ref Guard University",
      slug: "ref-guard-university",
      institutionType: "UNIVERSITY",
      description: "Guard university.",
      category: higherCat._id,
      state: "Delhi",
      city: "New Delhi",
      sourceName: "UGC",
      sourceUrl: "https://ugc.gov.in",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await EducationInitiative.create({
      title: "Ref Guard Initiative",
      slug: "ref-guard-edu-init",
      description: "Guard initiative.",
      category: schemeCat._id,
      sourceName: "MOE",
      sourceUrl: "https://education.gov.in",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await EducationReport.create({
      title: "Ref Guard Edu Report",
      slug: "ref-guard-edu-report",
      summary: "Guard report.",
      content: "Body.",
      category: literacyCat._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    assert.equal(refInst.verificationStatus, "UNVERIFIED");
    for (const protectedCatId of [higherCat._id, schemeCat._id, literacyCat._id]) {
      assert.equal(
        (
          await request(app)
            .delete(`/api/v1/admin/education/categories/${protectedCatId}`)
            .set("Authorization", `Bearer ${adminToken}`)
        ).status,
        409
      );
    }

    const delFree = await request(app)
      .delete(`/api/v1/admin/education/categories/${hidden.body.data.category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delFree.status, 200);
  });

  it("enforces institution & initiative lifecycle, verification resets, DataSource 409 guard, and report integrity", async () => {
    const higherCat = await EducationCategory.findOne({ slug: "higher-education" });
    const schemeCat = await EducationCategory.findOne({ slug: "government-schemes" });

    const ds = await DataSource.create({
      name: "AISHE Portal",
      organization: "Ministry of Education",
      website: "https://aishe.gov.in",
      sourceType: "GOVERNMENT",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const instPayload = {
      name: "Indian Institute of Science",
      slug: "iisc-bengaluru-test",
      institutionType: "RESEARCH_INSTITUTE",
      description: "Public deemed university and scientific research institution.",
      category: String(higherCat._id),
      state: "Karnataka",
      city: "Bengaluru",
      website: "https://iisc.ac.in",
      ownershipType: "AUTONOMOUS",
      establishedYear: 1909,
      dataSource: String(ds._id),
      sourceName: "Ministry of Education",
      sourceUrl: "https://education.gov.in/iisc",
    };

    const userDenied = await request(app)
      .post("/api/v1/admin/education/institutions")
      .set("Authorization", `Bearer ${userToken}`)
      .send(instPayload);
    assert.equal(userDenied.status, 403);

    const badUrl = await request(app)
      .post("/api/v1/admin/education/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...instPayload, website: "javascript:alert(1)" });
    assert.equal(badUrl.status, 400);

    const createdInst = await request(app)
      .post("/api/v1/admin/education/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(instPayload);
    assert.equal(createdInst.status, 201);
    const instId = createdInst.body.data.institution._id;

    // Duplicate institution in same city/state rejected 409
    const dupInst = await request(app)
      .post("/api/v1/admin/education/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...instPayload, name: "indian institute of science", slug: "iisc-dup" });
    assert.equal(dupInst.status, 409);

    // Unverified excluded publicly
    const unverifiedInst = await request(app).get("/api/v1/education/institutions/iisc-bengaluru-test");
    assert.equal(unverifiedInst.status, 404);

    await request(app)
      .patch(`/api/v1/admin/education/institutions/${instId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const pubInst = await request(app).get(
      "/api/v1/education/institutions?state=Karnataka&ownershipType=AUTONOMOUS"
    );
    assert.equal(pubInst.status, 200);
    assert.equal(pubInst.body.data.institutions.length, 1);
    assert.equal(pubInst.body.data.institutions[0].createdBy, undefined);

    // Referenced DataSource protected 409
    const delDs = await request(app)
      .delete(`/api/v1/admin/data-sources/${ds._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delDs.status, 409);

    // Substantive edit resets verification
    const editInst = await request(app)
      .patch(`/api/v1/admin/education/institutions/${instId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated institutional description pending review." });
    assert.equal(editInst.status, 200);
    assert.equal(editInst.body.data.institution.verificationStatus, "PENDING");
    assert.equal(editInst.body.data.institution.verifiedBy, null);

    // Re-verify institution
    await request(app)
      .patch(`/api/v1/admin/education/institutions/${instId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Initiative invalid date order rejected
    const badInitDates = await request(app)
      .post("/api/v1/admin/education/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Invalid Dates Scholarship",
        description: "Test description.",
        category: String(schemeCat._id),
        launchDate: "2023-05-01",
        endDate: "2022-01-01",
        sourceName: "MOE",
        sourceUrl: "https://education.gov.in",
      });
    assert.equal(badInitDates.status, 400);

    const initRes = await request(app)
      .post("/api/v1/admin/education/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "National Foundational Literacy Mission Reference",
        slug: "fln-mission-ref",
        description: "National foundational learning mission reference.",
        category: String(schemeCat._id),
        initiativeType: "LITERACY_PROGRAMME",
        status: "ACTIVE",
        launchDate: "2021-07-05",
        dataSource: String(ds._id),
        sourceName: "Ministry of Education",
        sourceUrl: "https://education.gov.in/nipun",
        isFeatured: true,
      });
    assert.equal(initRes.status, 201);
    const initId = initRes.body.data.initiative._id;
    await request(app)
      .patch(`/api/v1/admin/education/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // EducationInitiative references DataSource -> 409; unreferenced DataSource deletes -> 200
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${ds._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
    const unusedDs = await DataSource.create({
      name: "Unused Edu Source",
      organization: "Unused",
      website: "https://example.org",
      sourceType: "OTHER",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${unusedDs._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    // Substantive edit on EducationInitiative resets verification & hides publicly until re-verified
    const editInitRes = await request(app)
      .patch(`/api/v1/admin/education/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated literacy summary pending review." });
    assert.equal(editInitRes.status, 200);
    assert.equal(editInitRes.body.data.initiative.verificationStatus, "PENDING");
    assert.equal(editInitRes.body.data.initiative.verifiedBy, null);
    assert.equal(editInitRes.body.data.initiative.verifiedAt, null);
    assert.equal((await request(app).get("/api/v1/education/initiatives/fln-mission-ref")).status, 404);
    await request(app)
      .patch(`/api/v1/admin/education/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal((await request(app).get("/api/v1/education/initiatives/fln-mission-ref")).status, 200);

    // Linked Phase 4 Indicator + Report
    const eduIndCat = await IndicatorCategory.findOne({ slug: "education" });
    const litInd = await createIndicator(
      {
        name: "National Literacy Rate",
        slug: "literacy-rate",
        description: "Literacy fixture.",
        category: String(eduIndCat._id),
        unit: "%",
        dataType: "PERCENTAGE",
      },
      adminUser._id
    );
    const litObs = await createObservation(
      litInd._id,
      {
        value: 77.7,
        geographyLevel: "NATIONAL",
        reportingYear: 2018,
        periodType: "ANNUAL",
        periodLabel: "2017-18",
        periodStart: "2017-07-01",
        periodEnd: "2018-06-30",
        sourceName: "NSS 75th Round",
        sourceUrl: "https://mospi.gov.in/nss",
      },
      adminUser._id
    );
    await verifyObservation(litObs._id, "VERIFIED", adminUser._id);

    // Also create second verified Education indicator + check Report reference & indicator filtering rules
    const gerInd = await createIndicator(
      {
        name: "Higher Education Gross Enrolment Ratio",
        slug: "higher-education-ger",
        description: "Valid unrelated indicator control.",
        category: String(eduIndCat._id),
        unit: "%",
        dataType: "PERCENTAGE",
      },
      adminUser._id
    );
    const gerObs = await createObservation(
      gerInd._id,
      {
        value: 28.4,
        geographyLevel: "NATIONAL",
        reportingYear: 2022,
        periodType: "ANNUAL",
        periodLabel: "AISHE 2021-22",
        periodStart: "2021-04-01",
        periodEnd: "2022-03-31",
        sourceName: "AISHE",
        sourceUrl: "https://aishe.gov.in",
      },
      adminUser._id
    );
    await verifyObservation(gerObs._id, "VERIFIED", adminUser._id);

    // Unverified institution/initiative or missing ref rejected on publish and published update
    const unverifiedEduInst = await EducationalInstitution.create({
      name: "Pending College",
      slug: "pending-college-edu",
      description: "Unverified.",
      category: higherCat._id,
      sourceName: "UGC",
      sourceUrl: "https://ugc.gov.in",
      verificationStatus: "UNVERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const unverifiedEduInit = await EducationInitiative.create({
      title: "Pending Edu Scheme",
      slug: "pending-edu-scheme",
      description: "Unverified.",
      category: schemeCat._id,
      sourceName: "MOE",
      sourceUrl: "https://education.gov.in",
      verificationStatus: "UNVERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const badRefDraft = await request(app)
      .post("/api/v1/admin/education/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Unverified Ref Report",
        summary: "Summary.",
        content: "Content.",
        category: String(higherCat._id),
        relatedInstitutions: [String(unverifiedEduInst._id)],
        relatedInitiatives: [String(unverifiedEduInit._id)],
        sources: [{ sourceName: "MOE", sourceUrl: "https://education.gov.in" }],
      });
    assert.equal(badRefDraft.status, 201);
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/education/reports/${badRefDraft.body.data.report._id}/publish`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );

    const repRes = await request(app)
      .post("/api/v1/admin/education/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "India Literacy & Research Capacity Overview",
        slug: "india-literacy-research-overview",
        summary: "Analytical summary of public literacy and higher research institutes.",
        content: "Educational analysis backed by NSS and MOE references.",
        category: String(higherCat._id),
        reportType: "EDUCATION_OVERVIEW",
        relatedInstitutions: [instId],
        relatedInitiatives: [initId],
        relatedIndicators: ["literacy-rate", "higher-education-ger"],
        sources: [{ sourceName: "MOE", sourceUrl: "https://education.gov.in/report" }],
      });
    assert.equal(repRes.status, 201);
    const repId = repRes.body.data.report._id;

    // Draft hidden publicly
    assert.equal((await request(app).get("/api/v1/education/reports/india-literacy-research-overview")).status, 404);

    // Publish report
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/education/reports/${repId}/publish`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    const pubRep = await request(app).get("/api/v1/education/reports/india-literacy-research-overview");
    assert.equal(pubRep.status, 200);
    assert.equal(pubRep.body.data.report.relatedInstitutions.length, 1);
    assert.equal(pubRep.body.data.report.relatedInitiatives.length, 1);
    assert.equal(pubRep.body.data.linkedIndicators.length, 2);

    // Updating published report rejects invalid/unverified refs
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/education/reports/${repId}`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ relatedInstitutions: [String(unverifiedEduInst._id)] })
      ).status,
      400
    );

    // Public search & overview (before deactivating relations)
    const searchRes = await request(app).get("/api/v1/education/search?q=India&limit=20");
    assert.equal(searchRes.status, 200);
    const searchTypes = new Set(searchRes.body.data.results.map((r) => r.contentType));
    assert.ok(searchTypes.has("INSTITUTION"));
    assert.ok(searchTypes.has("REPORT"));

    // Post-publication unverification & deactivation hides institution & initiative; unverified/inactive indicator hides while ger stays visible
    await request(app)
      .patch(`/api/v1/admin/education/institutions/${instId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ address: "Bengaluru Campus Updated" });
    await request(app)
      .patch(`/api/v1/admin/education/initiatives/${initId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    await verifyObservation(litObs._id, "PENDING", adminUser._id);

    const afterMut = await request(app).get("/api/v1/education/reports/india-literacy-research-overview");
    assert.equal(afterMut.status, 200);
    assert.equal(afterMut.body.data.report.relatedInstitutions.length, 0);
    assert.equal(afterMut.body.data.report.relatedInitiatives.length, 0);
    assert.equal(afterMut.body.data.linkedIndicators.length, 1);
    assert.equal(afterMut.body.data.linkedIndicators[0].slug, "higher-education-ger");

    // Unknown indicator category filter on /education/indicators returns empty list cleanly
    const unknownIndFilter = await request(app).get("/api/v1/education/indicators?category=energy");
    assert.equal(unknownIndFilter.status, 200);
    assert.equal(unknownIndFilter.body.data.indicators.length, 0);
  });

  it("initializes education indicators idempotently without overwriting verified observations and handles missing category", async () => {
    const emptyOverview = await request(app).get("/api/v1/education/overview");
    assert.equal(emptyOverview.status, 200);
    assert.equal(emptyOverview.body.data.dataAvailable, false);

    const first = await request(app)
      .post("/api/v1/admin/education/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.created, SUPPORTED_EDUCATION_INDICATORS.length);

    assert.equal((await request(app).get("/api/v1/education/indicators")).body.data.indicators.length, 0);

    const litInd = await Indicator.findOne({ slug: "literacy-rate" });
    const obs = await createObservation(
      litInd._id,
      {
        value: 74.04,
        geographyLevel: "NATIONAL",
        reportingYear: 2011,
        periodType: "ANNUAL",
        periodLabel: "Census 2011",
        periodStart: "2011-01-01",
        periodEnd: "2011-12-31",
        sourceName: "Census of India",
        sourceUrl: "https://censusindia.gov.in",
      },
      adminUser._id
    );
    await verifyObservation(obs._id, "VERIFIED", adminUser._id);

    const second = await request(app)
      .post("/api/v1/admin/education/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.created, 0);
    const reloaded = await Indicator.findById(litInd._id).lean();
    assert.equal(reloaded.value, 74.04);
    assert.equal(reloaded.verificationStatus, "VERIFIED");

    await IndicatorCategory.deleteOne({ slug: "education" });
    const missingCat = await request(app)
      .post("/api/v1/admin/education/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(missingCat.status, 400);
  });
});

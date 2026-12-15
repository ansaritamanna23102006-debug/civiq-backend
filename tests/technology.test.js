import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_tech";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_tech_123456";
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
const { default: DataSource } = await import("../src/models/DataSource.js");
const { seedTechnologyCategories } = await import("../src/services/technologyService.js");
const { SUPPORTED_TECHNOLOGY_INDICATORS } = await import("../src/services/technologyIndicatorService.js");
const { seedDataSources, seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createObservation, verifyObservation } = await import("../src/services/indicatorAdminService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 6 — Categories, Indicators, Overview & Search", () => {
  let adminUser;
  let adminToken;
  let userToken;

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
      DataSource.syncIndexes(),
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
      DataSource.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Tech Admin",
      email: "techadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Tech User",
      email: "techuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    await seedDataSources();
    await seedTechnologyCategories();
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
      DataSource.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("handles technology category seeding, CRUD, inactive exclusion, duplicate slugs, and reference protection", async () => {
    const again = await seedTechnologyCategories();
    assert.equal(again.length, 12);

    const dup = await request(app)
      .post("/api/v1/admin/technology/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Space Duplicate", slug: "space-astronomy" });
    assert.equal(dup.status, 409);

    const hidden = await request(app)
      .post("/api/v1/admin/technology/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Hidden Tech Category", slug: "hidden-tech-cat", isActive: false });
    assert.equal(hidden.status, 201);

    const publicList = await request(app).get("/api/v1/technology/categories");
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.categories.length, 12);
    assert.ok(!publicList.body.data.categories.some((c) => c.slug === "hidden-tech-cat"));

    const hiddenDetail = await request(app).get("/api/v1/technology/categories/hidden-tech-cat");
    assert.equal(hiddenDetail.status, 404);

    // Categories referenced by Organization, Initiative, or Report cannot be deleted
    const aiCat = await TechnologyCategory.findOne({ slug: "artificial-intelligence" });
    const quantCat = await TechnologyCategory.findOne({ slug: "quantum-technology" });
    const bioCat = await TechnologyCategory.findOne({ slug: "biotechnology" });

    const refOrg = await TechnologyOrganization.create({
      name: "Ref Guard Tech Org",
      slug: "ref-guard-tech-org",
      description: "Test org holding category reference.",
      category: aiCat._id,
      sourceName: "DST",
      sourceUrl: "https://dst.gov.in",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await TechnologyInitiative.create({
      title: "Quantum Ref Guard Init",
      slug: "quantum-ref-guard-init",
      shortDescription: "Initiative holding quantum category.",
      category: quantCat._id,
      organization: refOrg._id,
      sourceName: "DST",
      sourceUrl: "https://dst.gov.in",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await TechnologyReport.create({
      title: "Biotech Ref Guard Report",
      slug: "biotech-ref-guard-report",
      summary: "Report holding biotech category.",
      content: "Body",
      category: bioCat._id,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const delInUse = await request(app)
      .delete(`/api/v1/admin/technology/categories/${aiCat._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delInUse.status, 409);

    const delInitCat = await request(app)
      .delete(`/api/v1/admin/technology/categories/${quantCat._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delInitCat.status, 409);

    const delRepCat = await request(app)
      .delete(`/api/v1/admin/technology/categories/${bioCat._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delRepCat.status, 409);

    const delFree = await request(app)
      .delete(`/api/v1/admin/technology/categories/${hidden.body.data.category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delFree.status, 200);
  });

  it("initializes canonical technology indicators idempotently, preserves verified snapshots, and hides unverified values", async () => {
    const unauth = await request(app).post("/api/v1/admin/technology/indicators/init");
    assert.equal(unauth.status, 401);

    const userDenied = await request(app)
      .post("/api/v1/admin/technology/indicators/init")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(userDenied.status, 403);

    const first = await request(app)
      .post("/api/v1/admin/technology/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.created, SUPPORTED_TECHNOLOGY_INDICATORS.length);
    assert.equal(first.body.data.existing, 0);

    // Unverified/null indicators do not leak publicly
    const emptyInds = await request(app).get("/api/v1/technology/indicators");
    assert.equal(emptyInds.status, 200);
    assert.equal(emptyInds.body.data.indicators.length, 0);

    const unverifiedDetail = await request(app).get(
      "/api/v1/technology/indicators/rd-expenditure-pct-gdp"
    );
    assert.equal(unverifiedDetail.status, 404);

    // Add + verify Phase 4 observations across both mapped categories (technology-innovation and energy)
    const rdInd = await Indicator.findOne({ slug: "rd-expenditure-pct-gdp" });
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
        sourceName: "DST R&D Statistics",
        sourceUrl: "https://dst.gov.in/test-rd",
      },
      adminUser._id
    );
    await verifyObservation(rdObs._id, "VERIFIED", adminUser._id);

    const energyInd = await Indicator.findOne({ slug: "renewable-energy-capacity-gw" });
    const energyObs = await createObservation(
      energyInd._id,
      {
        value: 190.5,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: "2023-04-01",
        periodEnd: "2024-03-31",
        sourceName: "MNRE",
        sourceUrl: "https://mnre.gov.in/test",
      },
      adminUser._id
    );
    await verifyObservation(energyObs._id, "VERIFIED", adminUser._id);

    const publicInds = await request(app).get("/api/v1/technology/indicators");
    assert.equal(publicInds.status, 200);
    assert.equal(publicInds.body.data.indicators.length, 2);
    assert.equal(publicInds.body.data.indicators[0].createdBy, undefined);

    const detail = await request(app).get("/api/v1/technology/indicators/rd-expenditure-pct-gdp");
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.latestObservation.value, 0.64);

    const history = await request(app).get(
      "/api/v1/technology/indicators/rd-expenditure-pct-gdp/history"
    );
    assert.equal(history.status, 200);
    assert.equal(history.body.data.observations.length, 1);

    // Re-running init preserves verified snapshot
    const second = await request(app)
      .post("/api/v1/admin/technology/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.created, 0);
    assert.equal(second.body.data.existing, SUPPORTED_TECHNOLOGY_INDICATORS.length);
    const reloaded = await Indicator.findById(rdInd._id).lean();
    assert.equal(reloaded.verificationStatus, "VERIFIED");
    assert.equal(reloaded.value, 0.64);

    // Explicit configuration error when a required Phase 4 category is absent
    await IndicatorCategory.deleteOne({ slug: "energy" });
    const missingCatInit = await request(app)
      .post("/api/v1/admin/technology/indicators/init")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(missingCatInit.status, 400);
  });

  it("returns honest empty overview and searches across verified/published technology content without leaking private records", async () => {
    const emptyOverview = await request(app).get("/api/v1/technology/overview");
    assert.equal(emptyOverview.status, 200);
    assert.equal(emptyOverview.body.data.dataAvailable, false);
    assert.equal(emptyOverview.body.data.featuredInitiatives.length, 0);

    const missingQ = await request(app).get("/api/v1/technology/search");
    assert.equal(missingQ.status, 400);

    const longQ = await request(app).get(`/api/v1/technology/search?q=${"a".repeat(101)}`);
    assert.equal(longQ.status, 400);

    const badLimit = await request(app).get("/api/v1/technology/search?q=space&limit=500");
    assert.equal(badLimit.status, 400);

    const spaceCat = await TechnologyCategory.findOne({ slug: "space-astronomy" });
    const verifiedOrg = await TechnologyOrganization.create({
      name: "Indian Space Research Agency Test",
      slug: "indian-space-research-test",
      description: "National space agency conducting orbital research.",
      organizationType: "SPACE_ORGANIZATION",
      category: spaceCat._id,
      sourceName: "DOS",
      sourceUrl: "https://dos.gov.in/test",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const unverifiedOrg = await TechnologyOrganization.create({
      name: "Unverified Space Lab",
      slug: "unverified-space-lab",
      description: "Pending verification.",
      category: spaceCat._id,
      sourceName: "Lab",
      sourceUrl: "https://example.org",
      verificationStatus: "UNVERIFIED",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await TechnologyInitiative.create([
      {
        title: "Orbital Quantum Link Test",
        slug: "orbital-quantum-link",
        shortDescription: "Verified space communication demonstration.",
        category: spaceCat._id,
        organization: verifiedOrg._id,
        initiativeType: "SPACE_MISSION",
        status: "IN_PROGRESS",
        sourceName: "ISRO",
        sourceUrl: "https://isro.gov.in/test",
        verificationStatus: "VERIFIED",
        verifiedBy: adminUser._id,
        verifiedAt: new Date(),
        isFeatured: true,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        title: "Hidden Unverified Space Mission",
        slug: "hidden-unverified-space",
        shortDescription: "Should stay hidden from search.",
        category: spaceCat._id,
        organization: unverifiedOrg._id,
        sourceName: "ISRO",
        sourceUrl: "https://isro.gov.in/hidden",
        verificationStatus: "UNVERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    await TechnologyReport.create([
      {
        title: "Space Telemetry Explained",
        slug: "space-telemetry-explained",
        summary: "Published space report.",
        content: "Educational analysis on satellite telemetry.",
        category: spaceCat._id,
        sources: [{ sourceName: "DOS", sourceUrl: "https://dos.gov.in" }],
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        title: "Space Draft Confidential",
        slug: "space-draft-confidential",
        summary: "Unpublished draft.",
        content: "Must never appear in public search.",
        category: spaceCat._id,
        status: "DRAFT",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const searchRes = await request(app).get("/api/v1/technology/search?q=Space&limit=20");
    assert.equal(searchRes.status, 200);
    const types = new Set(searchRes.body.data.results.map((r) => r.contentType));
    assert.ok(types.has("CATEGORY"));
    assert.ok(types.has("ORGANIZATION"));
    assert.ok(types.has("INITIATIVE"));
    assert.ok(types.has("REPORT"));
    assert.ok(!searchRes.body.data.results.some((r) => r.slug === "unverified-space-lab"));
    assert.ok(!searchRes.body.data.results.some((r) => r.slug === "hidden-unverified-space"));
    assert.ok(!searchRes.body.data.results.some((r) => r.slug === "space-draft-confidential"));
    assert.ok(searchRes.body.data.results.every((r) => r.createdBy === undefined));

    const searchPage2 = await request(app).get("/api/v1/technology/search?q=Space&page=2&limit=2");
    assert.equal(searchPage2.status, 200);
    assert.equal(searchPage2.body.data.results.length, 2);
    assert.equal(searchPage2.body.data.pagination.total, searchRes.body.data.results.length);
  });
});

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_report";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_report_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: EconomyCategory } = await import("../src/models/EconomyCategory.js");
const { default: IndustrySector } = await import("../src/models/IndustrySector.js");
const { default: EconomicReport } = await import("../src/models/EconomicReport.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { seedEconomyCategories, seedIndustrySectors } = await import("../src/services/industryService.js");
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 5 — Economic Reports & Explainers", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let budgetCat;
  let mfgSector;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      EconomyCategory.syncIndexes(),
      IndustrySector.syncIndexes(),
      EconomicReport.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      EconomyCategory.deleteMany({}),
      IndustrySector.deleteMany({}),
      EconomicReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Report Admin",
      email: "reportadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Report User",
      email: "reportuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    const econCats = await seedEconomyCategories();
    budgetCat = econCats.find((c) => c.slug === "government-budget");
    const sectors = await seedIndustrySectors();
    mfgSector = sectors.find((s) => s.slug === "manufacturing");
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      EconomyCategory.deleteMany({}),
      IndustrySector.deleteMany({}),
      EconomicReport.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("manages draft/publish/archive lifecycle, enforces ADMIN auth, and resolves verified related indicators and sources", async () => {
    const indCats = await seedIndicatorCategories();
    const econIndCat = indCats.find((c) => c.slug === "economy-gdp");
    await Indicator.create([
      {
        name: "Fiscal Deficit (% of GDP)",
        slug: "fiscal-deficit-pct-gdp",
        description: "Central government fiscal deficit percentage of GDP fixture.",
        category: econIndCat._id,
        unit: "% of GDP",
        dataType: "PERCENTAGE",
        geographyLevel: "NATIONAL",
        value: 5.6,
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: new Date("2023-04-01"),
        periodEnd: new Date("2024-03-31"),
        sourceName: "Union Budget",
        sourceUrl: "https://indiabudget.gov.in",
        verificationStatus: "VERIFIED",
        isActive: true,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        name: "Draft Only Indicator",
        slug: "unverified-ind",
        description: "Unverified indicator fixture.",
        category: econIndCat._id,
        unit: "%",
        dataType: "PERCENTAGE",
        geographyLevel: "NATIONAL",
        verificationStatus: "UNVERIFIED",
        isActive: true,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const payload = {
      title: "Understanding India's Capital Expenditure and Fiscal Consolidation",
      summary: "An original explainer distinguishing capital outlay from revenue expenditure.",
      content:
        "Public capital expenditure creates long-lived infrastructure assets while fiscal deficit measures the borrowing requirement.",
      category: String(budgetCat._id),
      reportType: "EXPLAINER",
      keyTakeaways: ["Capital expenditure supports logistics and manufacturing."],
      background: "Union Budget documents classify expenditure into capital and revenue heads.",
      whyItMatters: "Helps citizens read budget numbers with primary source context.",
      relatedIndicators: ["fiscal-deficit-pct-gdp", "unverified-ind"],
      relatedSectors: [String(mfgSector._id)],
      sources: [
        {
          sourceName: "Union Budget of India",
          sourceUrl: "https://indiabudget.gov.in/test-doc",
        },
      ],
    };

    const unauth = await request(app).post("/api/v1/admin/economy/reports").send(payload);
    assert.equal(unauth.status, 401);

    const userDenied = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, status: "PUBLISHED" });
    assert.equal(massAssign.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.report.status, "DRAFT");
    const reportId = created.body.data.report._id;
    const reportSlug = created.body.data.report.slug;

    // Draft excluded publicly
    const draftList = await request(app).get("/api/v1/economy/reports");
    assert.equal(draftList.status, 200);
    assert.equal(draftList.body.data.reports.length, 0);

    const draftDetail = await request(app).get(`/api/v1/economy/reports/${reportSlug}`);
    assert.equal(draftDetail.status, 404);

    // Invalid ObjectId returns 400
    const badId = await request(app)
      .patch("/api/v1/admin/economy/reports/invalid-id/publish")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(badId.status, 400);

    // Publish report
    const published = await request(app)
      .patch(`/api/v1/admin/economy/reports/${reportId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(published.status, 200);
    assert.equal(published.body.data.report.status, "PUBLISHED");
    assert.ok(published.body.data.report.publishedAt);

    const publicList = await request(app).get(
      "/api/v1/economy/reports?category=government-budget&reportType=EXPLAINER"
    );
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.reports.length, 1);

    const detail = await request(app).get(`/api/v1/economy/reports/${reportSlug}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.linkedIndicators.length, 1);
    assert.equal(detail.body.data.linkedIndicators[0].slug, "fiscal-deficit-pct-gdp");
    assert.equal(detail.body.data.report.sources.length, 1);
    assert.equal(detail.body.data.report.createdBy, undefined);

    // Reject missing indicator reference, inactive sector reference, and removing published sources; preserve publishedAt
    const badInd = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, title: "Bad Indicator Link Test", relatedIndicators: ["does-not-exist-ind"] });
    assert.equal(badInd.status, 400);

    const inactiveSector = await IndustrySector.create({
      name: "Dormant Sector",
      slug: "dormant-sector",
      description: "Inactive test sector",
      isActive: false,
      createdBy: adminUser._id,
    });
    const badSec = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, title: "Inactive Sector Link Test", relatedSectors: [String(inactiveSector._id)] });
    assert.equal(badSec.status, 400);

    const emptySourcesDraft = await request(app)
      .post("/api/v1/admin/economy/reports")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, title: "SourcPreserve Draft", relatedSectors: [], sources: [] });
    assert.equal(emptySourcesDraft.status, 201);
    const pubWithoutSource = await request(app)
      .patch(`/api/v1/admin/economy/reports/${emptySourcesDraft.body.data.report._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pubWithoutSource.status, 400);

    const stripSourcesPublished = await request(app)
      .patch(`/api/v1/admin/economy/reports/${reportId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sources: [] });
    assert.equal(stripSourcesPublished.status, 400);

    const origPublishedAt = published.body.data.report.publishedAt;
    const validUpdate = await request(app)
      .patch(`/api/v1/admin/economy/reports/${reportId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ summary: "Updated summary retaining sources and publishedAt." });
    assert.equal(validUpdate.status, 200);
    assert.equal(validUpdate.body.data.report.publishedAt, origPublishedAt);

    // Archive hides report publicly
    const archived = await request(app)
      .patch(`/api/v1/admin/economy/reports/${reportId}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(archived.status, 200);
    assert.equal(archived.body.data.report.status, "ARCHIVED");

    const afterArchive = await request(app).get(`/api/v1/economy/reports/${reportSlug}`);
    assert.equal(afterArchive.status, 404);
  });
});

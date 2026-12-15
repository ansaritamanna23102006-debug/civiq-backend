import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_news";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_news_tests_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: NewsCategory } = await import("../src/models/NewsCategory.js");
const { default: News, NEWS_STATUSES, VERIFICATION_STATUSES } = await import("../src/models/News.js");

describe("CIVIQ Backend Phase 3 — Public News API", () => {
  let adminUser;
  let techCategory;
  let economyCategory;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([User.syncIndexes(), NewsCategory.syncIndexes(), News.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);

    adminUser = await User.create({
      fullName: "Admin Editor",
      email: "editor@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });

    techCategory = await NewsCategory.create({
      name: "Science & Technology",
      slug: "science-technology",
      description: "Science and technology updates",
      icon: "cpu",
      isActive: true,
    });

    economyCategory = await NewsCategory.create({
      name: "Business & Economy",
      slug: "business-economy",
      description: "Economic updates",
      icon: "trending-up",
      isActive: true,
    });

    await News.create([
      {
        title: "India Launches Semiconductor Fab Mission Phase Two",
        slug: "india-semiconductor-fab-mission-phase-two",
        summary: "Cabinet approves incentives for domestic semiconductor fabrication units.",
        content: "Detailed policy explainer on India's domestic chip manufacturing ecosystem.",
        category: techCategory._id,
        tags: ["semiconductors", "manufacturing", "dpi"],
        region: "State",
        state: "Gujarat",
        status: NEWS_STATUSES.PUBLISHED,
        isFeatured: true,
        publishedAt: new Date("2026-12-10T10:00:00Z"),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "Press Information Bureau",
        sourceUrl: "https://pib.gov.in/PressReleasePage.aspx?PRID=1001",
        originalPublishedAt: new Date("2026-12-10T08:00:00Z"),
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
        verifiedAt: new Date("2026-12-10T11:00:00Z"),
        additionalSources: [
          { sourceName: "Ministry of Electronics & IT", sourceUrl: "https://www.meity.gov.in" },
        ],
        background: "India imports a large share of logic and memory chips.",
        whyItMatters: "Domestic fabrication reduces supply-chain vulnerability.",
        whoIsAffected: "Electronics manufacturers, engineering graduates, and EV automakers.",
        keyTakeaways: ["Fiscal support for fabs", "Workforce skilling program"],
        importantFacts: ["Multiple fabrication clusters planned"],
        relatedTopics: ["digital-infrastructure", "make-in-india"],
      },
      {
        title: "RBI Outlines Digital Payments Resilience Framework",
        slug: "rbi-digital-payments-resilience-framework",
        summary: "New guidelines strengthen uptime and fraud monitoring for UPI networks.",
        content: "Explainer on RBI resilience standards and real-time payment infrastructure.",
        category: economyCategory._id,
        tags: ["upi", "fintech", "dpi"],
        region: "India",
        status: NEWS_STATUSES.PUBLISHED,
        isFeatured: false,
        publishedAt: new Date("2026-12-12T10:00:00Z"),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "Reserve Bank of India",
        sourceUrl: "https://www.rbi.org.in",
        verificationStatus: VERIFICATION_STATUSES.PENDING,
        relatedTopics: ["digital-infrastructure"],
      },
      {
        title: "Quantum Computing Research Hub Expansion",
        slug: "quantum-computing-research-hub-expansion",
        summary: "National Quantum Mission funds four thematic research hubs.",
        content: "Overview of quantum communication and metrology milestones.",
        category: techCategory._id,
        tags: ["quantum", "research"],
        region: "India",
        status: NEWS_STATUSES.PUBLISHED,
        isFeatured: false,
        publishedAt: new Date("2026-12-05T10:00:00Z"),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "Department of Science & Technology",
        sourceUrl: "https://dst.gov.in",
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      },
      {
        title: "Unpublished Draft Policy Analysis",
        slug: "unpublished-draft-policy-analysis",
        summary: "Draft summary not ready for public.",
        content: "Internal draft content.",
        category: techCategory._id,
        tags: ["semiconductors"],
        status: NEWS_STATUSES.DRAFT,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "PIB",
        sourceUrl: "https://pib.gov.in",
      },
      {
        title: "Archived Historical Policy Brief",
        slug: "archived-historical-policy-brief",
        summary: "Old archived article.",
        content: "Archived content.",
        category: economyCategory._id,
        tags: ["economy"],
        status: NEWS_STATUSES.ARCHIVED,
        publishedAt: new Date("2026-01-01T10:00:00Z"),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "PIB",
        sourceUrl: "https://pib.gov.in",
      },
    ]);
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);
    await disconnectDB();
  });

  it("lists only published articles with pagination and hides admin fields", async () => {
    const res = await request(app).get("/api/v1/news?page=1&limit=2");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.articles.length, 2);
    assert.deepEqual(res.body.data.pagination, {
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const statuses = res.body.data.articles.map((a) => a.status);
    assert.ok(statuses.every((s) => s === "PUBLISHED"));
    assert.equal(res.body.data.articles[0].slug, "rbi-digital-payments-resilience-framework");
    assert.equal(res.body.data.articles[0].createdBy, undefined);
    assert.equal(res.body.data.articles[0].updatedBy, undefined);
  });

  it("returns featured and latest published articles", async () => {
    const featuredRes = await request(app).get("/api/v1/news/featured");
    assert.equal(featuredRes.status, 200);
    assert.equal(featuredRes.body.data.articles.length, 1);
    assert.equal(featuredRes.body.data.articles[0].isFeatured, true);

    const latestRes = await request(app).get("/api/v1/news/latest?limit=2");
    assert.equal(latestRes.status, 200);
    assert.equal(latestRes.body.data.articles.length, 2);
    assert.equal(latestRes.body.data.articles[0].slug, "rbi-digital-payments-resilience-framework");
  });

  it("filters by category, tag, region, state, and date range", async () => {
    const byCategory = await request(app).get("/api/v1/news?category=science-technology");
    assert.equal(byCategory.status, 200);
    assert.equal(byCategory.body.data.articles.length, 2);

    const byTag = await request(app).get("/api/v1/news?tag=semiconductors");
    assert.equal(byTag.status, 200);
    assert.equal(byTag.body.data.articles.length, 1);

    const byRegionState = await request(app).get("/api/v1/news?region=State&state=gujarat");
    assert.equal(byRegionState.status, 200);
    assert.equal(byRegionState.body.data.articles.length, 1);

    const byDate = await request(app).get(
      "/api/v1/news?fromDate=2026-12-09T00:00:00Z&toDate=2026-12-15T00:00:00Z"
    );
    assert.equal(byDate.status, 200);
    assert.equal(byDate.body.data.articles.length, 2);
  });

  it("searches published articles safely with MongoDB text index and combined filters", async () => {
    const searchRes = await request(app).get(
      "/api/v1/news?search=semiconductor&category=science-technology&fromDate=2026-12-01T00:00:00Z&toDate=2026-12-15T00:00:00Z&page=1&limit=5"
    );
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.articles.length, 1);
    assert.equal(searchRes.body.data.articles[0].slug, "india-semiconductor-fab-mission-phase-two");
    assert.equal(searchRes.body.data.pagination.total, 1);

    const plan = await News.find({ status: NEWS_STATUSES.PUBLISHED, $text: { $search: "semiconductor" } })
      .explain("executionStats");
    const serializedPlan = JSON.stringify(plan.queryPlanner.winningPlan);
    assert.match(serializedPlan, /TEXT/);

    const maliciousSearch = await request(app).get("/api/v1/news?search=$where.*[]()");
    assert.equal(maliciousSearch.status, 200);
    assert.equal(maliciousSearch.body.data.articles.length, 0);
  });

  it("returns published article by slug with full context and source attribution, and 404 for unknown/draft/archived", async () => {
    const res = await request(app).get("/api/v1/news/india-semiconductor-fab-mission-phase-two");
    assert.equal(res.status, 200);
    const article = res.body.data.article;
    assert.equal(article.sourceName, "Press Information Bureau");
    assert.equal(article.sourceUrl, "https://pib.gov.in/PressReleasePage.aspx?PRID=1001");
    assert.equal(article.additionalSources.length, 1);
    assert.equal(article.verificationStatus, "VERIFIED");
    assert.ok(article.background);
    assert.ok(article.whyItMatters);
    assert.ok(article.whoIsAffected);
    assert.equal(article.keyTakeaways.length, 2);
    assert.equal(article.createdBy, undefined);
    assert.equal(article.updatedBy, undefined);
    assert.equal(article.verifiedBy, undefined);

    const draftRes = await request(app).get("/api/v1/news/unpublished-draft-policy-analysis");
    assert.equal(draftRes.status, 404);

    const archivedRes = await request(app).get("/api/v1/news/archived-historical-policy-brief");
    assert.equal(archivedRes.status, 404);

    const unknownRes = await request(app).get("/api/v1/news/does-not-exist-slug");
    assert.equal(unknownRes.status, 404);
  });

  it("returns related published articles excluding current, drafts, and archived articles", async () => {
    const res = await request(app).get("/api/v1/news/india-semiconductor-fab-mission-phase-two/related");
    assert.equal(res.status, 200);
    const slugs = res.body.data.articles.map((a) => a.slug);
    assert.ok(!slugs.includes("india-semiconductor-fab-mission-phase-two"));
    assert.ok(!slugs.includes("unpublished-draft-policy-analysis"));
    assert.ok(!slugs.includes("archived-historical-policy-brief"));
    assert.ok(slugs.includes("rbi-digital-payments-resilience-framework"));
    assert.ok(slugs.includes("quantum-computing-research-hub-expansion"));
  });
});

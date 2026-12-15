import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_news_cat";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_news_cat_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: NewsCategory } = await import("../src/models/NewsCategory.js");
const { default: News, NEWS_STATUSES } = await import("../src/models/News.js");
const { seedNewsCategories } = await import("../src/services/newsCategoryService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 3 — News Categories", () => {
  let adminToken;
  let adminUser;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([User.syncIndexes(), NewsCategory.syncIndexes(), News.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);

    adminUser = await User.create({
      fullName: "Category Admin",
      email: "catadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(adminUser);
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);
    await disconnectDB();
  });

  it("seeds the 14 default categories idempotently", async () => {
    const first = await seedNewsCategories();
    const second = await seedNewsCategories();
    assert.equal(first.length, 14);
    assert.equal(second.length, 14);
  });

  it("lists active categories with published article counts and excludes inactive categories", async () => {
    const activeCat = await NewsCategory.create({
      name: "Space & Research",
      slug: "space-research",
      isActive: true,
    });
    const inactiveCat = await NewsCategory.create({
      name: "Hidden Category",
      slug: "hidden-category",
      isActive: false,
    });

    await News.create([
      {
        title: "ISRO Lunar Orbiter Milestone",
        slug: "isro-lunar-orbiter-milestone",
        summary: "Orbiter completes mapping cycle.",
        content: "Detailed science brief.",
        category: activeCat._id,
        status: NEWS_STATUSES.PUBLISHED,
        publishedAt: new Date(),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "ISRO",
        sourceUrl: "https://www.isro.gov.in",
      },
      {
        title: "ISRO Draft Mission Note",
        slug: "isro-draft-mission-note",
        summary: "Draft mission brief.",
        content: "Draft content.",
        category: activeCat._id,
        status: NEWS_STATUSES.DRAFT,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "ISRO",
        sourceUrl: "https://www.isro.gov.in",
      },
      {
        title: "Hidden Category Published Article",
        slug: "hidden-category-published-article",
        summary: "Should stay excluded.",
        content: "Hidden content.",
        category: inactiveCat._id,
        status: NEWS_STATUSES.PUBLISHED,
        publishedAt: new Date(),
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
        sourceName: "CIVIQ",
        sourceUrl: "https://civiq.example.com",
      },
    ]);

    const listRes = await request(app).get("/api/v1/news/categories");
    const directListRes = await request(app).get("/api/v1/categories");
    assert.equal(listRes.status, 200);
    assert.equal(directListRes.status, 200);
    assert.deepEqual(listRes.body.data.categories, directListRes.body.data.categories);
    assert.equal(listRes.body.data.categories.length, 1);
    assert.equal(listRes.body.data.categories[0].slug, "space-research");
    assert.equal(listRes.body.data.categories[0].articleCount, 1);

    const bySlugRes = await request(app).get("/api/v1/categories/space-research");
    assert.equal(bySlugRes.status, 200);
    assert.equal(bySlugRes.body.data.category.articleCount, 1);

    const inactivePublic = await request(app).get("/api/v1/categories/hidden-category");
    assert.equal(inactivePublic.status, 404);

    const catNewsRes = await request(app).get("/api/v1/news/categories/space-research");
    assert.equal(catNewsRes.status, 200);
    assert.equal(catNewsRes.body.data.articles.length, 1);

    const inactiveNewsRes = await request(app).get("/api/v1/news/categories/hidden-category");
    assert.equal(inactiveNewsRes.status, 404);
  });

  it("rejects duplicate category slugs and blocks deleting categories referenced by articles", async () => {
    const created = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Agriculture", slug: "agriculture" });
    assert.equal(created.status, 201);
    const catId = created.body.data.category._id;

    const duplicate = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Agriculture Duplicate", slug: "agriculture" });
    assert.equal(duplicate.status, 409);

    await News.create({
      title: "Monsoon Irrigation Forecast",
      slug: "monsoon-irrigation-forecast",
      summary: "Reservoir levels and kharif sowing outlook.",
      content: "Full agricultural outlook.",
      category: catId,
      status: NEWS_STATUSES.PUBLISHED,
      publishedAt: new Date(),
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
      sourceName: "IMD",
      sourceUrl: "https://mausam.imd.gov.in",
    });

    const deleteBlocked = await request(app)
      .delete(`/api/v1/categories/${catId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(deleteBlocked.status, 409);

    const unused = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Temporary Category", slug: "temporary-category" });
    const deleteOk = await request(app)
      .delete(`/api/v1/categories/${unused.body.data.category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(deleteOk.status, 200);
  });
});

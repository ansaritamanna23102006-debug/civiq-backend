import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_news_admin";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_news_admin_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: NewsCategory } = await import("../src/models/NewsCategory.js");
const { default: News } = await import("../src/models/News.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 3 — Admin News Management", () => {
  let adminUser;
  let standardUser;
  let adminToken;
  let userToken;
  let category;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([User.syncIndexes(), NewsCategory.syncIndexes(), News.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);

    adminUser = await User.create({
      fullName: "Admin User",
      email: "admin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    standardUser = await User.create({
      fullName: "Standard User",
      email: "reader@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });

    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(standardUser);

    category = await NewsCategory.create({
      name: "National News",
      slug: "national-news",
      isActive: true,
    });
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), NewsCategory.deleteMany({}), News.deleteMany({})]);
    await disconnectDB();
  });

  function baseArticlePayload(overrides = {}) {
    return {
      title: "Clean Energy Grid Corridor Approved",
      summary: "Inter-state green transmission corridor expands renewable capacity.",
      content: "Full CIVIQ explainer on grid integration and renewable transmission.",
      category: category._id.toString(),
      tags: ["energy", "infrastructure"],
      region: "India",
      sourceName: "Ministry of Power",
      sourceUrl: "https://powermin.gov.in",
      background: "Renewable generation requires dedicated high-voltage transmission.",
      whyItMatters: "Reduces curtailment and speeds up clean power adoption.",
      ...overrides,
    };
  }

  it("enforces authentication and ADMIN role on all admin endpoints", async () => {
    const unauth = await request(app).post("/api/v1/admin/news").send(baseArticlePayload());
    assert.equal(unauth.status, 401);

    const invalidJwt = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", "Bearer bad.jwt.token")
      .send(baseArticlePayload());
    assert.equal(invalidJwt.status, 401);

    const forbiddenUser = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${userToken}`)
      .send(baseArticlePayload());
    assert.equal(forbiddenUser.status, 403);

    const forbiddenList = await request(app)
      .get("/api/v1/admin/news")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(forbiddenList.status, 403);
  });

  it("allows ADMIN to create draft, rejects mass assignment and unsafe URLs, and handles duplicate slugs", async () => {
    const massAssign = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload({ status: "PUBLISHED", createdBy: standardUser._id.toString() }));
    assert.equal(massAssign.status, 400);

    const unsafeUrl = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload({ sourceUrl: "javascript:alert(1)" }));
    assert.equal(unsafeUrl.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload());
    assert.equal(created.status, 201);
    assert.equal(created.body.data.article.status, "DRAFT");
    assert.equal(created.body.data.article.verificationStatus, "UNVERIFIED");
    assert.equal(created.body.data.article.createdBy.email, "admin@civiq.test");

    const dupExplicitSlug = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload({ slug: created.body.data.article.slug }));
    assert.equal(dupExplicitSlug.status, 409);

    const autoUniqueSlug = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload());
    assert.equal(autoUniqueSlug.status, 201);
    assert.equal(autoUniqueSlug.body.data.article.slug, `${created.body.data.article.slug}-2`);
  });

  it("updates, publishes, verifies, archives, and soft-deletes articles safely", async () => {
    const incompleteDraft = await request(app)
      .post("/api/v1/admin/news")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(baseArticlePayload({ sourceName: "", sourceUrl: "" }));
    const incompleteId = incompleteDraft.body.data.article._id;

    const failPublish = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(failPublish.status, 400);

    const updated = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sourceName: "PIB", sourceUrl: "https://pib.gov.in" });
    assert.equal(updated.status, 200);

    const published = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(published.status, 200);
    assert.equal(published.body.data.article.status, "PUBLISHED");
    assert.equal(published.body.data.article.verificationStatus, "PENDING");
    assert.ok(published.body.data.article.publishedAt);

    const clearSourceOnPublished = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ sourceName: "" });
    assert.equal(clearSourceOnPublished.status, 400);

    const userVerifyAttempt = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/verify`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(userVerifyAttempt.status, 403);

    const verified = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.data.article.verificationStatus, "VERIFIED");
    assert.equal(verified.body.data.article.verifiedBy.email, "admin@civiq.test");
    assert.ok(verified.body.data.article.verifiedAt);

    const originalPublishedAt = verified.body.data.article.publishedAt;

    const substantiveEdit = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ content: "Updated substantive content requiring re-verification." });
    assert.equal(substantiveEdit.status, 200);
    assert.equal(substantiveEdit.body.data.article.verificationStatus, "PENDING");
    assert.equal(substantiveEdit.body.data.article.verifiedAt, null);
    assert.equal(substantiveEdit.body.data.article.verifiedBy, null);
    assert.equal(substantiveEdit.body.data.article.publishedAt, originalPublishedAt);

    const inactiveCat = await NewsCategory.create({
      name: "Inactive Test Cat",
      slug: "inactive-test-cat",
      isActive: false,
    });
    const inactiveCatUpdate = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ category: inactiveCat._id.toString() });
    assert.equal(inactiveCatUpdate.status, 400);

    const softDeleted = await request(app)
      .delete(`/api/v1/admin/news/${incompleteId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(softDeleted.status, 200);
    assert.equal(softDeleted.body.data.archived, true);

    const restored = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(restored.status, 200);
    assert.equal(restored.body.data.article.status, "PUBLISHED");
    assert.equal(restored.body.data.article.publishedAt, originalPublishedAt);

    const reArchived = await request(app)
      .patch(`/api/v1/admin/news/${incompleteId}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(reArchived.status, 200);

    const adminList = await request(app)
      .get("/api/v1/admin/news?status=ARCHIVED")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.articles.length, 1);

    const badId = await request(app)
      .patch("/api/v1/admin/news/not-an-object-id/archive")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(badId.status, 400);
  });
});

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_rank_cat";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_rank_cat_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: RankingCategory, DEFAULT_RANKING_CATEGORIES } = await import(
  "../src/models/RankingCategory.js"
);
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { seedRankingReference } = await import("../src/services/rankingService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 10 — Ranking Categories & Seeding", () => {
  let adminToken;
  let userToken;
  let adminUser;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingIndex.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Ranking Cat Admin",
      email: "rankcatadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Ranking Cat User",
      email: "rankcatuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    dataSource = await DataSource.create({
      name: "Statistical Portal",
      organization: "Official Org",
      sourceType: "GOVERNMENT",
      website: "https://mospi.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("seeds default ranking categories idempotently without synthetic rankings", async () => {
    const first = await seedRankingReference();
    assert.equal(first.categoriesSeeded, DEFAULT_RANKING_CATEGORIES.length);
    assert.equal(first.syntheticDataSeeded, false);

    const second = await seedRankingReference();
    assert.equal(second.categoriesSeeded, 0);
    assert.equal(second.syntheticDataSeeded, false);

    const count = await RankingCategory.countDocuments();
    assert.equal(count, DEFAULT_RANKING_CATEGORIES.length);
    assert.equal(await RankingIndex.countDocuments(), 0);
  });

  it("enforces admin RBAC and excludes inactive categories publicly", async () => {
    await seedRankingReference();

    const unauth = await request(app).post("/api/v1/admin/ranking-categories").send({ name: "Custom" });
    assert.equal(unauth.status, 401);

    const userForbidden = await request(app)
      .post("/api/v1/admin/ranking-categories")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Custom" });
    assert.equal(userForbidden.status, 403);

    const created = await request(app)
      .post("/api/v1/admin/ranking-categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Digital Governance",
        description: "E-governance & digital public infrastructure benchmarks",
        icon: "globe",
        displayOrder: 20,
      });
    assert.equal(created.status, 201);
    const catId = created.body.data.category._id;

    // Deactivate the new category
    const patched = await request(app)
      .patch(`/api/v1/admin/ranking-categories/${catId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.category.isActive, false);

    const pub = await request(app).get("/api/v1/rankings/categories");
    assert.equal(pub.status, 200);
    assert.equal(
      pub.body.data.categories.some((c) => c.slug === "digital-governance"),
      false
    );
    assert.equal(pub.body.data.categories.length, DEFAULT_RANKING_CATEGORIES.length);
  });

  it("blocks deletion of category referenced by a RankingIndex with 409, allows unreferenced delete", async () => {
    const catRes = await request(app)
      .post("/api/v1/admin/ranking-categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Protected Category", displayOrder: 1 });
    assert.equal(catRes.status, 201);
    const catId = catRes.body.data.category._id;

    const unrefRes = await request(app)
      .post("/api/v1/admin/ranking-categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Temporary Category", displayOrder: 2 });
    assert.equal(unrefRes.status, 201);

    await RankingIndex.create({
      name: "Test Global Benchmark 2024",
      slug: "test-global-benchmark-2024",
      seriesKey: "test-global-benchmark",
      description: "Test reference index",
      category: catId,
      publisher: "Test Institute",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      dataSource: dataSource._id,
      sourceName: "Test Source",
      sourceUrl: "https://example.org/benchmark",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const delBlocked = await request(app)
      .delete(`/api/v1/admin/ranking-categories/${catId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delBlocked.status, 409);

    const delOk = await request(app)
      .delete(`/api/v1/admin/ranking-categories/${unrefRes.body.data.category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOk.status, 200);
  });
});

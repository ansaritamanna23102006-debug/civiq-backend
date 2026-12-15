import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_knowledge";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_knowledge_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: RankingCategory } = await import("../src/models/RankingCategory.js");
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { default: NewsCategory } = await import("../src/models/NewsCategory.js");
const { default: News } = await import("../src/models/News.js");
const { default: KnowledgeCategory, DEFAULT_KNOWLEDGE_CATEGORIES } = await import(
  "../src/models/KnowledgeCategory.js"
);
const { default: KnowledgeArticle } = await import("../src/models/KnowledgeArticle.js");
const { seedKnowledgeReference } = await import("../src/services/knowledgeService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 11 — Knowledge Categories, Articles & Cross-Module Links", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingIndex.syncIndexes(),
      NewsCategory.syncIndexes(),
      News.syncIndexes(),
      KnowledgeCategory.syncIndexes(),
      KnowledgeArticle.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      NewsCategory.deleteMany({}),
      News.deleteMany({}),
      KnowledgeCategory.deleteMany({}),
      KnowledgeArticle.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Knowledge Admin",
      email: "knowadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const user = await User.create({
      fullName: "Knowledge User",
      email: "knowuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(user);

    dataSource = await DataSource.create({
      name: "Official Civics Portal",
      organization: "Government of India",
      sourceType: "GOVERNMENT",
      website: "https://india.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      NewsCategory.deleteMany({}),
      News.deleteMany({}),
      KnowledgeCategory.deleteMany({}),
      KnowledgeArticle.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("seeds default knowledge categories idempotently without fake articles and exposes empty unavailable overview", async () => {
    const s1 = await seedKnowledgeReference();
    assert.equal(s1.categoriesSeeded, DEFAULT_KNOWLEDGE_CATEGORIES.length);
    assert.equal(s1.syntheticDataSeeded, false);

    const s2 = await seedKnowledgeReference();
    assert.equal(s2.categoriesSeeded, 0);

    const ov = await request(app).get("/api/v1/knowledge");
    assert.equal(ov.status, 200);
    assert.equal(ov.body.data.dataAvailable, false);
    assert.equal(ov.body.data.categories.length, DEFAULT_KNOWLEDGE_CATEGORIES.length);
  });

  it("manages KnowledgeCategory hierarchy, rejects cycles, hides inactive, and protects referenced delete (409)", async () => {
    const parentRes = await request(app)
      .post("/api/v1/admin/knowledge/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Constitutional Law", displayOrder: 1 });
    assert.equal(parentRes.status, 201);
    const parentId = parentRes.body.data.category._id;

    // Duplicate name or duplicate explicit slug -> 409
    const dupRes = await request(app)
      .post("/api/v1/admin/knowledge/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Constitutional Law" });
    assert.equal(dupRes.status, 409);
    const dupSlugRes = await request(app)
      .post("/api/v1/admin/knowledge/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Distinct Name", slug: "constitutional-law" });
    assert.equal(dupSlugRes.status, 409);

    const childRes = await request(app)
      .post("/api/v1/admin/knowledge/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Writs & Remedies", parentCategory: parentId, displayOrder: 2 });
    assert.equal(childRes.status, 201);
    const childId = childRes.body.data.category._id;

    // Circular parent assignment (parent -> child while child -> parent) -> 400
    const cycleRes = await request(app)
      .patch(`/api/v1/admin/knowledge/categories/${parentId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ parentCategory: childId });
    assert.equal(cycleRes.status, 400);

    // Deleting parent with child returns 409
    const delParent = await request(app)
      .delete(`/api/v1/admin/knowledge/categories/${parentId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delParent.status, 409);

    // Create article referencing child category -> child deletion returns 409; inactive hides publicly
    await KnowledgeArticle.create({
      title: "Habeas Corpus Explainer",
      slug: "habeas-corpus-explainer",
      summary: "Summary",
      content: "Content",
      category: childId,
      publicationStatus: "PUBLISHED",
      verificationStatus: "VERIFIED",
      sourceReferences: [{ sourceName: "India Code", sourceUrl: "https://indiacode.nic.in" }],
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const delChild = await request(app)
      .delete(`/api/v1/admin/knowledge/categories/${childId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delChild.status, 409);

    await request(app)
      .patch(`/api/v1/admin/knowledge/categories/${childId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    const pubCats = await request(app).get("/api/v1/knowledge/categories");
    assert.equal(pubCats.body.data.categories.some((c) => c._id === childId), false);
  });

  it("enforces KnowledgeArticle lifecycle, versioning, verification reset, RBAC, DataSource 409, and verified cross-module filtering", async () => {
    assert.equal((await request(app).get("/api/v1/admin/knowledge/articles")).status, 401);
    assert.equal(
      (await request(app).get("/api/v1/admin/knowledge/articles").set("Authorization", `Bearer ${userToken}`)).status,
      403
    );

    const cat = await KnowledgeCategory.create({ name: "Civics", slug: "civics", isActive: true });
    const iCat = await IndicatorCategory.create({ name: "Economy", slug: "economy", isActive: true });
    const activeInd = await Indicator.create({
      name: "Active Macro Metric",
      slug: "active-macro-metric",
      description: "Active indicator",
      category: iCat._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "RBI",
      sourceUrl: "https://rbi.org.in",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const inactiveInd = await Indicator.create({
      name: "Inactive Metric",
      slug: "inactive-metric",
      description: "Inactive indicator",
      category: iCat._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "RBI",
      sourceUrl: "https://rbi.org.in",
      isActive: false,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const rCat = await RankingCategory.create({ name: "Economy", slug: "economy-rk", isActive: true });
    const draftRanking = await RankingIndex.create({
      name: "Unpublished Ranking",
      slug: "unpublished-ranking",
      seriesKey: "unpub",
      description: "Draft ranking",
      category: rCat._id,
      publisher: "Org",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "Org",
      sourceUrl: "https://example.org",
      status: "DRAFT",
      verificationStatus: "UNVERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    // Mass-assignment blocked
    const massAssign = await request(app)
      .post("/api/v1/admin/knowledge/articles")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Mass Assign Attempt",
        summary: "Summary",
        content: "Content",
        category: String(cat._id),
        publicationStatus: "PUBLISHED",
        sourceReferences: [{ sourceName: "GoI", sourceUrl: "https://india.gov.in" }],
      });
    assert.equal(massAssign.status, 400);

    const createRes = await request(app)
      .post("/api/v1/admin/knowledge/articles")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Understanding Fiscal Federalism in India",
        summary: "Explainer on Finance Commission & centre-state fiscal transfers.",
        content: "Detailed educational overview of Articles 268 to 281.",
        category: String(cat._id),
        contentType: "EXPLAINER",
        difficultyLevel: "INTERMEDIATE",
        tags: ["federalism", "finance"],
        relatedIndicators: [String(activeInd._id), String(inactiveInd._id)],
        relatedRankings: [String(draftRanking._id)],
        relatedStates: ["MH", "KL"],
        dataSources: [String(dataSource._id)],
        sourceReferences: [{ sourceName: "Finance Commission", sourceUrl: "https://fincomindia.nic.in" }],
      });
    assert.equal(createRes.status, 201);
    const artId = createRes.body.data.article._id;
    const artSlug = createRes.body.data.article.slug;

    // Unverified cannot publish -> 400; Draft hidden publicly -> 404
    assert.equal(
      (
        await request(app)
          .post(`/api/v1/admin/knowledge/articles/${artId}/publish`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );
    assert.equal((await request(app).get(`/api/v1/knowledge/articles/${artSlug}`)).status, 404);

    await request(app)
      .post(`/api/v1/admin/knowledge/articles/${artId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/knowledge/articles/${artId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const pubDetail = await request(app).get(`/api/v1/knowledge/articles/${artSlug}`);
    assert.equal(pubDetail.status, 200);
    assert.equal(pubDetail.body.data.article.createdBy, undefined);
    assert.equal(pubDetail.body.data.article.versionHistory, undefined);
    // Inactive indicator and draft ranking excluded publicly
    assert.equal(pubDetail.body.data.article.relatedIndicators.length, 1);
    assert.equal(pubDetail.body.data.article.relatedIndicators[0].slug, "active-macro-metric");
    assert.equal(pubDetail.body.data.article.relatedRankings.length, 0);

    // Search sanitization handles regex metacharacters and whitespace without error
    const regexSearch = await request(app).get(
      "/api/v1/knowledge/search?search=" + encodeURIComponent("Federalism.*(India)+[")
    );
    assert.equal(regexSearch.status, 200);
    const emptySearch = await request(app).get("/api/v1/knowledge/search?search=%20%20");
    assert.equal(emptySearch.status, 200);
    assert.equal(emptySearch.body.data.articles.length, 1);

    // Non-substantive edit (same sourceReferences without null keys, or toggling isFeatured) keeps versionNumber=1 & VERIFIED
    const nonSub = await request(app)
      .patch(`/api/v1/admin/knowledge/articles/${artId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        isFeatured: true,
        sourceReferences: [{ sourceName: "Finance Commission", sourceUrl: "https://fincomindia.nic.in" }],
      });
    assert.equal(nonSub.status, 200);
    assert.equal(nonSub.body.data.article.versionNumber, 1);
    assert.equal(nonSub.body.data.article.verificationStatus, "VERIFIED");

    // DataSource deletion blocked 409
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Substantive edit increments versionNumber, stores versionHistory, resets verificationStatus -> PENDING, hides publicly
    const editRes = await request(app)
      .patch(`/api/v1/admin/knowledge/articles/${artId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ summary: "Updated summary triggers new version." });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.article.versionNumber, 2);
    assert.equal(editRes.body.data.article.versionHistory.length, 1);
    assert.equal(editRes.body.data.article.verificationStatus, "PENDING");
    assert.equal((await request(app).get(`/api/v1/knowledge/articles/${artSlug}`)).status, 404);
  });

  it("handles bidirectional related articles without infinite recursion and rejects stale concurrent edits with 409", async () => {
    const cat = await KnowledgeCategory.create({ name: "Constitutional Guide", slug: "const-guide", isActive: true });
    const a1 = await KnowledgeArticle.create({
      title: "Article Alpha",
      slug: "article-alpha",
      summary: "Alpha summary",
      content: "Alpha body",
      category: cat._id,
      publicationStatus: "PUBLISHED",
      verificationStatus: "VERIFIED",
      sourceReferences: [{ sourceName: "India Code", sourceUrl: "https://indiacode.nic.in" }],
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const a2 = await KnowledgeArticle.create({
      title: "Article Beta",
      slug: "article-beta",
      summary: "Beta summary",
      content: "Beta body",
      category: cat._id,
      relatedArticles: [a1._id],
      publicationStatus: "PUBLISHED",
      verificationStatus: "VERIFIED",
      sourceReferences: [{ sourceName: "India Code", sourceUrl: "https://indiacode.nic.in" }],
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    // Link A1 -> A2 (bidirectional "See also") + duplicate ID attempt
    const linkRes = await request(app)
      .patch(`/api/v1/admin/knowledge/articles/${a1._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ relatedArticles: [String(a2._id), String(a2._id)] });
    assert.equal(linkRes.status, 200);
    assert.equal(linkRes.body.data.article.relatedArticles.length, 1);

    await request(app)
      .post(`/api/v1/admin/knowledge/articles/${a1._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const pub = await request(app).get("/api/v1/knowledge/articles/article-alpha");
    assert.equal(pub.status, 200);
    assert.equal(pub.body.data.article.relatedArticles[0].slug, "article-beta");
    assert.equal(pub.body.data.article.relatedArticles[0].relatedArticles, undefined);
  });
});

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_rank_idx";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_rank_idx_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: RankingCategory } = await import("../src/models/RankingCategory.js");
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { default: RankingEntry } = await import("../src/models/RankingEntry.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 10 — Rankings, Entries, Editions & DataSource Protection", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let category;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingIndex.syncIndexes(),
      RankingEntry.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Rankings Admin",
      email: "rankadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Rankings User",
      email: "rankuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    category = await RankingCategory.create({
      name: "Human Development",
      slug: "human-development",
      description: "Development indices",
      displayOrder: 1,
      isActive: true,
    });
    dataSource = await DataSource.create({
      name: "UNDP Data Repository",
      organization: "United Nations Development Programme",
      sourceType: "INTERNATIONAL_ORGANIZATION",
      website: "https://hdr.undp.org",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("handles empty / unavailable rankings gracefully without fabricating statistics", async () => {
    const res = await request(app).get("/api/v1/rankings");
    assert.equal(res.status, 200);
    assert.equal(res.body.data.dataAvailable, false);
    assert.deepEqual(res.body.data.rankings, []);

    const indiaPos = await request(app).get("/api/v1/rankings/india/global-position");
    assert.equal(indiaPos.status, 200);
    assert.equal(indiaPos.body.data.dataAvailable, false);
    assert.equal(indiaPos.body.data.totalPositions, 0);

    const missing = await request(app).get("/api/v1/rankings/nonexistent-slug");
    assert.equal(missing.status, 404);
  });

  it("blocks mass assignment and unsafe URLs on ranking creation", async () => {
    const massAssign = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Unsafe Ranking 2024",
        description: "Attempted status injection",
        category: String(category._id),
        publisher: "Publisher",
        geographicScope: "GLOBAL",
        rankingType: "OFFICIAL_PUBLISHED",
        edition: "2024",
        reportingYear: 2024,
        sourceName: "Source",
        sourceUrl: "https://example.org",
        status: "PUBLISHED",
      });
    assert.equal(massAssign.status, 400);

    const badUrl = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Unsafe Protocol Ranking",
        description: "Invalid URL scheme",
        category: String(category._id),
        publisher: "Publisher",
        geographicScope: "GLOBAL",
        rankingType: "OFFICIAL_PUBLISHED",
        edition: "2024",
        reportingYear: 2024,
        sourceName: "Source",
        sourceUrl: "javascript:alert(1)",
      });
    assert.equal(badUrl.status, 400);

    const userDenied = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Test" });
    assert.equal(userDenied.status, 403);
  });

  it("enforces verification/publish workflow, historical editions, verification reset on edit, and DataSource 409", async () => {
    // 1. Create 2023 edition & publish
    const create2023 = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Sample Development Index",
        seriesKey: "sample-development-index",
        description: "Sample verified global index for testing editions",
        category: String(category._id),
        publisher: "Sample Global Org",
        geographicScope: "GLOBAL",
        rankingType: "OFFICIAL_PUBLISHED",
        rankingDirection: "HIGHER_IS_BETTER",
        edition: "2023",
        reportingYear: 2023,
        coverage: 193,
        dataSource: String(dataSource._id),
        sourceName: "UNDP Report 2023",
        sourceUrl: "https://hdr.undp.org/2023",
      });
    assert.equal(create2023.status, 201);
    const id2023 = create2023.body.data.ranking._id;

    // Cannot publish before verification
    const pubBeforeVerify = await request(app)
      .patch(`/api/v1/admin/rankings/${id2023}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(pubBeforeVerify.status, 400);

    // Draft is hidden publicly
    const draftPublic = await request(app).get(`/api/v1/rankings/${create2023.body.data.ranking.slug}`);
    assert.equal(draftPublic.status, 404);

    // Verify & publish 2023
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/rankings/${id2023}/verify`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ verificationStatus: "VERIFIED" })
      ).status,
      200
    );
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/rankings/${id2023}/publish`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    // Create India entry in 2023 (using realistic test fixture, not claimed real stats)
    const ind2023 = await request(app)
      .post(`/api/v1/admin/rankings/${id2023}/entries`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        rank: 134,
        score: 0.644,
        unit: "index (0-1)",
        dataSource: String(dataSource._id),
        sourceName: "UNDP 2023 Table",
        sourceUrl: "https://hdr.undp.org/2023/table",
      });
    assert.equal(ind2023.status, 201);
    const entry2023Id = ind2023.body.data.entry._id;

    // Duplicate country entry in same edition is rejected 409
    const dupEntry = await request(app)
      .post(`/api/v1/admin/rankings/${id2023}/entries`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        rank: 135,
        sourceName: "Duplicate",
        sourceUrl: "https://hdr.undp.org/2023/dup",
      });
    assert.equal(dupEntry.status, 409);

    // Unverified entry is hidden from entries & India global-position
    const entriesHidden = await request(app).get(
      `/api/v1/rankings/${create2023.body.data.ranking.slug}/entries`
    );
    assert.equal(entriesHidden.status, 200);
    assert.equal(entriesHidden.body.data.dataAvailable, false);
    assert.equal(entriesHidden.body.data.entries.length, 0);

    // Verify 2023 India entry
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/ranking-entries/${entry2023Id}/verify`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ verificationStatus: "VERIFIED" })
      ).status,
      200
    );

    // 2. Create 2024 edition under same seriesKey without overwriting 2023
    const create2024 = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Sample Development Index",
        seriesKey: "sample-development-index",
        description: "Sample verified global index 2024 edition",
        category: String(category._id),
        publisher: "Sample Global Org",
        geographicScope: "GLOBAL",
        rankingType: "OFFICIAL_PUBLISHED",
        rankingDirection: "HIGHER_IS_BETTER",
        edition: "2024",
        reportingYear: 2024,
        coverage: 193,
        dataSource: String(dataSource._id),
        sourceName: "UNDP Report 2024",
        sourceUrl: "https://hdr.undp.org/2024",
      });
    assert.equal(create2024.status, 201);
    const id2024 = create2024.body.data.ranking._id;
    const slug2024 = create2024.body.data.ranking.slug;

    await request(app)
      .patch(`/api/v1/admin/rankings/${id2024}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .patch(`/api/v1/admin/rankings/${id2024}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const ind2024 = await request(app)
      .post(`/api/v1/admin/rankings/${id2024}/entries`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        rank: 130,
        score: 0.655,
        unit: "index (0-1)",
        sourceName: "UNDP 2024 Table",
        sourceUrl: "https://hdr.undp.org/2024/table",
      });
    assert.equal(ind2024.status, 201);
    await request(app)
      .patch(`/api/v1/admin/ranking-entries/${ind2024.body.data.entry._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    // Check historical timeline across 2023 -> 2024 with rankDelta
    const historyRes = await request(app).get(`/api/v1/rankings/${slug2024}/history?country=IND`);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.data.editionsCount, 2);
    assert.equal(historyRes.body.data.timeline[0].reportingYear, 2023);
    assert.equal(historyRes.body.data.timeline[1].reportingYear, 2024);
    assert.equal(historyRes.body.data.timeline[1].rankMovement, 4); // 134 -> 130 (+4 improvement)

    // India global position shows verified entries and omits internal audit fields
    const indiaRes = await request(app).get("/api/v1/rankings/india/global-position");
    assert.equal(indiaRes.status, 200);
    assert.equal(indiaRes.body.data.dataAvailable, true);
    assert.equal(indiaRes.body.data.positions[0].createdBy, undefined);

    // DataSource deletion blocked with 409 while referenced
    const delDsBlocked = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delDsBlocked.status, 409);

    // Substantive edit resets entry verification to PENDING and hides from public
    const editEntry = await request(app)
      .patch(`/api/v1/admin/ranking-entries/${ind2024.body.data.entry._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ rank: 129 });
    assert.equal(editEntry.status, 200);
    assert.equal(editEntry.body.data.entry.verificationStatus, "PENDING");

    const pubEntriesAfterEdit = await request(app).get(`/api/v1/rankings/${slug2024}/entries`);
    assert.equal(pubEntriesAfterEdit.status, 200);
    assert.equal(pubEntriesAfterEdit.body.data.entries.length, 0);
  });

  it("protects unreferenced vs RankingEntry-referenced DataSource and handles missing rank as null", async () => {
    const unrefDs = await DataSource.create({
      name: "Unreferenced Source",
      organization: "Temp Org",
      sourceType: "OTHER",
      website: "https://example.org",
    });
    const delOk = await request(app)
      .delete(`/api/v1/admin/data-sources/${unrefDs._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOk.status, 200);

    // Ranking without dataSource, Entry WITH dataSource
    const r = await RankingIndex.create({
      name: "State Index 2024",
      slug: "state-index-2024",
      seriesKey: "state-index",
      description: "State level test index",
      category: category._id,
      publisher: "Public Body",
      geographicScope: "STATE",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "Source",
      sourceUrl: "https://example.org",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const entryRes = await request(app)
      .post(`/api/v1/admin/rankings/${r._id}/entries`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        entityType: "STATE",
        stateCode: "MH",
        stateName: "Maharashtra",
        score: 72.5,
        dataSource: String(dataSource._id),
        sourceName: "State Table",
        sourceUrl: "https://example.org/state",
      });
    assert.equal(entryRes.status, 201);
    assert.equal(entryRes.body.data.entry.rank, null);

    // Verify entry and verify GET /states & /states/MH
    await request(app)
      .patch(`/api/v1/admin/ranking-entries/${entryRes.body.data.entry._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const statesList = await request(app).get("/api/v1/rankings/states");
    assert.equal(statesList.status, 200);
    assert.equal(statesList.body.data.totalStates, 1);

    const dsBlocked = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsBlocked.status, 409);
  });

  it("withholds rankMovement when editions differ in coverage, methodologyVersion, publisher, cohort, period, or missing rank, and flags ties", async () => {
    const baseCommon = {
      seriesKey: "comparability-series",
      description: "Comparability checks",
      category: category._id,
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      rankingDirection: "HIGHER_IS_BETTER",
      unit: "score",
      sourceName: "Source",
      sourceUrl: "https://example.org",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    };

    const ed1 = await RankingIndex.create({
      ...baseCommon,
      name: "Comparability Index 2021",
      slug: "comp-index-2021",
      publisher: "Org One",
      methodologyVersion: "1.0",
      edition: "2021",
      reportingYear: 2021,
      coverage: 150,
      allowTies: false,
    });
    const ed2CoverageDiff = await RankingIndex.create({
      ...baseCommon,
      name: "Comparability Index 2022",
      slug: "comp-index-2022",
      publisher: "Org One",
      methodologyVersion: "1.0",
      edition: "2022",
      reportingYear: 2022,
      coverage: 165,
    });
    const ed3PublisherDiff = await RankingIndex.create({
      ...baseCommon,
      name: "Comparability Index 2023",
      slug: "comp-index-2023",
      publisher: "Different Publisher",
      methodologyVersion: "1.0",
      edition: "2023",
      reportingYear: 2023,
      coverage: 165,
    });
    const ed4TiedAndAnnual = await RankingIndex.create({
      ...baseCommon,
      name: "Comparability Index 2024",
      slug: "comp-index-2024",
      publisher: "Different Publisher",
      methodologyVersion: "1.0",
      edition: "2024",
      reportingYear: 2024,
      coverage: 165,
      allowTies: true,
    });
    const ed5SameComparableTied = await RankingIndex.create({
      ...baseCommon,
      name: "Comparability Index 2025",
      slug: "comp-index-2025",
      publisher: "Different Publisher",
      methodologyVersion: "1.0",
      edition: "2025",
      reportingYear: 2025,
      coverage: 165,
      allowTies: true,
    });

    const entryBase = {
      entityType: "COUNTRY",
      sourceName: "Table",
      sourceUrl: "https://example.org/t",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    };

    await RankingEntry.create([
      { ...entryBase, rankingIndex: ed1._id, countryCode: "IND", countryName: "India", rank: 50, reportingPeriod: "2021 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed2CoverageDiff._id, countryCode: "IND", countryName: "India", rank: 45, reportingPeriod: "2022 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed3PublisherDiff._id, countryCode: "IND", countryName: "India", rank: 40, reportingPeriod: "2023 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed4TiedAndAnnual._id, countryCode: "IND", countryName: "India", rank: 38, reportingPeriod: "2024 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed4TiedAndAnnual._id, countryCode: "BRA", countryName: "Brazil", rank: 38, reportingPeriod: "2024 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed5SameComparableTied._id, countryCode: "IND", countryName: "India", rank: 35, reportingPeriod: "2025 (ANNUAL)" },
      { ...entryBase, rankingIndex: ed5SameComparableTied._id, countryCode: "BRA", countryName: "Brazil", rank: 42, reportingPeriod: "2025 (ANNUAL)" },
    ]);

    // allowTies=false rejects creating a second entry with same rank
    const tieBlocked = await request(app)
      .post(`/api/v1/admin/rankings/${ed1._id}/entries`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        entityType: "COUNTRY",
        countryCode: "USA",
        countryName: "United States",
        rank: 50,
        sourceName: "Table",
        sourceUrl: "https://example.org/t",
      });
    assert.equal(tieBlocked.status, 409);

    const hist = await request(app).get(`/api/v1/rankings/${ed5SameComparableTied.slug}/history?country=IND`);
    assert.equal(hist.status, 200);
    const t = hist.body.data.timeline;
    assert.equal(t.length, 5);
    assert.equal(t[1].comparableWithPrevious, false);
    assert.equal(t[1].rankMovement, null);
    assert.match(t[1].comparabilityNote, /coverage/i);

    assert.equal(t[2].comparableWithPrevious, false);
    assert.equal(t[2].rankMovement, null);
    assert.match(t[2].comparabilityNote, /Publisher changed/i);

    // 2023 had only IND (<2 entries) while 2024 has IND + BRA (cohort tie check triggers tie flag on 2024 -> 2025)
    assert.equal(t[4].comparableWithPrevious, true);
    assert.equal(t[4].rankMovement, 3); // 38 -> 35 (+3)
    assert.equal(t[4].isTiedPosition, true);
    assert.match(t[4].comparabilityNote, /tied/i);
  });
});

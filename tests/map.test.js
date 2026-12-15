import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_map";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_map_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: RankingCategory } = await import("../src/models/RankingCategory.js");
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { default: RankingEntry } = await import("../src/models/RankingEntry.js");
const { default: NewsCategory } = await import("../src/models/NewsCategory.js");
const { default: News } = await import("../src/models/News.js");
const { default: KnowledgeCategory } = await import("../src/models/KnowledgeCategory.js");
const { default: KnowledgeArticle } = await import("../src/models/KnowledgeArticle.js");
const { default: GeographicRegion } = await import("../src/models/GeographicRegion.js");
const { default: MapLayer } = await import("../src/models/MapLayer.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 11 — India Map Regions, GeoJSON Validation, Layers & Cross-Module Queries", () => {
  let adminUser;
  let adminToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingIndex.syncIndexes(),
      RankingEntry.syncIndexes(),
      NewsCategory.syncIndexes(),
      News.syncIndexes(),
      KnowledgeCategory.syncIndexes(),
      KnowledgeArticle.syncIndexes(),
      GeographicRegion.syncIndexes(),
      MapLayer.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
      NewsCategory.deleteMany({}),
      News.deleteMany({}),
      KnowledgeCategory.deleteMany({}),
      KnowledgeArticle.deleteMany({}),
      GeographicRegion.deleteMany({}),
      MapLayer.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Map Admin",
      email: "mapadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(adminUser);
    dataSource = await DataSource.create({
      name: "Survey of India Reference",
      organization: "Survey of India",
      sourceType: "GOVERNMENT",
      website: "https://surveyofindia.gov.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
      NewsCategory.deleteMany({}),
      News.deleteMany({}),
      KnowledgeCategory.deleteMany({}),
      KnowledgeArticle.deleteMany({}),
      GeographicRegion.deleteMany({}),
      MapLayer.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates coordinates, GeoJSON polygons, parent hierarchy, Phase 4 state codes, and archival", async () => {
    // Reject invalid state code
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/map/regions")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Invalid State",
            code: "ZZ",
            regionType: "STATE",
            sourceReferences: [{ sourceName: "SoI", sourceUrl: "https://surveyofindia.gov.in" }],
          })
      ).status,
      400
    );

    // Reject unclosed GeoJSON Polygon ring
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/map/regions")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Maharashtra",
            code: "MH",
            regionType: "STATE",
            geometryStatus: "VERIFIED_BOUNDARY",
            geometrySource: "Survey of India",
            geometryVersion: "2024.1",
            geometry: {
              type: "Polygon",
              coordinates: [[[72.8, 19.0], [73.8, 18.5], [74.0, 19.5], [72.9, 19.1]]],
            },
            sourceReferences: [{ sourceName: "SoI", sourceUrl: "https://surveyofindia.gov.in" }],
          })
      ).status,
      400
    );

    // Reject out-of-range latitude
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/map/regions")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Out of Range",
            code: "KL",
            regionType: "STATE",
            latitude: 120,
            longitude: 76,
            sourceReferences: [{ sourceName: "SoI", sourceUrl: "https://surveyofindia.gov.in" }],
          })
      ).status,
      400
    );

    // Create COUNTRY -> STATE (MH) with closed valid GeoJSON -> DISTRICT (MH-PUN) without boundary
    const indRes = await request(app)
      .post("/api/v1/admin/map/regions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "India",
        code: "IND",
        regionType: "COUNTRY",
        capital: "New Delhi",
        latitude: 28.6139,
        longitude: 77.209,
        geometryStatus: "CENTROID_ONLY",
        dataSources: [String(dataSource._id)],
        sourceReferences: [{ sourceName: "Survey of India", sourceUrl: "https://surveyofindia.gov.in" }],
      });
    assert.equal(indRes.status, 201);
    const indId = indRes.body.data.region._id;

    const mhRes = await request(app)
      .post("/api/v1/admin/map/regions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Maharashtra",
        code: "MH",
        regionType: "STATE",
        parentRegion: indId,
        capital: "Mumbai",
        latitude: 19.076,
        longitude: 72.8777,
        geometryStatus: "VERIFIED_BOUNDARY",
        geometrySource: "Official State Atlas",
        geometryVersion: "v1.0",
        geometry: {
          type: "Polygon",
          coordinates: [[[72.6, 18.9], [73.9, 18.9], [73.9, 20.1], [72.6, 20.1], [72.6, 18.9]]],
        },
        sourceReferences: [{ sourceName: "Survey of India", sourceUrl: "https://surveyofindia.gov.in" }],
      });
    assert.equal(mhRes.status, 201);
    const mhId = mhRes.body.data.region._id;

    const distRes = await request(app)
      .post("/api/v1/admin/map/regions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Pune",
        code: "MH-PUN",
        regionType: "DISTRICT",
        parentRegion: mhId,
        stateCode: "MH",
        geometryStatus: "UNAVAILABLE",
        sourceReferences: [{ sourceName: "Census", sourceUrl: "https://censusindia.gov.in" }],
      });
    assert.equal(distRes.status, 201);

    // Unverified regions hidden publicly
    assert.equal((await request(app).get("/api/v1/map/states/MH")).status, 404);

    for (const rid of [indId, mhId, distRes.body.data.region._id]) {
      await request(app)
        .post(`/api/v1/admin/map/regions/${rid}/verify`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ verificationStatus: "VERIFIED" });
    }

    const overview = await request(app).get("/api/v1/map/overview");
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.dataAvailable, true);
    assert.equal(overview.body.data.geometryCoverage.districtsWithVerifiedBoundaries, 0);

    const districts = await request(app).get("/api/v1/map/states/MH/districts");
    assert.equal(districts.status, 200);
    assert.equal(districts.body.data.districts.length, 1);

    // Archive hides district publicly
    await request(app)
      .post(`/api/v1/admin/map/regions/${distRes.body.data.region._id}/archive`)
      .set("Authorization", `Bearer ${adminToken}`);
    const afterArchive = await request(app).get("/api/v1/map/states/MH/districts");
    assert.equal(afterArchive.body.data.districts.length, 0);

    // Duplicate active STATE for same stateCode ("MH") rejected 409
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/map/regions")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Duplicate Maharashtra",
            code: "MH2",
            stateCode: "MH",
            regionType: "STATE",
            sourceReferences: [{ sourceName: "SoI", sourceUrl: "https://surveyofindia.gov.in" }],
          })
      ).status,
      409
    );

    // Updating geometry preserves prior boundaryHistory and resets verification
    const geomUpdate = await request(app)
      .patch(`/api/v1/admin/map/regions/${mhId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ geometryVersion: "v2.0" });
    assert.equal(geomUpdate.status, 200);
    assert.equal(geomUpdate.body.data.region.boundaryHistory.length, 1);
    assert.equal(geomUpdate.body.data.region.verificationStatus, "PENDING");

    // Clearing geometry on VERIFIED_BOUNDARY region rejected 400
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/map/regions/${mhId}`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ geometry: null })
      ).status,
      400
    );

    // DataSource deletion blocked 409
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
  });

  it("integrates MapLayer, Phase 4 indicators, Phase 10 rankings, Phase 3 news, and Phase 11 knowledge per region", async () => {
    const mh = await GeographicRegion.create({
      name: "Maharashtra",
      slug: "maharashtra-mh",
      code: "MH",
      regionType: "STATE",
      stateCode: "MH",
      status: "ACTIVE",
      verificationStatus: "VERIFIED",
      sourceReferences: [{ sourceName: "SoI", sourceUrl: "https://surveyofindia.gov.in" }],
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const iCat = await IndicatorCategory.create({ name: "Economy", slug: "econ", isActive: true });
    const ind = await Indicator.create({
      name: "State Sample Metric",
      slug: "state-sample-metric",
      description: "Verified state metric",
      category: iCat._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "MoSPI",
      sourceUrl: "https://mospi.gov.in",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await IndicatorObservation.create({
      indicator: ind._id,
      geographyLevel: "STATE",
      country: "India",
      state: "Maharashtra",
      stateCode: "MH",
      value: 78.4,
      unit: "%",
      reportingYear: 2024,
      periodType: "ANNUAL",
      periodLabel: "2024",
      periodStart: new Date("2024-01-01"),
      periodEnd: new Date("2024-12-31"),
      sourceName: "MoSPI",
      sourceUrl: "https://mospi.gov.in",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const rCat = await RankingCategory.create({ name: "Economy", slug: "econ-rk", isActive: true });
    const draftRank = await RankingIndex.create({
      name: "Draft Rank",
      slug: "draft-rank",
      seriesKey: "draft-rank",
      description: "Unverified",
      category: rCat._id,
      publisher: "Org",
      geographicScope: "STATE",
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
    const pubRank = await RankingIndex.create({
      name: "Verified State Rank",
      slug: "verified-state-rank",
      seriesKey: "verified-state-rank",
      description: "Verified",
      category: rCat._id,
      publisher: "Org",
      geographicScope: "STATE",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "Org",
      sourceUrl: "https://example.org",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await RankingEntry.create({
      rankingIndex: pubRank._id,
      entityType: "STATE",
      stateCode: "MH",
      stateName: "Maharashtra",
      rank: 2,
      score: 82,
      sourceName: "Org",
      sourceUrl: "https://example.org/mh",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const nCat = await NewsCategory.create({ name: "Economy", slug: "econ-news", isActive: true });
    await News.create({
      title: "Maharashtra Infrastructure Budget Briefing",
      slug: "mh-infra-briefing",
      summary: "State budget summary.",
      content: "Details on port and rail projects.",
      category: nCat._id,
      region: "State",
      state: "Maharashtra",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      sourceName: "State Gazette",
      sourceUrl: "https://maharashtra.gov.in/budget",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const kCat = await KnowledgeCategory.create({ name: "States", slug: "states", isActive: true });
    await KnowledgeArticle.create({
      title: "Maharashtra State Governance Profile",
      slug: "mh-governance-profile",
      summary: "Overview of state legislature and local bodies.",
      content: "BicameraI state legislature profile.",
      category: kCat._id,
      relatedStates: ["MH"],
      publicationStatus: "PUBLISHED",
      verificationStatus: "VERIFIED",
      sourceReferences: [{ sourceName: "Maharashtra Portal", sourceUrl: "https://maharashtra.gov.in" }],
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    // Reject MapLayer referencing unverified/draft RankingIndex -> 400
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/map/layers")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Bad Ranking Layer",
            description: "Points to draft ranking",
            layerType: "RANKINGS",
            geographicScope: "STATE",
            rankingIndex: String(draftRank._id),
            sourceReferences: [{ sourceName: "Org", sourceUrl: "https://example.org" }],
          })
      ).status,
      400
    );

    const layerRes = await request(app)
      .post("/api/v1/admin/map/layers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "State Economy Indicator Layer",
        description: "Verified state economic indicator layer",
        layerType: "ECONOMY",
        geographicScope: "STATE",
        indicator: String(ind._id),
        availabilityStatus: "AVAILABLE",
        sourceReferences: [{ sourceName: "MoSPI", sourceUrl: "https://mospi.gov.in" }],
      });
    assert.equal(layerRes.status, 201);
    const layerId = layerRes.body.data.layer._id;
    await request(app)
      .post(`/api/v1/admin/map/layers/${layerId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/map/layers/${layerId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    // Cross-module regional queries return verified linked records
    const [regInds, regRanks, regNews, regKnow, layers] = await Promise.all([
      request(app).get(`/api/v1/map/regions/${mh.code}/indicators`),
      request(app).get(`/api/v1/map/regions/${mh.code}/rankings`),
      request(app).get(`/api/v1/map/regions/${mh.code}/news`),
      request(app).get(`/api/v1/map/regions/${mh.code}/knowledge`),
      request(app).get("/api/v1/map/layers"),
    ]);
    assert.equal(regInds.body.data.indicators.length, 1);
    assert.equal(regRanks.body.data.rankings.length, 1);
    assert.equal(regNews.body.data.news.length, 1);
    assert.equal(regKnow.body.data.articles.length, 1);
    assert.equal(layers.body.data.layers[0].availabilityStatus, "AVAILABLE");

    // If linked indicator becomes inactive, layer degrades cleanly to UNAVAILABLE
    await Indicator.findByIdAndUpdate(ind._id, { isActive: false });
    const layersAfter = await request(app).get("/api/v1/map/layers");
    assert.equal(layersAfter.body.data.layers[0].availabilityStatus, "UNAVAILABLE");
  });
});

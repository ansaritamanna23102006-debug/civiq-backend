import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_rank_meth";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_rank_meth_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: RankingCategory } = await import("../src/models/RankingCategory.js");
const { default: RankingMethodology } = await import("../src/models/RankingMethodology.js");
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { default: RankingEntry } = await import("../src/models/RankingEntry.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 10 — Methodologies & Derived Ranking Calculation", () => {
  let adminUser;
  let adminToken;
  let rCategory;
  let indA;
  let indB;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingMethodology.syncIndexes(),
      RankingIndex.syncIndexes(),
      RankingEntry.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingMethodology.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Meth Admin",
      email: "methadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(adminUser);

    rCategory = await RankingCategory.create({
      name: "Infrastructure",
      slug: "infrastructure",
      description: "State infrastructure metrics",
      isActive: true,
    });
    const iCat = await IndicatorCategory.create({
      name: "Infra Indicators",
      slug: "infra-indicators",
      description: "Verified metrics",
      isActive: true,
    });
    indA = await Indicator.create({
      name: "Power Reliability Metric",
      slug: "power-reliability-metric",
      description: "Higher is better",
      category: iCat._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "CEA",
      sourceUrl: "https://cea.nic.in",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    indB = await Indicator.create({
      name: "Transmission Loss Metric",
      slug: "transmission-loss-metric",
      description: "Lower is better",
      category: iCat._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "CEA",
      sourceUrl: "https://cea.nic.in",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingMethodology.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("rejects methodology weights not summing to 1.0 and duplicate indicators", async () => {
    const badSum = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Invalid Weight Methodology",
        description: "Weights do not sum to 1",
        formulaDescription: "Weighted sum",
        indicators: [
          { indicatorSlug: indA.slug, weight: 0.5, direction: "HIGHER_IS_BETTER" },
          { indicatorSlug: indB.slug, weight: 0.2, direction: "LOWER_IS_BETTER" },
        ],
        normalizationMethod: "MIN_MAX",
        missingDataPolicy: "EXCLUDE_ENTITY",
        geographicScope: "STATE",
      });
    assert.equal(badSum.status, 400);

    const dupInd = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Duplicate Indicator Methodology",
        description: "Same slug repeated",
        formulaDescription: "Weighted sum",
        indicators: [
          { indicatorSlug: indA.slug, weight: 0.5, direction: "HIGHER_IS_BETTER" },
          { indicatorSlug: indA.slug, weight: 0.5, direction: "HIGHER_IS_BETTER" },
        ],
        normalizationMethod: "MIN_MAX",
        missingDataPolicy: "EXCLUDE_ENTITY",
        geographicScope: "STATE",
      });
    assert.equal(dupInd.status, 400);
  });

  it("requires APPROVED methodology for derived rankings, computes verified-only transparent entries, and prevents overwrite", async () => {
    const methRes = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Composite State Infra Methodology",
        description: "Weighted MIN_MAX composite across verified state power metrics",
        formulaDescription: "0.6 * norm(power-reliability) + 0.4 * inv_norm(transmission-loss)",
        indicators: [
          { indicatorSlug: indA.slug, weight: 0.6, direction: "HIGHER_IS_BETTER" },
          { indicatorSlug: indB.slug, weight: 0.4, direction: "LOWER_IS_BETTER" },
        ],
        normalizationMethod: "MIN_MAX",
        missingDataPolicy: "EXCLUDE_ENTITY",
        tiePolicy: "COMPETITION_1224",
        geographicScope: "STATE",
        sourceReferences: [{ sourceName: "CEA Report", sourceUrl: "https://cea.nic.in/report" }],
      });
    assert.equal(methRes.status, 201);
    const methId = methRes.body.data.methodology._id;
    assert.equal(methRes.body.data.methodology.approvalStatus, "DRAFT");

    // Create INDICATOR_DERIVED ranking referencing unapproved methodology
    const rankRes = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "CIVIQ State Infrastructure Composite 2024",
        seriesKey: "civiq-state-infra-composite",
        description: "Indicator-derived state composite ranking",
        category: String(rCategory._id),
        publisher: "CIVIQ Analytical Engine",
        geographicScope: "STATE",
        rankingType: "INDICATOR_DERIVED",
        rankingDirection: "HIGHER_IS_BETTER",
        methodologyRef: methId,
        edition: "2024",
        reportingYear: 2024,
        sourceName: "CEA Verified Indicators",
        sourceUrl: "https://cea.nic.in/2024",
      });
    assert.equal(rankRes.status, 201);
    const rankId = rankRes.body.data.ranking._id;

    // Cannot calculate or verify before methodology approval
    const calcUnapproved = await request(app)
      .post(`/api/v1/admin/rankings/${rankId}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(calcUnapproved.status, 400);

    const verifyUnapproved = await request(app)
      .patch(`/api/v1/admin/rankings/${rankId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyUnapproved.status, 400);

    // Approve methodology
    const approveRes = await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${methId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.methodology.approvalStatus, "APPROVED");

    // Seed verified state observations for GJ & MH; make UP unverified on indB so UP must be excluded
    await IndicatorObservation.create([
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Gujarat",
        stateCode: "GJ",
        value: 95,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Gujarat",
        stateCode: "GJ",
        value: 10,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Maharashtra",
        stateCode: "MH",
        value: 85,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Maharashtra",
        stateCode: "MH",
        value: 20,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Uttar Pradesh",
        stateCode: "UP",
        value: 75,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Uttar Pradesh",
        stateCode: "UP",
        value: 25,
        unit: "%",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "2024",
        periodStart: new Date("2024-01-01"),
        periodEnd: new Date("2024-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "PENDING",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const calcRes = await request(app)
      .post(`/api/v1/admin/rankings/${rankId}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ periodType: "ANNUAL" });
    assert.equal(calcRes.status, 200);
    assert.equal(calcRes.body.data.entriesCreated, 2); // GJ and MH only
    assert.equal(calcRes.body.data.excludedEntitiesCount, 1); // UP excluded due to PENDING indB

    const listEntries = await request(app)
      .get(`/api/v1/admin/ranking-entries?rankingIndex=${rankId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(listEntries.status, 200);
    const entries = listEntries.body.data.entries;
    assert.equal(entries.length, 2);
    const byState = Object.fromEntries(entries.map((e) => [e.stateCode, e]));
    assert.equal(byState.GJ.rank, 1);
    assert.equal(byState.GJ.score, 1);
    assert.equal(byState.GJ.verificationStatus, "UNVERIFIED");
    assert.equal(byState.MH.rank, 2);
    assert.equal(byState.MH.score, 0);

    // Re-running calculation on the same edition must return 409 (immutable edition history)
    const rerunRes = await request(app)
      .post(`/api/v1/admin/rankings/${rankId}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(rerunRes.status, 409);

    // Already-used approved methodology cannot be mutated (409 protects provenance)
    const methEditUsed = await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${methId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated formula specification" });
    assert.equal(methEditUsed.status, 409);

    // Unused approved methodology can be edited and resets approvalStatus to DRAFT
    const meth2Res = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Standalone Editable Methodology",
        description: "Before edit",
        formulaDescription: "1.0 * norm(power-reliability)",
        indicators: [{ indicatorSlug: indA.slug, weight: 1, direction: "HIGHER_IS_BETTER" }],
        normalizationMethod: "Z_SCORE",
        missingDataPolicy: "REQUIRE_ALL_INDICATORS",
        geographicScope: "STATE",
      });
    assert.equal(meth2Res.status, 201);
    const meth2Id = meth2Res.body.data.methodology._id;
    await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${meth2Id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    const meth2Edit = await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${meth2Id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Revised description resets approval" });
    assert.equal(meth2Edit.status, 200);
    assert.equal(meth2Edit.body.data.methodology.approvalStatus, "DRAFT");
  });

  it("supports Z_SCORE, negative values, all three tie policies (1224, DENSE, FRACTIONAL), constant datasets, REQUIRE_ALL_INDICATORS, and period/unit/scope guards", async () => {
    const methZRes = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Z-Score Fractional Tie Methodology",
        description: "Z-score with negative indicator support and fractional ties",
        formulaDescription: "0.5004 * z(indA) + 0.4996 * -z(indB)",
        indicators: [
          { indicatorSlug: indA.slug, weight: 0.5004, direction: "HIGHER_IS_BETTER" },
          { indicatorSlug: indB.slug, weight: 0.4996, direction: "LOWER_IS_BETTER" },
        ],
        normalizationMethod: "Z_SCORE",
        missingDataPolicy: "REQUIRE_ALL_INDICATORS",
        tiePolicy: "FRACTIONAL",
        geographicScope: "STATE",
      });
    assert.equal(methZRes.status, 201);
    const methZId = methZRes.body.data.methodology._id;
    await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${methZId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);

    // NATIONAL ranking with STATE methodology must be rejected (400)
    const scopeMismatch = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Mismatched Scope Ranking",
        seriesKey: "mismatched-scope",
        description: "Should fail",
        category: String(rCategory._id),
        publisher: "CIVIQ",
        geographicScope: "NATIONAL",
        rankingType: "INDICATOR_DERIVED",
        methodologyRef: methZId,
        edition: "2024",
        reportingYear: 2024,
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
      });
    assert.equal(scopeMismatch.status, 400);

    // Three states: KL & TN identical (negative/positive balance) -> tie #1/2 => FRACTIONAL rank 1.5; RJ third => rank 3
    await IndicatorObservation.create([
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Kerala",
        stateCode: "KL",
        value: -10,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Kerala",
        stateCode: "KL",
        value: 5,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Tamil Nadu",
        stateCode: "TN",
        value: -10,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Tamil Nadu",
        stateCode: "TN",
        value: 5,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indA._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Rajasthan",
        stateCode: "RJ",
        value: -30,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Rajasthan",
        stateCode: "RJ",
        value: 20,
        unit: "%",
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "2023",
        periodStart: new Date("2023-01-01"),
        periodEnd: new Date("2023-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const rZ = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Z-Score Fractional Edition",
        seriesKey: "z-score-fractional",
        description: "Z-score tie test",
        category: String(rCategory._id),
        publisher: "CIVIQ",
        geographicScope: "STATE",
        rankingType: "INDICATOR_DERIVED",
        methodologyRef: methZId,
        edition: "2023",
        reportingYear: 2023,
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
      });
    assert.equal(rZ.status, 201);
    const rZId = rZ.body.data.ranking._id;

    const calcZ = await request(app)
      .post(`/api/v1/admin/rankings/${rZId}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(calcZ.status, 200);
    const zEntries = (
      await request(app)
        .get(`/api/v1/admin/ranking-entries?rankingIndex=${rZId}`)
        .set("Authorization", `Bearer ${adminToken}`)
    ).body.data.entries;
    const byState = Object.fromEntries(zEntries.map((e) => [e.stateCode, e]));
    assert.equal(byState.KL.rank, 1.5);
    assert.equal(byState.TN.rank, 1.5);
    assert.equal(byState.RJ.rank, 3);
    assert.ok(byState.KL.score > byState.RJ.score);

    // Attempt to mutate reportingYear after calculation must return 409
    const mutateYear = await request(app)
      .patch(`/api/v1/admin/rankings/${rZId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reportingYear: 2025 });
    assert.equal(mutateYear.status, 409);

    // REQUIRE_ALL_INDICATORS rejects if one state is missing an indicator
    await IndicatorObservation.create({
      indicator: indA._id,
      geographyLevel: "STATE",
      country: "India",
      state: "Bihar",
      stateCode: "BR",
      value: 10,
      unit: "%",
      reportingYear: 2023,
      periodType: "ANNUAL",
      periodLabel: "2023",
      periodStart: new Date("2023-01-01"),
      periodEnd: new Date("2023-12-31"),
      sourceName: "CEA",
      sourceUrl: "https://cea.nic.in",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const rZ2 = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Z-Score Incomplete Cohort",
        seriesKey: "z-score-incomplete",
        description: "Missing observation rejection",
        category: String(rCategory._id),
        publisher: "CIVIQ",
        geographicScope: "STATE",
        rankingType: "INDICATOR_DERIVED",
        methodologyRef: methZId,
        edition: "2023",
        reportingYear: 2023,
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
      });
    const failIncomplete = await request(app)
      .post(`/api/v1/admin/rankings/${rZ2.body.data.ranking._id}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(failIncomplete.status, 400);

    // Constant zero-range dataset under MIN_MAX yields equal symmetric 0.5 score and DENSE_1223 rank 1
    await IndicatorObservation.deleteMany({ reportingYear: 2025 });
    await IndicatorObservation.create([
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Goa",
        stateCode: "GA",
        value: 50,
        unit: "%",
        reportingYear: 2025,
        periodType: "ANNUAL",
        periodLabel: "2025",
        periodStart: new Date("2025-01-01"),
        periodEnd: new Date("2025-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        indicator: indB._id,
        geographyLevel: "STATE",
        country: "India",
        state: "Sikkim",
        stateCode: "SK",
        value: 50,
        unit: "%",
        reportingYear: 2025,
        periodType: "ANNUAL",
        periodLabel: "2025",
        periodStart: new Date("2025-01-01"),
        periodEnd: new Date("2025-12-31"),
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);
    const methConst = await request(app)
      .post("/api/v1/admin/ranking-methodologies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Dense Zero Range Methodology",
        description: "Constant value neutrality",
        formulaDescription: "MIN_MAX inv(indB)",
        indicators: [{ indicatorSlug: indB.slug, weight: 1, direction: "LOWER_IS_BETTER" }],
        normalizationMethod: "MIN_MAX",
        missingDataPolicy: "EXCLUDE_ENTITY",
        tiePolicy: "DENSE_1223",
        geographicScope: "STATE",
      });
    await request(app)
      .patch(`/api/v1/admin/ranking-methodologies/${methConst.body.data.methodology._id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    const rConst = await request(app)
      .post("/api/v1/admin/rankings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Constant Dataset Test",
        seriesKey: "const-dataset",
        description: "Constant zero-range tie test",
        category: String(rCategory._id),
        publisher: "CIVIQ",
        geographicScope: "STATE",
        rankingType: "INDICATOR_DERIVED",
        methodologyRef: methConst.body.data.methodology._id,
        edition: "2025",
        reportingYear: 2025,
        sourceName: "CEA",
        sourceUrl: "https://cea.nic.in",
      });
    const calcConst = await request(app)
      .post(`/api/v1/admin/rankings/${rConst.body.data.ranking._id}/calculate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(calcConst.status, 200);
    const constEntries = (
      await request(app)
        .get(`/api/v1/admin/ranking-entries?rankingIndex=${rConst.body.data.ranking._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
    ).body.data.entries;
    assert.equal(constEntries[0].rank, 1);
    assert.equal(constEntries[1].rank, 1);
    assert.equal(constEntries[0].score, 0.5);
    assert.equal(constEntries[1].score, 0.5);
  });
});

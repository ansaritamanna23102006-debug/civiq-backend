import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_policy";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_policy_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: GovernmentPolicy } = await import("../src/models/GovernmentPolicy.js");
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { createObservation, verifyObservation } = await import(
  "../src/services/indicatorAdminService.js"
);
const { getIndicatorHistory } = await import("../src/services/indicatorService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 8 — Government Policies Module", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let dataSource;
  let activeVerifiedIndicator;
  let unverifiedIndicator;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      GovernmentPolicy.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      GovernmentPolicy.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Policy Admin",
      email: "policyadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Policy User",
      email: "policyuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    await seedIndicatorCategories();
    const econCat = await IndicatorCategory.findOne({ slug: "economy-gdp" });

    dataSource = await DataSource.create({
      name: "India Code & PIB",
      organization: "Ministry of Law & Justice",
      sourceType: "GOVERNMENT",
      website: "https://indiacode.nic.in",
    });

    activeVerifiedIndicator = await Indicator.create({
      name: "Digital Public Payments Index",
      slug: "digital-public-payments-index",
      description: "Verified national payments metric",
      category: econCat._id,
      unit: "Index",
      dataType: "INDEX",
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const obs = await createObservation(
      activeVerifiedIndicator._id,
      {
        value: 88.4,
        geographyLevel: "NATIONAL",
        reportingYear: 2024,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: "2023-04-01",
        periodEnd: "2024-03-31",
        sourceName: "RBI",
        sourceUrl: "https://rbi.org.in/payments-index",
      },
      adminUser._id
    );
    await verifyObservation(obs._id, "VERIFIED", adminUser._id);
    activeVerifiedIndicator._obsId = obs._id;

    unverifiedIndicator = await Indicator.create({
      name: "Pending Unverified Metric",
      slug: "pending-unverified-metric",
      description: "Unverified metric",
      category: econCat._id,
      unit: "Count",
      dataType: "COUNT",
      isActive: true,
      verificationStatus: "UNVERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      GovernmentPolicy.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates dates, missing relatedIndicators, policy versionHistory snapshots, verification reset, and DataSource guard", async () => {
    const basePayload = {
      title: "National Digital Governance Policy 2024",
      summary: "Interoperable standards for citizen-centric public digital services.",
      policyType: "NATIONAL_POLICY",
      implementingMinistry: "Ministry of Electronics and Information Technology",
      governmentLevel: "CENTRAL",
      policyStatus: "IN_IMPLEMENTATION",
      launchDate: "2024-02-01T00:00:00.000Z",
      effectiveDate: "2024-03-01T00:00:00.000Z",
      objectives: ["Citizen-centric digital portals", "Open API interoperability"],
      relatedIndicators: [activeVerifiedIndicator.slug, unverifiedIndicator.slug],
      officialDocumentUrl: "https://meity.gov.in/digital-governance-2024.pdf",
      sourceName: "PIB / MeitY",
      sourceUrl: "https://pib.gov.in/ndgp-2024",
      dataSource: String(dataSource._id),
    };

    const userRes = await request(app)
      .post("/api/v1/admin/politics/policies")
      .set("Authorization", `Bearer ${userToken}`)
      .send(basePayload);
    assert.equal(userRes.status, 403);

    // Invalid endDate < launchDate rejected
    const badDateRes = await request(app)
      .post("/api/v1/admin/politics/policies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, endDate: "2023-12-01T00:00:00.000Z" });
    assert.equal(badDateRes.status, 400);

    // Non-existent relatedIndicator rejected
    const badIndRes = await request(app)
      .post("/api/v1/admin/politics/policies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, relatedIndicators: ["does-not-exist-slug"] });
    assert.equal(badIndRes.status, 400);

    const createRes = await request(app)
      .post("/api/v1/admin/politics/policies")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(basePayload);
    assert.equal(createRes.status, 201);
    const policy = createRes.body.data.policy;
    assert.equal(policy.versionNumber, 1);
    assert.equal(policy.versionHistory.length, 0);

    // Verify policy
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/politics/policies/${policy._id}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);

    // Public detail exposes policy and filters linkedIndicators to active+VERIFIED only without duplicating observation history
    const pubDetail = await request(app).get(`/api/v1/politics/policies/${policy.slug}`);
    assert.equal(pubDetail.status, 200);
    assert.equal(pubDetail.body.data.linkedIndicators.length, 1);
    assert.equal(pubDetail.body.data.linkedIndicators[0].slug, activeVerifiedIndicator.slug);
    assert.equal(pubDetail.body.data.linkedIndicators[0].value, 88.4);
    assert.equal(pubDetail.body.data.linkedIndicators[0].historicalObservations, undefined);
    assert.equal(pubDetail.body.data.policy.createdBy, undefined);

    // Phase 4 internal indicator history service continues exposing historical observations
    const historyData = await getIndicatorHistory(activeVerifiedIndicator.slug);
    assert.equal(historyData.observations.length, 1);

    // Reverting observation to PENDING removes indicator from linkedIndicators immediately
    await verifyObservation(activeVerifiedIndicator._obsId, "PENDING", adminUser._id);
    const pendingIndPub = await request(app).get(`/api/v1/politics/policies/${policy.slug}`);
    assert.equal(pendingIndPub.status, 200);
    assert.equal(pendingIndPub.body.data.linkedIndicators.length, 0);

    // Re-verify observation, then deactivate Indicator -> still excluded from linkedIndicators
    await verifyObservation(activeVerifiedIndicator._obsId, "VERIFIED", adminUser._id);
    await Indicator.findByIdAndUpdate(activeVerifiedIndicator._id, { isActive: false });
    const inactiveIndPub = await request(app).get(`/api/v1/politics/policies/${policy.slug}`);
    assert.equal(inactiveIndPub.status, 200);
    assert.equal(inactiveIndPub.body.data.linkedIndicators.length, 0);

    // Restore indicator active, then deactivate category -> still excluded from linkedIndicators
    await Indicator.findByIdAndUpdate(activeVerifiedIndicator._id, { isActive: true });
    await IndicatorCategory.updateMany({}, { isActive: false });
    const inactiveCatPub = await request(app).get(`/api/v1/politics/policies/${policy.slug}`);
    assert.equal(inactiveCatPub.status, 200);
    assert.equal(inactiveCatPub.body.data.linkedIndicators.length, 0);

    // DataSource deletion blocked while referenced
    const dsDel = await request(app)
      .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(dsDel.status, 409);

    // Substantive edit records previous state in versionHistory, increments versionNumber, resets verificationStatus
    const editRes = await request(app)
      .patch(`/api/v1/admin/politics/policies/${policy._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        summary: "Updated interoperable standards for Union & State service portals.",
        policyStatus: "COMPLETED",
      });
    assert.equal(editRes.status, 200);
    const updated = editRes.body.data.policy;
    assert.equal(updated.verificationStatus, "PENDING");
    assert.equal(updated.verifiedBy, null);
    assert.equal(updated.versionNumber, 2);
    assert.equal(updated.versionHistory.length, 1);
    assert.equal(updated.versionHistory[0].versionNumber, 1);
    assert.equal(updated.versionHistory[0].policyStatus, "IN_IMPLEMENTATION");

    // Pending policy disappears from public endpoints
    const hiddenDetail = await request(app).get(`/api/v1/politics/policies/${policy.slug}`);
    assert.equal(hiddenDetail.status, 404);

    // Delete succeeds
    const delRes = await request(app)
      .delete(`/api/v1/admin/politics/policies/${policy._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);
  });
});

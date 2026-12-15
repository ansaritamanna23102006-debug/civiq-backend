import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_business";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_business_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndustrySector } = await import("../src/models/IndustrySector.js");
const { default: BusinessProfile } = await import("../src/models/BusinessProfile.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 5 — Business & Startup Profiles", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let techSector;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndustrySector.syncIndexes(),
      BusinessProfile.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndustrySector.deleteMany({}),
      BusinessProfile.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Biz Admin",
      email: "bizadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Biz User",
      email: "bizuser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    techSector = await IndustrySector.create({
      name: "Information Technology",
      slug: "information-technology",
      description: "Software, IT services, and digital public infrastructure.",
      isActive: true,
      createdBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndustrySector.deleteMany({}),
      BusinessProfile.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("excludes unverified profiles publicly, verifies with audit metadata, and resets verification on substantive edits", async () => {
    const payload = {
      name: "Bharat Digital Systems Ltd",
      slug: "bharat-digital-systems",
      description: "Digital infrastructure and enterprise software company headquartered in Bengaluru.",
      businessType: "COMPANY",
      industrySector: String(techSector._id),
      headquarters: "Bengaluru, Karnataka",
      foundedYear: 2015,
      website: "https://example.in",
      officialSourceUrl: "https://mca.gov.in/test-company",
      sourceName: "Ministry of Corporate Affairs",
      sourceUrl: "https://mca.gov.in/test-filing",
      isFeatured: true,
    };

    const userDenied = await request(app)
      .post("/api/v1/admin/economy/businesses")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/economy/businesses")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, verificationStatus: "VERIFIED" });
    assert.equal(massAssign.status, 400);

    const badUrl = await request(app)
      .post("/api/v1/admin/economy/businesses")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, website: "javascript:alert(1)" });
    assert.equal(badUrl.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/economy/businesses")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.business.verificationStatus, "UNVERIFIED");
    const bizId = created.body.data.business._id;

    const dupSlug = await request(app)
      .post("/api/v1/admin/economy/businesses")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(dupSlug.status, 409);

    // Public endpoints exclude unverified profile
    const unverifiedPublicList = await request(app).get("/api/v1/economy/businesses");
    assert.equal(unverifiedPublicList.status, 200);
    assert.equal(unverifiedPublicList.body.data.businesses.length, 0);

    const unverifiedDetail = await request(app).get("/api/v1/economy/businesses/bharat-digital-systems");
    assert.equal(unverifiedDetail.status, 404);

    // Verify business profile
    const verifyRes = await request(app)
      .patch(`/api/v1/admin/economy/businesses/${bizId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.business.verificationStatus, "VERIFIED");
    assert.equal(verifyRes.body.data.business.verifiedBy._id, String(adminUser._id));
    assert.ok(verifyRes.body.data.business.verifiedAt);

    // Visible on list, featured, filter, search, and detail
    const publicList = await request(app).get(
      "/api/v1/economy/businesses?industry=information-technology&businessType=COMPANY&headquarters=Bengaluru&featured=true"
    );
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.businesses.length, 1);
    assert.equal(publicList.body.data.businesses[0].verifiedBy, undefined);

    const featuredRes = await request(app).get("/api/v1/economy/businesses/featured");
    assert.equal(featuredRes.status, 200);
    assert.equal(featuredRes.body.data.businesses.length, 1);

    const detailRes = await request(app).get("/api/v1/economy/businesses/bharat-digital-systems");
    assert.equal(detailRes.status, 200);

    // Substantive edit resets verification to PENDING, clears verifiedBy/At, and hides publicly until re-verified
    const editRes = await request(app)
      .patch(`/api/v1/admin/economy/businesses/${bizId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated factual description pending re-verification." });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.business.verificationStatus, "PENDING");
    assert.equal(editRes.body.data.business.verifiedBy, null);
    assert.equal(editRes.body.data.business.verifiedAt, null);

    const hiddenAfterEdit = await request(app).get("/api/v1/economy/businesses/bharat-digital-systems");
    assert.equal(hiddenAfterEdit.status, 404);

    const reverifyRes = await request(app)
      .patch(`/api/v1/admin/economy/businesses/${bizId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(reverifyRes.status, 200);

    const visibleAfterReverify = await request(app).get(
      "/api/v1/economy/businesses/bharat-digital-systems"
    );
    assert.equal(visibleAfterReverify.status, 200);
  });
});

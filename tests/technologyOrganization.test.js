import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_tech_org";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_tech_org_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: TechnologyCategory } = await import("../src/models/TechnologyCategory.js");
const { default: TechnologyOrganization } = await import("../src/models/TechnologyOrganization.js");
const { default: TechnologyInitiative } = await import("../src/models/TechnologyInitiative.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { seedTechnologyCategories } = await import("../src/services/technologyService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 6 — Technology Organizations", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let spaceCat;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      TechnologyCategory.syncIndexes(),
      TechnologyOrganization.syncIndexes(),
      TechnologyInitiative.syncIndexes(),
      DataSource.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
      DataSource.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Tech Org Admin",
      email: "techorgadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Tech Org User",
      email: "techorguser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    const cats = await seedTechnologyCategories();
    spaceCat = cats.find((c) => c.slug === "space-astronomy");
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
      DataSource.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("creates, verifies, resets on edit, rejects invalid URLs/duplicates/mass-assignment, and protects DataSource", async () => {
    const ds = await DataSource.create({
      name: "Department of Space",
      organization: "Government of India",
      website: "https://dos.gov.in",
      sourceType: "GOVERNMENT",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const payload = {
      name: "Indian Space Research Organisation",
      slug: "isro-test",
      description: "National space agency responsible for space research and launch systems.",
      organizationType: "SPACE_ORGANIZATION",
      category: String(spaceCat._id),
      headquarters: "Bengaluru, Karnataka",
      website: "https://isro.gov.in",
      officialSourceUrl: "https://dos.gov.in/isro",
      establishedYear: 1969,
      dataSource: String(ds._id),
      sourceName: "Department of Space",
      sourceUrl: "https://dos.gov.in/about",
      isFeatured: true,
    };

    const userDenied = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, verificationStatus: "VERIFIED" });
    assert.equal(massAssign.status, 400);

    const badUrl = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, website: "javascript:alert(1)" });
    assert.equal(badUrl.status, 400);

    const missingCat = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, category: "64b000000000000000000000" });
    assert.equal(missingCat.status, 404);

    const created = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.organization.verificationStatus, "UNVERIFIED");
    const orgId = created.body.data.organization._id;

    // Duplicate organization name/slug rejected
    const dup = await request(app)
      .post("/api/v1/admin/technology/organizations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, name: "indian space research organisation", slug: "isro-dup" });
    assert.equal(dup.status, 409);

    // Public excluded before verification
    const unverifiedList = await request(app).get("/api/v1/technology/organizations");
    assert.equal(unverifiedList.status, 200);
    assert.equal(unverifiedList.body.data.organizations.length, 0);

    const unverifiedDetail = await request(app).get("/api/v1/technology/organizations/isro-test");
    assert.equal(unverifiedDetail.status, 404);

    // Verify organization
    const verified = await request(app)
      .patch(`/api/v1/admin/technology/organizations/${orgId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.data.organization.verificationStatus, "VERIFIED");
    assert.equal(verified.body.data.organization.verifiedBy._id, String(adminUser._id));

    const publicDetail = await request(app).get("/api/v1/technology/organizations/isro-test");
    assert.equal(publicDetail.status, 200);
    assert.equal(publicDetail.body.data.organization.createdBy, undefined);

    // Linked DataSource cannot be deleted (409); unreferenced DataSource deletes cleanly (200)
    const delDs = await request(app)
      .delete(`/api/v1/admin/data-sources/${ds._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delDs.status, 409);

    const dsUnused = await DataSource.create({
      name: "Unreferenced Org Source",
      organization: "Unused Org",
      website: "https://example.org/unused",
      sourceType: "OTHER",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const delUnused = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsUnused._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delUnused.status, 200);

    // Substantive edit resets verification and clears verifiedBy/At
    const edited = await request(app)
      .patch(`/api/v1/admin/technology/organizations/${orgId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated factual description awaiting review." });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.organization.verificationStatus, "PENDING");
    assert.equal(edited.body.data.organization.verifiedBy, null);
    assert.equal(edited.body.data.organization.verifiedAt, null);

    const hiddenAfterEdit = await request(app).get("/api/v1/technology/organizations/isro-test");
    assert.equal(hiddenAfterEdit.status, 404);

    // Re-verify then deactivate
    await request(app)
      .patch(`/api/v1/admin/technology/organizations/${orgId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    const deactivated = await request(app)
      .patch(`/api/v1/admin/technology/organizations/${orgId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(deactivated.status, 200);

    const inactivePublic = await request(app).get("/api/v1/technology/organizations/isro-test");
    assert.equal(inactivePublic.status, 404);
  });
});

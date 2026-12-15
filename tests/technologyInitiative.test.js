import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_tech_init";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_tech_init_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: TechnologyCategory } = await import("../src/models/TechnologyCategory.js");
const { default: TechnologyOrganization } = await import("../src/models/TechnologyOrganization.js");
const { default: TechnologyInitiative } = await import("../src/models/TechnologyInitiative.js");
const { seedTechnologyCategories } = await import("../src/services/technologyService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 6 — Technology Initiatives", () => {
  let adminUser;
  let adminToken;
  let userToken;
  let spaceCat;
  let verifiedOrg;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      TechnologyCategory.syncIndexes(),
      TechnologyOrganization.syncIndexes(),
      TechnologyInitiative.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Init Admin",
      email: "initadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Init User",
      email: "inituser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);

    const cats = await seedTechnologyCategories();
    spaceCat = cats.find((c) => c.slug === "space-astronomy");

    verifiedOrg = await TechnologyOrganization.create({
      name: "National Space Agency",
      slug: "national-space-agency",
      description: "Verified test space organization.",
      organizationType: "SPACE_ORGANIZATION",
      category: spaceCat._id,
      sourceName: "DOS",
      sourceUrl: "https://dos.gov.in",
      verificationStatus: "VERIFIED",
      verifiedBy: adminUser._id,
      verifiedAt: new Date(),
      isActive: true,
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      TechnologyCategory.deleteMany({}),
      TechnologyOrganization.deleteMany({}),
      TechnologyInitiative.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("validates dates/enums/references, enforces verification & substantive edit reset, and excludes initiatives under inactive parents", async () => {
    const basePayload = {
      title: "Chandrayaan Lunar Mission Reference",
      slug: "chandrayaan-mission-ref",
      shortDescription: "Factual reference mission record for lunar research.",
      category: String(spaceCat._id),
      organization: String(verifiedOrg._id),
      initiativeType: "SPACE_MISSION",
      status: "COMPLETED",
      announcementDate: "2020-01-01",
      launchDate: "2023-07-14",
      completionDate: "2023-08-23",
      technologiesUsed: ["Orbiter", "Lander"],
      sourceName: "ISRO Official",
      sourceUrl: "https://isro.gov.in/test-mission",
      additionalSources: [{ sourceName: "PIB", sourceUrl: "https://pib.gov.in/test" }],
      isFeatured: true,
    };

    const userDenied = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${userToken}`)
      .send(basePayload);
    assert.equal(userDenied.status, 403);

    const badOrg = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, organization: "64b000000000000000000000" });
    assert.equal(badOrg.status, 404);

    const badDateOrder = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, completionDate: "2022-01-01" });
    assert.equal(badDateOrder.status, 400);

    const badStatus = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...basePayload, status: "UNKNOWN_STATUS" });
    assert.equal(badStatus.status, 400);

    const badAddUrl = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...basePayload,
        additionalSources: [{ sourceName: "Bad", sourceUrl: "data:text/html,xss" }],
      });
    assert.equal(badAddUrl.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/technology/initiatives")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(basePayload);
    assert.equal(created.status, 201);
    const initId = created.body.data.initiative._id;

    // Organization cannot be deleted while referenced
    const delOrg = await request(app)
      .delete(`/api/v1/admin/technology/organizations/${verifiedOrg._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOrg.status, 409);

    // Unverified excluded publicly
    const unverifiedList = await request(app).get("/api/v1/technology/initiatives");
    assert.equal(unverifiedList.status, 200);
    assert.equal(unverifiedList.body.data.initiatives.length, 0);

    // Verify initiative
    const verified = await request(app)
      .patch(`/api/v1/admin/technology/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    assert.equal(verified.status, 200);

    const publicFiltered = await request(app).get(
      "/api/v1/technology/initiatives?category=space-astronomy&initiativeType=SPACE_MISSION&status=COMPLETED&organization=national-space-agency"
    );
    assert.equal(publicFiltered.status, 200);
    assert.equal(publicFiltered.body.data.initiatives.length, 1);
    assert.equal(publicFiltered.body.data.initiatives[0].createdBy, undefined);

    const featured = await request(app).get("/api/v1/technology/initiatives/featured");
    assert.equal(featured.status, 200);
    assert.equal(featured.body.data.initiatives.length, 1);

    // Substantive edit resets verification to PENDING
    const edited = await request(app)
      .patch(`/api/v1/admin/technology/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ shortDescription: "Updated mission summary pending verification." });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.initiative.verificationStatus, "PENDING");
    assert.equal(edited.body.data.initiative.verifiedBy, null);

    const hiddenAfterEdit = await request(app).get("/api/v1/technology/initiatives/chandrayaan-mission-ref");
    assert.equal(hiddenAfterEdit.status, 404);

    // Re-verify initiative, then deactivate parent organization -> hides initiative publicly
    await request(app)
      .patch(`/api/v1/admin/technology/initiatives/${initId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });

    await request(app)
      .patch(`/api/v1/admin/technology/organizations/${verifiedOrg._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });

    const hiddenWhenParentInactive = await request(app).get(
      "/api/v1/technology/initiatives/chandrayaan-mission-ref"
    );
    assert.equal(hiddenWhenParentInactive.status, 404);

    // DataSource referenced by TechnologyInitiative returns 409; unreferenced DataSource deletes cleanly
    const dsInUse = await DataSource.create({
      name: "ISRO Telemetry Portal",
      organization: "ISRO",
      website: "https://isro.gov.in",
      sourceType: "GOVERNMENT",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const dsUnused = await DataSource.create({
      name: "Unreferenced Tech Source",
      organization: "Unused Org",
      website: "https://example.org",
      sourceType: "OTHER",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await request(app)
      .patch(`/api/v1/admin/technology/initiatives/${initId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ dataSource: String(dsInUse._id) });

    const delInUseDs = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsInUse._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delInUseDs.status, 409);

    const delUnusedDs = await request(app)
      .delete(`/api/v1/admin/data-sources/${dsUnused._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delUnusedDs.status, 200);
  });
});

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_industry";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_industry_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndustrySector } = await import("../src/models/IndustrySector.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { seedIndustrySectors } = await import("../src/services/industryService.js");
const { seedIndicatorCategories } = await import("../src/services/dataSourceService.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 5 — Industry Sectors", () => {
  let adminUser;
  let adminToken;
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndustrySector.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndustrySector.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Sector Admin",
      email: "sectoradmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    const normalUser = await User.create({
      fullName: "Sector User",
      email: "sectoruser@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    adminToken = signAccessToken(adminUser);
    userToken = signAccessToken(normalUser);
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndustrySector.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("seeds 14 industry sectors idempotently and supports public pagination and search", async () => {
    const first = await seedIndustrySectors();
    const second = await seedIndustrySectors();
    assert.equal(first.length, 14);
    assert.equal(second.length, 14);

    const pageRes = await request(app).get("/api/v1/economy/sectors?page=1&limit=5");
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.body.data.sectors.length, 5);
    assert.equal(pageRes.body.data.pagination.total, 14);

    const searchRes = await request(app).get("/api/v1/economy/sectors?search=Semiconductor%20or%20Renewable");
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.data.sectors.some((s) => s.slug === "renewable-energy"));
  });

  it("enforces ADMIN authorization, rejects mass assignment and duplicate slugs, and links verified indicators on detail", async () => {
    const payload = {
      name: "Semiconductor Ecosystem",
      slug: "semiconductor-ecosystem",
      description: "Domestic chip design, packaging, and fabrication ecosystem.",
      relatedIndicatorSlugs: ["nominal-gdp", "unverified-indicator-slug"],
      keyActivities: ["IC Design", "ATMP"],
    };

    const unauth = await request(app).post("/api/v1/admin/economy/sectors").send(payload);
    assert.equal(unauth.status, 401);

    const badJwt = await request(app)
      .post("/api/v1/admin/economy/sectors")
      .set("Authorization", "Bearer malformed.jwt.token")
      .send(payload);
    assert.equal(badJwt.status, 401);

    const userDenied = await request(app)
      .post("/api/v1/admin/economy/sectors")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userDenied.status, 403);

    const massAssign = await request(app)
      .post("/api/v1/admin/economy/sectors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...payload, createdBy: adminUser._id });
    assert.equal(massAssign.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/economy/sectors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(created.status, 201);
    const sectorId = created.body.data.sector._id;

    const dupSlug = await request(app)
      .post("/api/v1/admin/economy/sectors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    assert.equal(dupSlug.status, 409);

    const cats = await seedIndicatorCategories();
    const econCat = cats.find((c) => c.slug === "economy-gdp");
    await Indicator.create([
      {
        name: "Nominal GDP",
        slug: "nominal-gdp",
        description: "India nominal GDP indicator fixture.",
        category: econCat._id,
        unit: "INR Crore",
        dataType: "CURRENCY",
        geographyLevel: "NATIONAL",
        value: 29535667,
        reportingYear: 2023,
        periodType: "ANNUAL",
        periodLabel: "FY 2023-24",
        periodStart: new Date("2023-04-01"),
        periodEnd: new Date("2024-03-31"),
        sourceName: "MoSPI",
        sourceUrl: "https://mospi.gov.in",
        verificationStatus: "VERIFIED",
        isActive: true,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        name: "Unverified Indicator",
        slug: "unverified-indicator-slug",
        description: "Unverified indicator fixture.",
        category: econCat._id,
        unit: "Number",
        dataType: "NUMBER",
        geographyLevel: "NATIONAL",
        verificationStatus: "UNVERIFIED",
        isActive: true,
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const detail = await request(app).get("/api/v1/economy/sectors/semiconductor-ecosystem");
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.linkedIndicators.length, 1);
    assert.equal(detail.body.data.linkedIndicators[0].slug, "nominal-gdp");

    // Deactivate sector and ensure exclusion from public APIs
    const patchStatus = await request(app)
      .patch(`/api/v1/admin/economy/sectors/${sectorId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(patchStatus.status, 200);

    const hiddenDetail = await request(app).get("/api/v1/economy/sectors/semiconductor-ecosystem");
    assert.equal(hiddenDetail.status, 404);
  });
});

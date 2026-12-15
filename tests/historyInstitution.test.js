import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_hist_inst";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_hist_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: DataSource } = await import("../src/models/DataSource.js");
const { default: HistoricalEvent } = await import("../src/models/HistoricalEvent.js");
const { default: Institution } = await import("../src/models/Institution.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

describe("CIVIQ Backend Phase 11 — Historical Events & Institutions", () => {
  let adminToken;
  let dataSource;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      DataSource.syncIndexes(),
      HistoricalEvent.syncIndexes(),
      Institution.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      HistoricalEvent.deleteMany({}),
      Institution.deleteMany({}),
    ]);
    const admin = await User.create({
      fullName: "History Admin",
      email: "histadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
    adminToken = signAccessToken(admin);
    dataSource = await DataSource.create({
      name: "National Archives Reference",
      organization: "National Archives of India",
      sourceType: "GOVERNMENT",
      website: "https://nationalarchives.nic.in",
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      DataSource.deleteMany({}),
      HistoricalEvent.deleteMany({}),
      Institution.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("preserves uncertain/approximate dates distinctly in timeline and blocks circular event references", async () => {
    // Reject contradictory EXACT + isDateUncertain=true
    const badDate = await request(app)
      .post("/api/v1/admin/history/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Invalid Uncertain Exact Event",
        description: "Contradictory flags",
        period: "ANCIENT_INDIA",
        datePrecision: "EXACT",
        isDateUncertain: true,
        displayDateLabel: "Uncertain",
        sourceReferences: [{ sourceName: "ASI", sourceUrl: "https://asi.nic.in" }],
      });
    assert.equal(badDate.status, 400);

    const datedRes = await request(app)
      .post("/api/v1/admin/history/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Adoption of the Constitution of India",
        description: "Constituent Assembly adopted the Constitution.",
        eventDate: "1949-11-26T00:00:00.000Z",
        startYear: 1949,
        datePrecision: "EXACT",
        displayDateLabel: "26 November 1949",
        period: "POST_INDEPENDENCE",
        location: "New Delhi",
        stateCode: "DL",
        sourceEvidenceNotes: "Recorded in Constituent Assembly Debates Vol. XI.",
        scholarlyInterpretations: [
          { viewpoint: "Legal continuity & transformative constitutionalism", attribution: "Constitutional Scholarship" },
        ],
        dataSources: [String(dataSource._id)],
        sourceReferences: [{ sourceName: "Constituent Assembly Debates", sourceUrl: "https://eparlib.nic.in" }],
      });
    assert.equal(datedRes.status, 201);
    const idDated = datedRes.body.data.event._id;

    const uncertainRes = await request(app)
      .post("/api/v1/admin/history/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Early Urban Transition in Ancient Settlement",
        description: "Settlement chronology spans multiple scholarly estimates.",
        datePrecision: "UNCERTAIN",
        displayDateLabel: "Uncertain (c. mid-1st millennium BCE debates)",
        isDateApproximate: true,
        isDateUncertain: true,
        period: "ANCIENT_INDIA",
        sourceReferences: [{ sourceName: "Archaeological Survey", sourceUrl: "https://asi.nic.in" }],
      });
    assert.equal(uncertainRes.status, 201);
    const idUncertain = uncertainRes.body.data.event._id;

    // Circular relationship rejected (A -> B then B -> A)
    await request(app)
      .patch(`/api/v1/admin/history/events/${idDated}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ relatedEvents: [idUncertain] });
    const cycleRes = await request(app)
      .patch(`/api/v1/admin/history/events/${idUncertain}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ relatedEvents: [idDated] });
    assert.equal(cycleRes.status, 400);

    // Verify & publish both
    for (const eid of [idDated, idUncertain]) {
      await request(app)
        .post(`/api/v1/admin/history/events/${eid}/verify`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ verificationStatus: "VERIFIED" });
      await request(app)
        .post(`/api/v1/admin/history/events/${eid}/publish`)
        .set("Authorization", `Bearer ${adminToken}`);
    }

    const timeline = await request(app).get("/api/v1/history/timeline");
    assert.equal(timeline.status, 200);
    assert.equal(timeline.body.data.chronologicalEvents.length, 1);
    assert.equal(timeline.body.data.uncertainDateEvents.length, 1);

    // DataSource protected 409
    assert.equal(
      (
        await request(app)
          .delete(`/api/v1/admin/data-sources/${dataSource._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      409
    );
  });

  it("validates Institution official URL, parent hierarchy, cycle protection, and public visibility", async () => {
    const badUrl = await request(app)
      .post("/api/v1/admin/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Invalid URL Inst",
        institutionType: "CONSTITUTIONAL_BODY",
        description: "Test",
        officialWebsite: "not-a-url",
        sourceReferences: [{ sourceName: "GoI", sourceUrl: "https://india.gov.in" }],
      });
    assert.equal(badUrl.status, 400);

    const inst1 = await request(app)
      .post("/api/v1/admin/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Parliament of India",
        shortName: "Parliament",
        institutionType: "PARLIAMENTARY_BODY",
        description: "Supreme legislative body of the Republic of India.",
        legalBasis: "Article 79 of the Constitution of India",
        constitutionalArticles: ["79"],
        officialWebsite: "https://sansad.in",
        sourceReferences: [{ sourceName: "Digital Sansad", sourceUrl: "https://sansad.in" }],
      });
    assert.equal(inst1.status, 201);
    const id1 = inst1.body.data.institution._id;

    // Duplicate name with whitespace variance blocked 409 on both create and update
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/institutions")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            name: "Parliament   of  India",
            institutionType: "PARLIAMENTARY_BODY",
            description: "Dup whitespace",
            sourceReferences: [{ sourceName: "Digital Sansad", sourceUrl: "https://sansad.in" }],
          })
      ).status,
      409
    );

    const inst2 = await request(app)
      .post("/api/v1/admin/institutions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Lok Sabha Secretariat",
        institutionType: "PARLIAMENTARY_BODY",
        description: "Secretariat assisting the House of the People.",
        parentInstitution: id1,
        sourceReferences: [{ sourceName: "Lok Sabha", sourceUrl: "https://sansad.in/ls" }],
      });
    assert.equal(inst2.status, 201);
    const id2 = inst2.body.data.institution._id;

    // Renaming inst2 to match inst1 fails 409
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/admin/institutions/${id2}`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ name: "Parliament   of India" })
      ).status,
      409
    );

    // Circular parent rejected
    const cycle = await request(app)
      .patch(`/api/v1/admin/institutions/${id1}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ parentInstitution: id2 });
    assert.equal(cycle.status, 400);

    // Hidden until verified & published
    assert.equal((await request(app).get("/api/v1/institutions")).body.data.dataAvailable, false);
    await request(app)
      .post(`/api/v1/admin/institutions/${id1}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verificationStatus: "VERIFIED" });
    await request(app)
      .post(`/api/v1/admin/institutions/${id1}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    const pub = await request(app).get(`/api/v1/institutions/${inst1.body.data.institution.slug}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.data.institution.createdBy, undefined);

    // Substantive edit resets institution verificationStatus to PENDING
    const instEdit = await request(app)
      .patch(`/api/v1/admin/institutions/${id1}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Updated institutional mandate description." });
    assert.equal(instEdit.status, 200);
    assert.equal(instEdit.body.data.institution.verificationStatus, "PENDING");
    assert.equal(
      (await request(app).get(`/api/v1/institutions/${inst1.body.data.institution.slug}`)).status,
      404
    );
  });
});

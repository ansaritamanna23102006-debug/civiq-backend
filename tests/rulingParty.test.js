import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_ruling_party";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_ruling_party_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: PoliticalParty } = await import("../src/models/PoliticalParty.js");
const {
  ALL_CRP_MINISTERS,
  CRP_CABINET_MINISTERS,
  CRP_MINISTERS_OF_STATE,
  CRP_MOS_INDEPENDENT_CHARGE,
  CRP_REVISION_NOTES,
  getRulingPartySummaryCounts,
  isRulingPartyRecord,
  RULING_PARTY_SOURCE_DOC,
  searchRulingPartyCouncil,
} = await import("../src/data/rulingPartyCouncilData.js");
const { retrieveCiviqContext } = await import(
  "../src/modules/civicSense/civicSense.context.service.js"
);

describe("CIVIQ — Ruling Party CRP.pdf Integration & Party Isolation", () => {
  let adminUser;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([User.syncIndexes(), PoliticalParty.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), PoliticalParty.deleteMany({})]);
    adminUser = await User.create({
      fullName: "Politics Test Admin",
      email: "rpadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), PoliticalParty.deleteMany({})]);
    await disconnectDB();
  });

  it("extracts all 67 Council of Ministers entries and 2 revision notes with 30.11.2026 date", () => {
    const counts = getRulingPartySummaryCounts();
    assert.equal(RULING_PARTY_SOURCE_DOC.filename, "CRP.pdf");
    assert.equal(RULING_PARTY_SOURCE_DOC.totalPages, 5);
    assert.equal(RULING_PARTY_SOURCE_DOC.reportedAsOf, "2026-11-30");
    assert.equal(counts.primeMinister, 1);
    assert.equal(counts.cabinetMinisters, 29);
    assert.equal(counts.ministersOfStateIndependentCharge, 5);
    assert.equal(counts.ministersOfState, 32);
    assert.equal(counts.totalMembers, 67);
    assert.equal(ALL_CRP_MINISTERS.length, 67);
    assert.equal(CRP_REVISION_NOTES.length, 2);
    assert.equal(CRP_CABINET_MINISTERS.find((m) => m.serialNo === 16)?.name, "Shri Pralhad Joshi");
    assert.equal(CRP_MOS_INDEPENDENT_CHARGE[2].name, "Shri Arjun Ram Meghwal");
    assert.equal(CRP_MINISTERS_OF_STATE[31].name, "Shri Pabitra Margherita");
  });

  it("associates ruling party status strictly with BJP and never marks opposition parties", () => {
    assert.equal(isRulingPartyRecord({ slug: "bharatiya-janata-party", abbreviation: "BJP" }), true);
    assert.equal(isRulingPartyRecord({ id: "bjp", abbr: "BJP" }), true);
    assert.equal(isRulingPartyRecord({ slug: "indian-national-congress", abbreviation: "INC" }), false);
    assert.equal(isRulingPartyRecord({ slug: "aam-aadmi-party", abbreviation: "AAP" }), false);
    assert.equal(isRulingPartyRecord({ slug: "samajwadi-party", abbreviation: "SP" }), false);
  });

  it("exposes GET /api/v1/politics/ruling-party and isolates opposition party records in DB queries", async () => {
    await PoliticalParty.create([
      {
        name: "Bharatiya Janata Party",
        slug: "bharatiya-janata-party",
        abbreviation: "BJP",
        description: "National political party in India.",
        partyType: "NATIONAL",
        recognitionStatus: "RECOGNIZED_NATIONAL",
        registrationStatus: "REGISTERED",
        sourceName: "ECI Party Registry",
        sourceUrl: "https://eci.gov.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        name: "Indian National Congress",
        slug: "indian-national-congress",
        abbreviation: "INC",
        description: "Principal national opposition party in India.",
        partyType: "NATIONAL",
        recognitionStatus: "RECOGNIZED_NATIONAL",
        registrationStatus: "REGISTERED",
        sourceName: "ECI Party Registry",
        sourceUrl: "https://eci.gov.in",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const rpRes = await request(app).get("/api/v1/politics/ruling-party");
    assert.equal(rpRes.status, 200);
    assert.equal(rpRes.body.data.sourceDocument.reportedAsOf, "2026-11-30");
    assert.equal(rpRes.body.data.rulingDesignation.abbreviation, "BJP");
    assert.equal(rpRes.body.data.rulingDesignation.isPermanentHardcodedStatus, false);
    assert.equal(rpRes.body.data.cabinetMinisters.length, 29);
    assert.equal(rpRes.body.data.partyRecord.slug, "bharatiya-janata-party");

    const bjpDetail = await request(app).get("/api/v1/politics/parties/bharatiya-janata-party");
    assert.equal(bjpDetail.status, 200);
    assert.equal(bjpDetail.body.data.party.rulingContext.isCurrentRulingPartyAsOfDate, true);

    const incDetail = await request(app).get("/api/v1/politics/parties/indian-national-congress");
    assert.equal(incDetail.status, 200);
    assert.equal(incDetail.body.data.party.rulingContext, undefined);
    assert.equal(incDetail.body.data.party.description, "Principal national opposition party in India.");

    assert.equal(await PoliticalParty.countDocuments(), 2);
  });

  it("retrieves relevant CRP.pdf entries concisely for Civic Sense queries", async () => {
    const matched = searchRulingPartyCouncil("Who is the Education Minister?", 5);
    assert.ok(matched.some((m) => m.name === "Shri Pralhad Joshi"));

    const ctx = await retrieveCiviqContext("Who holds Defence and Education portfolios as of 30.11.2026?", {
      currentPage: "/ruling-pm",
      selectedModule: "politics",
    });

    assert.equal(ctx.usedLocalData, true);
    assert.ok(ctx.summaryText.includes("CRP.pdf"));
    assert.ok(ctx.summaryText.includes("30.11.2026"));
    assert.ok(ctx.summaryText.includes("Shri Pralhad Joshi"));
    assert.ok(ctx.summaryText.includes("Shri Raj Nath Singh"));
    assert.ok(ctx.sources.some((s) => s.name.includes("CRP.pdf")));
    assert.ok(ctx.relatedPages.some((p) => p.route === "/ruling-pm"));
  });
});

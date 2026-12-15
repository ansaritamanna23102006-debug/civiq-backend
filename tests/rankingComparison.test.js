import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_rank_cmp";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_rank_cmp_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: IndicatorCategory } = await import("../src/models/IndicatorCategory.js");
const { default: Indicator } = await import("../src/models/Indicator.js");
const { default: IndicatorObservation } = await import("../src/models/IndicatorObservation.js");
const { default: RankingCategory } = await import("../src/models/RankingCategory.js");
const { default: RankingIndex } = await import("../src/models/RankingIndex.js");
const { default: RankingEntry } = await import("../src/models/RankingEntry.js");
const { default: Country } = await import("../src/models/Country.js");

describe("CIVIQ Backend Phase 10 — Country, State & Ranking Comparisons", () => {
  let adminUser;
  let rCategory;
  let iCategory;
  let indicator;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      IndicatorCategory.syncIndexes(),
      Indicator.syncIndexes(),
      IndicatorObservation.syncIndexes(),
      RankingCategory.syncIndexes(),
      RankingIndex.syncIndexes(),
      RankingEntry.syncIndexes(),
      Country.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      IndicatorCategory.deleteMany({}),
      Indicator.deleteMany({}),
      IndicatorObservation.deleteMany({}),
      RankingCategory.deleteMany({}),
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
      Country.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: "Compare Admin",
      email: "cmpadmin@civiq.test",
      password: "AdminPassword123!",
      role: USER_ROLES.ADMIN,
    });

    rCategory = await RankingCategory.create({
      name: "Economy",
      slug: "economy",
      description: "Economic indicators",
      isActive: true,
    });
    iCategory = await IndicatorCategory.create({
      name: "Education",
      slug: "education",
      description: "Education metrics",
      isActive: true,
    });
    indicator = await Indicator.create({
      name: "Gross Enrolment Ratio Sample",
      slug: "gross-enrolment-ratio-sample",
      description: "Comparable indicator definition",
      category: iCategory._id,
      unit: "%",
      dataType: "PERCENTAGE",
      sourceName: "Ministry Data",
      sourceUrl: "https://education.gov.in",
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
      RankingIndex.deleteMany({}),
      RankingEntry.deleteMany({}),
      Country.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("compares countries on matching valuation/scale basis and returns null/available:false for missing countries", async () => {
    await Country.create([
      { countryCode: "IND", name: "India", region: "South Asia" },
      { countryCode: "USA", name: "United States", region: "North America" },
    ]);

    const idx = await RankingIndex.create({
      name: "GDP Per Capita PPP 2024",
      slug: "gdp-per-capita-ppp-2024",
      seriesKey: "gdp-per-capita-ppp",
      description: "International PPP metric",
      category: rCategory._id,
      publisher: "IMF WEO",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      valuationBasis: "PPP",
      scaleBasis: "PER_CAPITA",
      unit: "international dollars",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "IMF",
      sourceUrl: "https://imf.org/weo",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await RankingEntry.create([
      {
        rankingIndex: idx._id,
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        indicatorSlug: "gdp-per-capita",
        rank: 120,
        value: 10100,
        unit: "international dollars",
        valuationBasis: "PPP",
        scaleBasis: "PER_CAPITA",
        reportingYear: 2024,
        sourceName: "IMF WEO",
        sourceUrl: "https://imf.org/ind",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        rankingIndex: idx._id,
        entityType: "COUNTRY",
        countryCode: "USA",
        countryName: "United States",
        indicatorSlug: "gdp-per-capita",
        rank: 8,
        value: 85000,
        unit: "international dollars",
        valuationBasis: "PPP",
        scaleBasis: "PER_CAPITA",
        reportingYear: 2024,
        sourceName: "IMF WEO",
        sourceUrl: "https://imf.org/usa",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      // Unverified Brazil entry must never appear
      {
        rankingIndex: idx._id,
        entityType: "COUNTRY",
        countryCode: "BRA",
        countryName: "Brazil",
        indicatorSlug: "gdp-per-capita",
        rank: 85,
        value: 20000,
        unit: "international dollars",
        valuationBasis: "PPP",
        scaleBasis: "PER_CAPITA",
        reportingYear: 2024,
        sourceName: "IMF WEO",
        sourceUrl: "https://imf.org/bra",
        verificationStatus: "PENDING",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const cmp = await request(app).get(
      "/api/v1/comparisons/countries?countries=IND,USA,BRA&indicator=gdp-per-capita&year=2024&valuationBasis=PPP&scaleBasis=PER_CAPITA"
    );
    assert.equal(cmp.status, 200);
    assert.equal(cmp.body.data.dataAvailable, true);
    const byCode = Object.fromEntries(cmp.body.data.countries.map((c) => [c.countryCode, c]));
    assert.equal(byCode.IND.available, true);
    assert.equal(byCode.IND.value, 10100);
    assert.equal(byCode.USA.available, true);
    assert.equal(byCode.BRA.available, false);
    assert.equal(byCode.BRA.value, null);

    // Sub-route /rankings/countries/IND/compare works identically
    const peerCmp = await request(app).get(
      "/api/v1/rankings/countries/IND/compare?peers=USA&indicator=gdp-per-capita&year=2024"
    );
    assert.equal(peerCmp.status, 200);
    assert.equal(peerCmp.body.data.countries.length, 2);
  });

  it("blocks mixing NOMINAL and PPP valuationBasis across editions without explicit filter", async () => {
    const idxNominal = await RankingIndex.create({
      name: "GDP Nominal 2024",
      slug: "gdp-nominal-2024",
      seriesKey: "gdp-nominal",
      description: "Nominal USD GDP",
      category: rCategory._id,
      publisher: "World Bank",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      valuationBasis: "NOMINAL",
      scaleBasis: "PER_CAPITA",
      unit: "USD",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "WB",
      sourceUrl: "https://data.worldbank.org",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const idxPpp = await RankingIndex.create({
      name: "GDP PPP 2024",
      slug: "gdp-ppp-2024",
      seriesKey: "gdp-ppp",
      description: "PPP GDP",
      category: rCategory._id,
      publisher: "World Bank",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      valuationBasis: "PPP",
      scaleBasis: "PER_CAPITA",
      unit: "USD",
      edition: "2024",
      reportingYear: 2024,
      sourceName: "WB",
      sourceUrl: "https://data.worldbank.org",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await RankingEntry.create([
      {
        rankingIndex: idxNominal._id,
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        indicatorSlug: "mixed-gdp-pc",
        value: 2700,
        unit: "USD",
        valuationBasis: "NOMINAL",
        scaleBasis: "PER_CAPITA",
        reportingYear: 2024,
        sourceName: "WB",
        sourceUrl: "https://data.worldbank.org/ind",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        rankingIndex: idxPpp._id,
        entityType: "COUNTRY",
        countryCode: "USA",
        countryName: "United States",
        indicatorSlug: "mixed-gdp-pc",
        value: 85000,
        unit: "USD",
        valuationBasis: "PPP",
        scaleBasis: "PER_CAPITA",
        reportingYear: 2024,
        sourceName: "WB",
        sourceUrl: "https://data.worldbank.org/usa",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const mixed = await request(app).get(
      "/api/v1/comparisons/countries?countries=IND,USA&indicator=mixed-gdp-pc&year=2024"
    );
    assert.equal(mixed.status, 409);
  });

  it("compares Indian states via Phase 4 engine and handles missing state observations as null", async () => {
    await IndicatorObservation.create({
      indicator: indicator._id,
      geographyLevel: "STATE",
      country: "India",
      state: "Kerala",
      stateCode: "KL",
      value: 94.2,
      unit: "%",
      reportingYear: 2023,
      periodType: "ANNUAL",
      periodLabel: "2023",
      periodStart: new Date("2023-01-01"),
      periodEnd: new Date("2023-12-31"),
      sourceName: "UDISE+",
      sourceUrl: "https://udiseplus.gov.in",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const stateCmp = await request(app).get(
      `/api/v1/comparisons/states?indicator=${indicator.slug}&states=KL,TN&year=2023&periodType=ANNUAL`
    );
    assert.equal(stateCmp.status, 200);
    const items = stateCmp.body.data.states;
    const kl = items.find((i) => i.stateCode === "KL");
    const tn = items.find((i) => i.stateCode === "TN");
    assert.equal(kl.available, true);
    assert.equal(kl.value, 94.2);
    assert.equal(tn.available, false);
    assert.equal(tn.value, null);
  });

  it("compares multiple verified published rankings without fabricating composite scores", async () => {
    const r1 = await RankingIndex.create({
      name: "Index Alpha 2024",
      slug: "index-alpha-2024",
      seriesKey: "index-alpha",
      description: "Alpha",
      category: rCategory._id,
      publisher: "Org A",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      coverage: 150,
      sourceName: "Org A",
      sourceUrl: "https://example.org/a",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const r2 = await RankingIndex.create({
      name: "Index Beta 2024",
      slug: "index-beta-2024",
      seriesKey: "index-beta",
      description: "Beta",
      category: rCategory._id,
      publisher: "Org B",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      edition: "2024",
      reportingYear: 2024,
      coverage: 180,
      sourceName: "Org B",
      sourceUrl: "https://example.org/b",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    await RankingEntry.create({
      rankingIndex: r1._id,
      entityType: "COUNTRY",
      countryCode: "IND",
      countryName: "India",
      rank: 40,
      sourceName: "Org A",
      sourceUrl: "https://example.org/a/ind",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    const res = await request(app).get(
      `/api/v1/comparisons/rankings?rankingSlugs=${r1.slug},${r2.slug}&country=IND`
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.data.items.length, 2);
    assert.equal(res.body.data.items[0].entityEntry.rank, 40);
    assert.equal(res.body.data.items[1].entityEntry, null);

    const tooFew = await request(app).get(`/api/v1/comparisons/rankings?rankingSlugs=${r1.slug}`);
    assert.equal(tooFew.status, 400);
  });

  it("blocks mixing reportingPeriod or rankingType in country comparison, treats null value as unavailable, and validates codes", async () => {
    const idxQ1 = await RankingIndex.create({
      name: "Quarterly Index Q1 2024",
      slug: "q1-2024",
      seriesKey: "q-series",
      description: "Q1 data",
      category: rCategory._id,
      publisher: "Org Q",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      unit: "index",
      edition: "Q1-2024",
      reportingYear: 2024,
      sourceName: "Org Q",
      sourceUrl: "https://example.org/q1",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const idxQ2 = await RankingIndex.create({
      name: "Quarterly Index Q2 2024",
      slug: "q2-2024",
      seriesKey: "q-series",
      description: "Q2 data",
      category: rCategory._id,
      publisher: "Org Q",
      geographicScope: "GLOBAL",
      rankingType: "OFFICIAL_PUBLISHED",
      unit: "index",
      edition: "Q2-2024",
      reportingYear: 2024,
      sourceName: "Org Q",
      sourceUrl: "https://example.org/q2",
      status: "PUBLISHED",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });

    await RankingEntry.create([
      {
        rankingIndex: idxQ1._id,
        entityType: "COUNTRY",
        countryCode: "IND",
        countryName: "India",
        indicatorSlug: "q-metric",
        value: 55,
        unit: "index",
        reportingPeriod: "Q1 2024",
        reportingYear: 2024,
        sourceName: "Org Q",
        sourceUrl: "https://example.org/q1/ind",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
      {
        rankingIndex: idxQ2._id,
        entityType: "COUNTRY",
        countryCode: "USA",
        countryName: "United States",
        indicatorSlug: "q-metric",
        value: 62,
        unit: "index",
        reportingPeriod: "Q2 2024",
        reportingYear: 2024,
        sourceName: "Org Q",
        sourceUrl: "https://example.org/q2/usa",
        verificationStatus: "VERIFIED",
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    ]);

    const mixedPeriods = await request(app).get(
      "/api/v1/comparisons/countries?countries=IND,USA&indicator=q-metric&year=2024"
    );
    assert.equal(mixedPeriods.status, 409);

    // Null measured value returns available: false while retaining officialRankingPosition
    await RankingEntry.create({
      rankingIndex: idxQ1._id,
      entityType: "COUNTRY",
      countryCode: "JPN",
      countryName: "Japan",
      indicatorSlug: "q-metric-null",
      rank: 3,
      value: null,
      unit: "index",
      reportingPeriod: "Q1 2024",
      reportingYear: 2024,
      sourceName: "Org Q",
      sourceUrl: "https://example.org/q1/jpn",
      verificationStatus: "VERIFIED",
      createdBy: adminUser._id,
      updatedBy: adminUser._id,
    });
    const nullValRes = await request(app).get(
      "/api/v1/comparisons/countries?countries=IND,JPN&indicator=q-metric-null&year=2024"
    );
    assert.equal(nullValRes.status, 200);
    const jpn = nullValRes.body.data.countries.find((c) => c.countryCode === "JPN");
    assert.equal(jpn.available, false);
    assert.equal(jpn.value, null);
    assert.equal(jpn.officialRankingPosition, 3);

    const badCountry = await request(app).get("/api/v1/rankings/countries/IN");
    assert.equal(badCountry.status, 400);
    const badState = await request(app).get(
      `/api/v1/comparisons/states?indicator=${indicator.slug}&states=KL,ZZ`
    );
    assert.equal(badState.status, 400);
  });
});

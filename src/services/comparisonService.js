import Country from "../models/Country.js";
import Indicator from "../models/Indicator.js";
import RankingEntry from "../models/RankingEntry.js";
import RankingIndex from "../models/RankingIndex.js";
import { ApiError } from "../utils/apiResponse.js";
import { getPublicRankingBySlug } from "./rankingService.js";
import { compareStates as compareStatesPhase4 } from "./stateComparisonService.js";

const PUBLIC_PROJECTION = "-createdBy -updatedBy -verifiedBy -__v";

export async function compareCountries({ countries, indicator, year, valuationBasis, scaleBasis }) {
  const countryCodes = String(countries)
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const indicatorSlug = String(indicator).trim().toLowerCase();

  const [countryMeta, indicatorDef, verifiedIndexes] = await Promise.all([
    Country.find({ countryCode: { $in: countryCodes }, isActive: true })
      .select("countryCode name officialName region capital")
      .lean(),
    Indicator.findOne({ slug: indicatorSlug, isActive: true })
      .select("name slug unit dataType methodology description")
      .lean(),
    RankingIndex.find({ isActive: true, status: "PUBLISHED", verificationStatus: "VERIFIED" })
      .select("_id name slug publisher edition reportingYear unit valuationBasis scaleBasis methodologyUrl rankingType")
      .lean(),
  ]);

  if (verifiedIndexes.length === 0) {
    return {
      indicator: indicatorDef || { slug: indicatorSlug },
      dataAvailable: false,
      reportingYear: year ? Number.parseInt(year, 10) : null,
      countries: countryCodes.map((code) => ({
        countryCode: code,
        available: false,
        value: null,
        rank: null,
        reason: "No verified published dataset available for this indicator",
      })),
    };
  }

  const indexMap = new Map(verifiedIndexes.map((idx) => [String(idx._id), idx]));
  const filter = {
    rankingIndex: { $in: verifiedIndexes.map((idx) => idx._id) },
    entityType: "COUNTRY",
    countryCode: { $in: countryCodes },
    indicatorSlug,
    isActive: true,
    verificationStatus: "VERIFIED",
  };
  if (year) filter.reportingYear = Number.parseInt(year, 10);
  if (valuationBasis) filter.valuationBasis = valuationBasis;
  if (scaleBasis) filter.scaleBasis = scaleBasis;

  const entries = await RankingEntry.find(filter)
    .select(PUBLIC_PROJECTION)
    .populate({ path: "dataSource", select: "name organization website sourceType" })
    .sort({ reportingYear: -1 })
    .lean();

  if (entries.length === 0) {
    return {
      indicator: indicatorDef || { slug: indicatorSlug },
      dataAvailable: false,
      reportingYear: year ? Number.parseInt(year, 10) : null,
      countries: countryCodes.map((code) => ({
        countryCode: code,
        available: false,
        value: null,
        rank: null,
        reason: "No verified data available for the requested countries and indicator",
      })),
    };
  }

  const targetYear = year ? Number.parseInt(year, 10) : entries[0].reportingYear;
  const yearEntries = entries.filter((e) => e.reportingYear === targetYear);

  // Guard against mixing incompatible units, nominal vs PPP, or per-capita vs total
  const units = new Set(yearEntries.map((e) => e.unit || indexMap.get(String(e.rankingIndex))?.unit).filter(Boolean));
  const valBases = new Set(
    yearEntries.map((e) => e.valuationBasis || indexMap.get(String(e.rankingIndex))?.valuationBasis || "NONE")
  );
  const scaleBases = new Set(
    yearEntries.map((e) => e.scaleBasis || indexMap.get(String(e.rankingIndex))?.scaleBasis || "NONE")
  );

  const periods = new Set(yearEntries.map((e) => e.reportingPeriod).filter(Boolean));
  const rankingTypes = new Set(
    yearEntries.map((e) => indexMap.get(String(e.rankingIndex))?.rankingType).filter(Boolean)
  );

  if (units.size > 1 || valBases.size > 1 || scaleBases.size > 1 || periods.size > 1 || rankingTypes.size > 1) {
    throw new ApiError(
      409,
      "Incompatible units, valuationBasis (e.g. NOMINAL vs PPP), scaleBasis (e.g. PER_CAPITA vs TOTAL), reportingPeriod, or rankingType cannot be mixed; specify exact basis filters"
    );
  }

  const metaByCode = new Map(countryMeta.map((c) => [c.countryCode, c]));
  const entryByCode = new Map();
  for (const e of yearEntries) {
    if (!entryByCode.has(e.countryCode)) entryByCode.set(e.countryCode, e);
  }

  const comparison = countryCodes.map((code) => {
    const e = entryByCode.get(code);
    const countryDoc = metaByCode.get(code);
    if (!e) {
      return {
        countryCode: code,
        countryName: countryDoc?.name || "",
        available: false,
        value: null,
        rank: null,
        reason: "No verified data available for this reporting period",
      };
    }
    const idx = indexMap.get(String(e.rankingIndex));
    const hasValue = typeof e.value === "number" && Number.isFinite(e.value);
    return {
      countryCode: e.countryCode,
      countryName: e.countryName || countryDoc?.name || "",
      available: hasValue,
      value: hasValue ? e.value : null,
      unit: e.unit || idx?.unit || "",
      valuationBasis: e.valuationBasis || idx?.valuationBasis || "NONE",
      scaleBasis: e.scaleBasis || idx?.scaleBasis || "NONE",
      reportingPeriod: e.reportingPeriod || "",
      reportingYear: e.reportingYear,
      rankingType: idx?.rankingType || null,
      officialRankingPosition:
        idx?.rankingType === "OFFICIAL_PUBLISHED" && typeof e.rank === "number" ? e.rank : null,
      derivedRankingPosition:
        idx?.rankingType === "INDICATOR_DERIVED" && typeof e.rank === "number" ? e.rank : null,
      score: e.score ?? null,
      rankingSource: idx ? { name: idx.name, publisher: idx.publisher, edition: idx.edition } : null,
      sourceName: e.sourceName,
      sourceUrl: e.sourceUrl,
      verificationStatus: e.verificationStatus,
      ...(hasValue ? {} : { reason: "Verified numeric value is unavailable for this country" }),
    };
  });

  return {
    indicator: indicatorDef || { slug: indicatorSlug },
    dataAvailable: comparison.some((c) => c.available),
    reportingYear: targetYear,
    unit: [...units][0] || "",
    valuationBasis: [...valBases][0] || "NONE",
    scaleBasis: [...scaleBases][0] || "NONE",
    comparisonNotice:
      "Direct value comparison of verified country records. Official publisher ranking positions are shown separately from measured values, and currency conversion is never assumed.",
    countries: comparison,
  };
}

export async function compareStatesEngine(query) {
  return compareStatesPhase4(query);
}

export async function compareRankings(query = {}) {
  const { rankingSlugs, country, state } = query;
  if (!rankingSlugs || typeof rankingSlugs !== "string") {
    throw new ApiError(400, "rankingSlugs query parameter is required (comma-separated slugs)");
  }
  const slugs = [
    ...new Set(
      rankingSlugs
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
  if (slugs.length < 2 || slugs.length > 6) {
    throw new ApiError(400, "Specify between 2 and 6 unique rankingSlugs");
  }

  const rankings = await Promise.all(slugs.map((s) => getPublicRankingBySlug(s)));
  const entityFilter = {};
  if (country) {
    entityFilter.entityType = "COUNTRY";
    entityFilter.countryCode = country.trim().toUpperCase();
  } else if (state) {
    entityFilter.entityType = "STATE";
    entityFilter.stateCode = state.trim().toUpperCase();
  }

  const items = await Promise.all(
    rankings.map(async ({ ranking }) => {
      let entry = null;
      if (Object.keys(entityFilter).length > 0) {
        entry = await RankingEntry.findOne({
          rankingIndex: ranking._id,
          isActive: true,
          verificationStatus: "VERIFIED",
          ...entityFilter,
        })
          .select(PUBLIC_PROJECTION)
          .lean();
      }
      return {
        ranking: {
          name: ranking.name,
          slug: ranking.slug,
          publisher: ranking.publisher,
          rankingType: ranking.rankingType,
          edition: ranking.edition,
          reportingYear: ranking.reportingYear,
          coverage: ranking.coverage ?? null,
          sourceUrl: ranking.sourceUrl,
          methodologyUrl: ranking.methodologyUrl,
        },
        entityEntry: entry,
      };
    })
  );

  return {
    entityFilter: Object.keys(entityFilter).length > 0 ? entityFilter : null,
    items,
  };
}

export async function compareIndicators(query = {}) {
  if (query.states) return compareStatesPhase4(query);
  if (query.countries) return compareCountries(query);
  throw new ApiError(400, "Specify either 'countries' or 'states' along with 'indicator'");
}

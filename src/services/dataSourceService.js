import Constituency from "../models/Constituency.js";
import ConstitutionProvision from "../models/ConstitutionProvision.js";
import DataSource, { DEFAULT_DATA_SOURCES } from "../models/DataSource.js";
import EducationalInstitution from "../models/EducationalInstitution.js";
import EducationInitiative from "../models/EducationInitiative.js";
import Election from "../models/Election.js";
import ElectionResult from "../models/ElectionResult.js";
import EnvironmentInitiative from "../models/EnvironmentInitiative.js";
import FactCheck from "../models/FactCheck.js";
import GeographicRegion from "../models/GeographicRegion.js";
import GovernmentPolicy from "../models/GovernmentPolicy.js";
import HealthcareInitiative from "../models/HealthcareInitiative.js";
import HealthcareInstitution from "../models/HealthcareInstitution.js";
import HistoricalEvent from "../models/HistoricalEvent.js";
import IndicatorCategory, { DEFAULT_INDICATOR_CATEGORIES } from "../models/IndicatorCategory.js";
import IndicatorObservation from "../models/IndicatorObservation.js";
import Institution from "../models/Institution.js";
import KnowledgeArticle from "../models/KnowledgeArticle.js";
import ManifestoPromise from "../models/ManifestoPromise.js";
import MapLayer from "../models/MapLayer.js";
import ParliamentaryRecord from "../models/ParliamentaryRecord.js";
import PartyManifesto from "../models/PartyManifesto.js";
import PoliticalParty from "../models/PoliticalParty.js";
import PoliticianProfile from "../models/PoliticianProfile.js";
import PromiseEvidence from "../models/PromiseEvidence.js";
import RankingEntry from "../models/RankingEntry.js";
import RankingIndex from "../models/RankingIndex.js";
import TechnologyInitiative from "../models/TechnologyInitiative.js";
import TechnologyOrganization from "../models/TechnologyOrganization.js";
import TradeRecord from "../models/TradeRecord.js";
import { ApiError } from "../utils/apiResponse.js";

export async function seedIndicatorCategories() {
  const ops = DEFAULT_INDICATOR_CATEGORIES.map((category) => ({
    updateOne: {
      filter: { slug: category.slug },
      update: { $setOnInsert: { ...category, isActive: true } },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await IndicatorCategory.bulkWrite(ops);
  }
  return IndicatorCategory.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function seedDataSources() {
  const ops = DEFAULT_DATA_SOURCES.map((source) => ({
    updateOne: {
      filter: { name: source.name, organization: source.organization },
      update: { $setOnInsert: { ...source, isActive: true } },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await DataSource.bulkWrite(ops);
  }
  return DataSource.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function createDataSource(payload, adminUserId) {
  const name = payload.name.trim();
  const organization = payload.organization.trim();

  const existing = await DataSource.findOne({ name, organization }).lean();
  if (existing) {
    throw new ApiError(409, "Data source already exists for this organization");
  }

  return DataSource.create({
    name,
    organization,
    description: typeof payload.description === "string" ? payload.description.trim() : "",
    website: payload.website.trim(),
    sourceType: payload.sourceType || "GOVERNMENT",
    country: typeof payload.country === "string" && payload.country.trim() ? payload.country.trim() : "India",
    isActive: typeof payload.isActive === "boolean" ? payload.isActive : true,
    reliabilityNotes:
      typeof payload.reliabilityNotes === "string" ? payload.reliabilityNotes.trim() : "",
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });
}

export async function listDataSources(query = {}) {
  const filter = {};
  if (query.sourceType) filter.sourceType = query.sourceType;
  if (query.isActive === "true") filter.isActive = true;
  if (query.isActive === "false") filter.isActive = false;

  return DataSource.find(filter).sort({ name: 1 }).select("-__v").lean();
}

export async function updateDataSource(id, payload, adminUserId) {
  const source = await DataSource.findById(id);
  if (!source) {
    throw new ApiError(404, "Data source not found");
  }

  const allowed = [
    "name",
    "organization",
    "description",
    "website",
    "sourceType",
    "country",
    "isActive",
    "reliabilityNotes",
  ];
  for (const key of allowed) {
    if (payload[key] !== undefined) {
      source[key] = typeof payload[key] === "string" ? payload[key].trim() : payload[key];
    }
  }
  source.updatedBy = adminUserId;
  await source.save();

  return source.toObject();
}

export async function deleteDataSource(id) {
  const source = await DataSource.findById(id).lean();
  if (!source) {
    throw new ApiError(404, "Data source not found");
  }

  const inUseObs = await IndicatorObservation.exists({
    $or: [
      { dataSource: id },
      { sourceName: source.name, sourceOrganization: source.organization },
    ],
  });
  if (inUseObs) {
    throw new ApiError(409, "Cannot delete data source referenced by indicator observations");
  }

  const [
    inUseTrade,
    inUseTechOrg,
    inUseTechInit,
    inUseEduInst,
    inUseEduInit,
    inUseHealthInst,
    inUseHealthInit,
    inUseEnvInit,
    inUseParty,
    inUsePolitician,
    inUseConstituency,
    inUseElection,
    inUseResult,
    inUseParliament,
    inUsePolicy,
    inUseManifesto,
    inUsePromise,
    inUseEvidence,
    inUseFactCheck,
    inUseRankingIndex,
    inUseRankingEntry,
    inUseKnowledge,
    inUseConstitution,
    inUseHistory,
    inUseInstitution,
    inUseRegion,
    inUseMapLayer,
  ] = await Promise.all([
    TradeRecord.exists({ dataSource: id }),
    TechnologyOrganization.exists({ dataSource: id }),
    TechnologyInitiative.exists({ dataSource: id }),
    EducationalInstitution.exists({ dataSource: id }),
    EducationInitiative.exists({ dataSource: id }),
    HealthcareInstitution.exists({ dataSource: id }),
    HealthcareInitiative.exists({ dataSource: id }),
    EnvironmentInitiative.exists({ dataSource: id }),
    PoliticalParty.exists({ dataSource: id }),
    PoliticianProfile.exists({ dataSource: id }),
    Constituency.exists({ dataSource: id }),
    Election.exists({ dataSource: id }),
    ElectionResult.exists({ dataSource: id }),
    ParliamentaryRecord.exists({ dataSource: id }),
    GovernmentPolicy.exists({ dataSource: id }),
    PartyManifesto.exists({ dataSource: id }),
    ManifestoPromise.exists({ dataSource: id }),
    PromiseEvidence.exists({ dataSource: id }),
    FactCheck.exists({ dataSource: id }),
    RankingIndex.exists({ dataSource: id }),
    RankingEntry.exists({ dataSource: id }),
    KnowledgeArticle.exists({ dataSources: id }),
    ConstitutionProvision.exists({ dataSources: id }),
    HistoricalEvent.exists({ dataSources: id }),
    Institution.exists({ dataSources: id }),
    GeographicRegion.exists({ dataSources: id }),
    MapLayer.exists({ dataSource: id }),
  ]);
  if (
    inUseTrade ||
    inUseTechOrg ||
    inUseTechInit ||
    inUseEduInst ||
    inUseEduInit ||
    inUseHealthInst ||
    inUseHealthInit ||
    inUseEnvInit ||
    inUseParty ||
    inUsePolitician ||
    inUseConstituency ||
    inUseElection ||
    inUseResult ||
    inUseParliament ||
    inUsePolicy ||
    inUseManifesto ||
    inUsePromise ||
    inUseEvidence ||
    inUseFactCheck ||
    inUseRankingIndex ||
    inUseRankingEntry ||
    inUseKnowledge ||
    inUseConstitution ||
    inUseHistory ||
    inUseInstitution ||
    inUseRegion ||
    inUseMapLayer
  ) {
    throw new ApiError(409, "Cannot delete data source referenced by domain records");
  }

  const deleted = await DataSource.findByIdAndDelete(id);
  if (!deleted) {
    throw new ApiError(404, "Data source not found");
  }
  return { deleted: true };
}

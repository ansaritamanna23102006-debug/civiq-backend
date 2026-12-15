import {
  getConstitutionArticle,
  getConstitutionArticleHistory,
  getConstitutionOverview,
  getConstitutionPart,
  getConstitutionSchedule,
  getFeaturedKnowledge,
  getHistoricalEventBySlug,
  getHistoryOverview,
  getHistoryTimeline,
  getPublicArticleBySlug,
  getPublicArticleRelated,
  getPublicInstitutionBySlug,
  getPublicInstitutionRelated,
  getPublicKnowledgeCategoryBySlug,
  getPublicKnowledgeOverview,
  getGlossaryTerms,
  listConstitutionAmendments,
  listConstitutionArticles,
  listConstitutionParts,
  listConstitutionSchedules,
  listHistoricalEvents,
  listHistoricalPeriods,
  listPublicArticles,
  listPublicInstitutions,
  listInstitutionCategories,
  listPublicKnowledgeCategories,
  searchConstitution,
} from "../services/knowledgeService.js";
import {
  compareMapRegions,
  getMapOverview,
  getPublicDistrictByCode,
  getPublicMapLayerBySlug,
  getPublicRegionByCode,
  getPublicStateByCode,
  getPublicStateDistricts,
  getRegionIndicators,
  getRegionKnowledge,
  getRegionNews,
  getRegionRankings,
  listPublicMapLayers,
  listPublicRegions,
  listPublicStatesAndUTs,
} from "../services/mapService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

// Knowledge Hub
export const getKnowledgeOverviewCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await getPublicKnowledgeOverview(), "Knowledge hub overview fetched", 200)
);
export const listKnowledgeCategoriesCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listPublicKnowledgeCategories(), "Knowledge categories fetched", 200)
);
export const getKnowledgeCategoryBySlugCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicKnowledgeCategoryBySlug(req.params.slug), "Knowledge category fetched", 200)
);
export const listArticlesCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicArticles(req.query), "Knowledge articles fetched", 200)
);
export const getArticleDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicArticleBySlug(req.params.slug), "Knowledge article fetched", 200)
);
export const getArticleRelatedCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicArticleRelated(req.params.slug), "Related knowledge content fetched", 200)
);
export const searchKnowledgeCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicArticles(req.query), "Knowledge search results fetched", 200)
);
export const getFeaturedKnowledgeCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await getFeaturedKnowledge(), "Featured knowledge articles fetched", 200)
);
export const getGlossaryCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getGlossaryTerms(req.query), "Glossary terms fetched", 200)
);

// Constitution
export const getConstitutionOverviewCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await getConstitutionOverview(), "Constitution overview fetched", 200)
);
export const listConstitutionPartsCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listConstitutionParts(), "Constitution parts fetched", 200)
);
export const getConstitutionPartCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getConstitutionPart(req.params.partNumber), "Constitution part fetched", 200)
);
export const listConstitutionArticlesCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listConstitutionArticles(req.query), "Constitution articles fetched", 200)
);
export const getConstitutionArticleCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getConstitutionArticle(req.params.articleNumber), "Constitution article fetched", 200)
);
export const getConstitutionArticleHistoryCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getConstitutionArticleHistory(req.params.articleNumber), "Constitution article history fetched", 200)
);
export const listConstitutionSchedulesCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listConstitutionSchedules(), "Constitution schedules fetched", 200)
);
export const getConstitutionScheduleCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getConstitutionSchedule(req.params.scheduleNumber), "Constitution schedule fetched", 200)
);
export const listConstitutionAmendmentsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listConstitutionAmendments(req.query), "Constitution amendments fetched", 200)
);
export const searchConstitutionCtrl = wrap(async (req, res) =>
  sendSuccess(res, await searchConstitution(req.query), "Constitution search results fetched", 200)
);

// History
export const getHistoryOverviewCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await getHistoryOverview(), "History overview fetched", 200)
);
export const getHistoryTimelineCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getHistoryTimeline(req.query), "Historical timeline fetched", 200)
);
export const listHistoryEventsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listHistoricalEvents(req.query), "Historical events fetched", 200)
);
export const getHistoryEventDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getHistoricalEventBySlug(req.params.slug), "Historical event fetched", 200)
);
export const listHistoryPeriodsCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listHistoricalPeriods(), "Historical periods fetched", 200)
);
export const searchHistoryCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listHistoricalEvents(req.query), "Historical search results fetched", 200)
);

// Institutions
export const listInstitutionsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicInstitutions(req.query), "Institutions fetched", 200)
);
export const listInstitutionCategoriesCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listInstitutionCategories(), "Institution categories fetched", 200)
);
export const getInstitutionDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicInstitutionBySlug(req.params.slug), "Institution profile fetched", 200)
);
export const getInstitutionRelatedCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicInstitutionRelated(req.params.slug), "Related institution content fetched", 200)
);

// India Map
export const getMapOverviewCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await getMapOverview(), "India map overview fetched", 200)
);
export const listMapLayersCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicMapLayers(req.query), "Map layers fetched", 200)
);
export const getMapLayerDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicMapLayerBySlug(req.params.slug), "Map layer fetched", 200)
);
export const listMapRegionsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicRegions(req.query), "Geographic regions fetched", 200)
);
export const getMapRegionDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicRegionByCode(req.params.code), "Geographic region fetched", 200)
);
export const listMapStatesCtrl = wrap(async (_req, res) =>
  sendSuccess(res, await listPublicStatesAndUTs(), "States and UTs fetched", 200)
);
export const getMapStateDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicStateByCode(req.params.stateCode), "State or UT fetched", 200)
);
export const getMapStateDistrictsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicStateDistricts(req.params.stateCode, req.query), "State districts fetched", 200)
);
export const getMapDistrictDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicDistrictByCode(req.params.districtCode), "District fetched", 200)
);
export const getRegionIndicatorsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getRegionIndicators(req.params.code, req.query), "Region indicators fetched", 200)
);
export const getRegionRankingsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getRegionRankings(req.params.code, req.query), "Region rankings fetched", 200)
);
export const getRegionNewsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getRegionNews(req.params.code, req.query), "Region news fetched", 200)
);
export const getRegionKnowledgeCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getRegionKnowledge(req.params.code, req.query), "Region knowledge fetched", 200)
);
export const compareMapRegionsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await compareMapRegions(req.query), "Geographic comparison generated", 200)
);

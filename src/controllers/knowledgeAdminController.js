import {
  archiveKnowledgeArticle,
  createConstitutionProvision,
  createHistoricalEvent,
  createInstitution,
  createKnowledgeArticle,
  createKnowledgeCategory,
  deleteKnowledgeCategory,
  listAdminArticles,
  listAdminConstitution,
  listAdminHistoricalEvents,
  listAdminInstitutions,
  listAdminKnowledgeCategories,
  publishConstitutionProvision,
  publishHistoricalEvent,
  publishInstitution,
  publishKnowledgeArticle,
  updateConstitutionProvision,
  updateHistoricalEvent,
  updateInstitution,
  updateKnowledgeArticle,
  updateKnowledgeCategory,
  verifyConstitutionProvision,
  verifyHistoricalEvent,
  verifyInstitution,
  verifyKnowledgeArticle,
} from "../services/knowledgeAdminService.js";
import {
  archiveGeographicRegion,
  createGeographicRegion,
  createMapLayer,
  deleteMapLayer,
  listAdminMapLayers,
  listAdminRegions,
  publishMapLayer,
  updateGeographicRegion,
  updateMapLayer,
  verifyGeographicRegion,
  verifyMapLayer,
} from "../services/mapAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

// Knowledge Categories & Articles
export const listKnowledgeCategoriesAdmin = wrap(async (_req, res) =>
  sendSuccess(res, await listAdminKnowledgeCategories(), "Admin knowledge categories fetched", 200)
);
export const createKnowledgeCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(res, { category: await createKnowledgeCategory(req.body, req.user.id) }, "Knowledge category created", 201)
);
export const updateKnowledgeCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(res, { category: await updateKnowledgeCategory(req.params.id, req.body, req.user.id) }, "Knowledge category updated", 200)
);
export const deleteKnowledgeCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteKnowledgeCategory(req.params.id), "Knowledge category deleted", 200)
);

export const listArticlesAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminArticles(req.query), "Admin knowledge articles fetched", 200)
);
export const createArticleAdmin = wrap(async (req, res) =>
  sendSuccess(res, { article: await createKnowledgeArticle(req.body, req.user.id) }, "Knowledge article created", 201)
);
export const updateArticleAdmin = wrap(async (req, res) =>
  sendSuccess(res, { article: await updateKnowledgeArticle(req.params.id, req.body, req.user.id) }, "Knowledge article updated", 200)
);
export const verifyArticleAdmin = wrap(async (req, res) =>
  sendSuccess(res, { article: await verifyKnowledgeArticle(req.params.id, req.body.verificationStatus, req.user.id) }, "Knowledge article verification updated", 200)
);
export const publishArticleAdmin = wrap(async (req, res) =>
  sendSuccess(res, { article: await publishKnowledgeArticle(req.params.id, req.user.id) }, "Knowledge article published", 200)
);
export const archiveArticleAdmin = wrap(async (req, res) =>
  sendSuccess(res, { article: await archiveKnowledgeArticle(req.params.id, req.user.id) }, "Knowledge article archived", 200)
);

// Constitution
export const listConstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminConstitution(req.query), "Admin constitution provisions fetched", 200)
);
export const createConstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { provision: await createConstitutionProvision(req.body, req.user.id) }, "Constitution provision created", 201)
);
export const updateConstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { provision: await updateConstitutionProvision(req.params.id, req.body, req.user.id) }, "Constitution provision updated", 200)
);
export const verifyConstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { provision: await verifyConstitutionProvision(req.params.id, req.body.verificationStatus, req.user.id) }, "Constitution provision verification updated", 200)
);
export const publishConstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { provision: await publishConstitutionProvision(req.params.id, req.user.id) }, "Constitution provision published", 200)
);

// Historical Events
export const listHistoricalEventsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminHistoricalEvents(req.query), "Admin historical events fetched", 200)
);
export const createHistoricalEventAdmin = wrap(async (req, res) =>
  sendSuccess(res, { event: await createHistoricalEvent(req.body, req.user.id) }, "Historical event created", 201)
);
export const updateHistoricalEventAdmin = wrap(async (req, res) =>
  sendSuccess(res, { event: await updateHistoricalEvent(req.params.id, req.body, req.user.id) }, "Historical event updated", 200)
);
export const verifyHistoricalEventAdmin = wrap(async (req, res) =>
  sendSuccess(res, { event: await verifyHistoricalEvent(req.params.id, req.body.verificationStatus, req.user.id) }, "Historical event verification updated", 200)
);
export const publishHistoricalEventAdmin = wrap(async (req, res) =>
  sendSuccess(res, { event: await publishHistoricalEvent(req.params.id, req.user.id) }, "Historical event published", 200)
);

// Institutions
export const listInstitutionsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminInstitutions(req.query), "Admin institutions fetched", 200)
);
export const createInstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { institution: await createInstitution(req.body, req.user.id) }, "Institution created", 201)
);
export const updateInstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { institution: await updateInstitution(req.params.id, req.body, req.user.id) }, "Institution updated", 200)
);
export const verifyInstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { institution: await verifyInstitution(req.params.id, req.body.verificationStatus, req.user.id) }, "Institution verification updated", 200)
);
export const publishInstitutionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { institution: await publishInstitution(req.params.id, req.user.id) }, "Institution published", 200)
);

// India Map Admin
export const listRegionsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminRegions(req.query), "Admin regions fetched", 200)
);
export const createRegionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { region: await createGeographicRegion(req.body, req.user.id) }, "Geographic region created", 201)
);
export const updateRegionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { region: await updateGeographicRegion(req.params.id, req.body, req.user.id) }, "Geographic region updated", 200)
);
export const verifyRegionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { region: await verifyGeographicRegion(req.params.id, req.body.verificationStatus, req.user.id) }, "Geographic region verification updated", 200)
);
export const archiveRegionAdmin = wrap(async (req, res) =>
  sendSuccess(res, { region: await archiveGeographicRegion(req.params.id, req.user.id) }, "Geographic region archived", 200)
);

export const listMapLayersAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminMapLayers(req.query), "Admin map layers fetched", 200)
);
export const createMapLayerAdmin = wrap(async (req, res) =>
  sendSuccess(res, { layer: await createMapLayer(req.body, req.user.id) }, "Map layer created", 201)
);
export const updateMapLayerAdmin = wrap(async (req, res) =>
  sendSuccess(res, { layer: await updateMapLayer(req.params.id, req.body, req.user.id) }, "Map layer updated", 200)
);
export const verifyMapLayerAdmin = wrap(async (req, res) =>
  sendSuccess(res, { layer: await verifyMapLayer(req.params.id, req.body.verificationStatus, req.user.id) }, "Map layer verification updated", 200)
);
export const publishMapLayerAdmin = wrap(async (req, res) =>
  sendSuccess(res, { layer: await publishMapLayer(req.params.id, req.user.id) }, "Map layer published", 200)
);
export const deleteMapLayerAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteMapLayer(req.params.id), "Map layer deleted", 200)
);

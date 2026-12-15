import { Router } from "express";
import {
  archiveArticleAdmin,
  archiveRegionAdmin,
  createArticleAdmin,
  createConstitutionAdmin,
  createHistoricalEventAdmin,
  createInstitutionAdmin,
  createKnowledgeCategoryAdmin,
  createMapLayerAdmin,
  createRegionAdmin,
  deleteKnowledgeCategoryAdmin,
  deleteMapLayerAdmin,
  listArticlesAdmin,
  listConstitutionAdmin,
  listHistoricalEventsAdmin,
  listInstitutionsAdmin,
  listKnowledgeCategoriesAdmin,
  listMapLayersAdmin,
  listRegionsAdmin,
  publishArticleAdmin,
  publishConstitutionAdmin,
  publishHistoricalEventAdmin,
  publishInstitutionAdmin,
  publishMapLayerAdmin,
  updateArticleAdmin,
  updateConstitutionAdmin,
  updateHistoricalEventAdmin,
  updateInstitutionAdmin,
  updateKnowledgeCategoryAdmin,
  updateMapLayerAdmin,
  updateRegionAdmin,
  verifyArticleAdmin,
  verifyConstitutionAdmin,
  verifyHistoricalEventAdmin,
  verifyInstitutionAdmin,
  verifyMapLayerAdmin,
  verifyRegionAdmin,
} from "../controllers/knowledgeAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateConstitutionBody,
  validateHistoricalEventBody,
  validateInstitutionBody,
  validateKnowledgeArticleBody,
  validateKnowledgeCategoryBody,
  validateKnowledgeQuery,
  validateMapLayerBody,
  validateObjectIdParam,
  validateRegionBody,
  validateVerificationStatusBody,
} from "../validators/knowledgeValidator.js";

const guard = [authMiddleware, roleMiddleware(USER_ROLES.ADMIN)];

export const knowledgeAdminRouter = Router();
knowledgeAdminRouter.use(...guard);
knowledgeAdminRouter.get("/categories", listKnowledgeCategoriesAdmin);
knowledgeAdminRouter.post("/categories", validateKnowledgeCategoryBody({ isCreate: true }), createKnowledgeCategoryAdmin);
knowledgeAdminRouter.patch("/categories/:id", validateObjectIdParam("id"), validateKnowledgeCategoryBody({ isCreate: false }), updateKnowledgeCategoryAdmin);
knowledgeAdminRouter.delete("/categories/:id", validateObjectIdParam("id"), deleteKnowledgeCategoryAdmin);
knowledgeAdminRouter.get("/articles", validateKnowledgeQuery, listArticlesAdmin);
knowledgeAdminRouter.post("/articles", validateKnowledgeArticleBody({ isCreate: true }), createArticleAdmin);
knowledgeAdminRouter.patch("/articles/:id", validateObjectIdParam("id"), validateKnowledgeArticleBody({ isCreate: false }), updateArticleAdmin);
knowledgeAdminRouter.post("/articles/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyArticleAdmin);
knowledgeAdminRouter.post("/articles/:id/publish", validateObjectIdParam("id"), publishArticleAdmin);
knowledgeAdminRouter.post("/articles/:id/archive", validateObjectIdParam("id"), archiveArticleAdmin);

export const constitutionAdminRouter = Router();
constitutionAdminRouter.use(...guard);
constitutionAdminRouter.get("/", validateKnowledgeQuery, listConstitutionAdmin);
constitutionAdminRouter.post("/", validateConstitutionBody({ isCreate: true }), createConstitutionAdmin);
constitutionAdminRouter.patch("/:id", validateObjectIdParam("id"), validateConstitutionBody({ isCreate: false }), updateConstitutionAdmin);
constitutionAdminRouter.post("/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyConstitutionAdmin);
constitutionAdminRouter.post("/:id/publish", validateObjectIdParam("id"), publishConstitutionAdmin);

export const historyAdminRouter = Router();
historyAdminRouter.use(...guard);
historyAdminRouter.get("/events", validateKnowledgeQuery, listHistoricalEventsAdmin);
historyAdminRouter.post("/events", validateHistoricalEventBody({ isCreate: true }), createHistoricalEventAdmin);
historyAdminRouter.patch("/events/:id", validateObjectIdParam("id"), validateHistoricalEventBody({ isCreate: false }), updateHistoricalEventAdmin);
historyAdminRouter.post("/events/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyHistoricalEventAdmin);
historyAdminRouter.post("/events/:id/publish", validateObjectIdParam("id"), publishHistoricalEventAdmin);

export const institutionAdminRouter = Router();
institutionAdminRouter.use(...guard);
institutionAdminRouter.get("/", validateKnowledgeQuery, listInstitutionsAdmin);
institutionAdminRouter.post("/", validateInstitutionBody({ isCreate: true }), createInstitutionAdmin);
institutionAdminRouter.patch("/:id", validateObjectIdParam("id"), validateInstitutionBody({ isCreate: false }), updateInstitutionAdmin);
institutionAdminRouter.post("/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyInstitutionAdmin);
institutionAdminRouter.post("/:id/publish", validateObjectIdParam("id"), publishInstitutionAdmin);

export const mapAdminRouter = Router();
mapAdminRouter.use(...guard);
mapAdminRouter.get("/regions", validateKnowledgeQuery, listRegionsAdmin);
mapAdminRouter.post("/regions", validateRegionBody({ isCreate: true }), createRegionAdmin);
mapAdminRouter.patch("/regions/:id", validateObjectIdParam("id"), validateRegionBody({ isCreate: false }), updateRegionAdmin);
mapAdminRouter.post("/regions/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyRegionAdmin);
mapAdminRouter.post("/regions/:id/archive", validateObjectIdParam("id"), archiveRegionAdmin);
mapAdminRouter.get("/layers", validateKnowledgeQuery, listMapLayersAdmin);
mapAdminRouter.post("/layers", validateMapLayerBody({ isCreate: true }), createMapLayerAdmin);
mapAdminRouter.patch("/layers/:id", validateObjectIdParam("id"), validateMapLayerBody({ isCreate: false }), updateMapLayerAdmin);
mapAdminRouter.post("/layers/:id/verify", validateObjectIdParam("id"), validateVerificationStatusBody, verifyMapLayerAdmin);
mapAdminRouter.post("/layers/:id/publish", validateObjectIdParam("id"), publishMapLayerAdmin);
mapAdminRouter.delete("/layers/:id", validateObjectIdParam("id"), deleteMapLayerAdmin);

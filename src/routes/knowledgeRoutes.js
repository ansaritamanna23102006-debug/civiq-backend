import { Router } from "express";
import {
  getArticleDetailCtrl,
  getArticleRelatedCtrl,
  getConstitutionArticleCtrl,
  getConstitutionArticleHistoryCtrl,
  getConstitutionOverviewCtrl,
  getConstitutionPartCtrl,
  getConstitutionScheduleCtrl,
  getFeaturedKnowledgeCtrl,
  getGlossaryCtrl,
  getHistoryEventDetailCtrl,
  getHistoryOverviewCtrl,
  getHistoryTimelineCtrl,
  getInstitutionDetailCtrl,
  getInstitutionRelatedCtrl,
  getKnowledgeCategoryBySlugCtrl,
  getKnowledgeOverviewCtrl,
  listArticlesCtrl,
  listConstitutionAmendmentsCtrl,
  listConstitutionArticlesCtrl,
  listConstitutionPartsCtrl,
  listConstitutionSchedulesCtrl,
  listHistoryEventsCtrl,
  listHistoryPeriodsCtrl,
  listInstitutionCategoriesCtrl,
  listInstitutionsCtrl,
  listKnowledgeCategoriesCtrl,
  searchConstitutionCtrl,
  searchHistoryCtrl,
  searchKnowledgeCtrl,
} from "../controllers/knowledgeController.js";
import {
  validateArticleNumberParam,
  validateKnowledgeQuery,
  validatePartOrScheduleParam,
  validateSlugParam,
} from "../validators/knowledgeValidator.js";

export const knowledgeRouter = Router();
knowledgeRouter.get("/", getKnowledgeOverviewCtrl);
knowledgeRouter.get("/categories", listKnowledgeCategoriesCtrl);
knowledgeRouter.get("/categories/:slug", validateSlugParam, getKnowledgeCategoryBySlugCtrl);
knowledgeRouter.get("/articles", validateKnowledgeQuery, listArticlesCtrl);
knowledgeRouter.get("/articles/:slug/related", validateSlugParam, getArticleRelatedCtrl);
knowledgeRouter.get("/articles/:slug", validateSlugParam, getArticleDetailCtrl);
knowledgeRouter.get("/search", validateKnowledgeQuery, searchKnowledgeCtrl);
knowledgeRouter.get("/featured", getFeaturedKnowledgeCtrl);
knowledgeRouter.get("/glossary", validateKnowledgeQuery, getGlossaryCtrl);
knowledgeRouter.get("/institutions", validateKnowledgeQuery, listInstitutionsCtrl);
knowledgeRouter.get("/institutions/:slug", validateSlugParam, getInstitutionDetailCtrl);

export const constitutionRouter = Router();
constitutionRouter.get("/", getConstitutionOverviewCtrl);
constitutionRouter.get("/parts", listConstitutionPartsCtrl);
constitutionRouter.get("/parts/:partNumber", validatePartOrScheduleParam("partNumber"), getConstitutionPartCtrl);
constitutionRouter.get("/articles", validateKnowledgeQuery, listConstitutionArticlesCtrl);
constitutionRouter.get("/articles/:articleNumber/history", validateArticleNumberParam, getConstitutionArticleHistoryCtrl);
constitutionRouter.get("/articles/:articleNumber", validateArticleNumberParam, getConstitutionArticleCtrl);
constitutionRouter.get("/schedules", listConstitutionSchedulesCtrl);
constitutionRouter.get("/schedules/:scheduleNumber", validatePartOrScheduleParam("scheduleNumber"), getConstitutionScheduleCtrl);
constitutionRouter.get("/amendments", validateKnowledgeQuery, listConstitutionAmendmentsCtrl);
constitutionRouter.get("/search", validateKnowledgeQuery, searchConstitutionCtrl);

export const historyRouter = Router();
historyRouter.get("/", getHistoryOverviewCtrl);
historyRouter.get("/timeline", validateKnowledgeQuery, getHistoryTimelineCtrl);
historyRouter.get("/events", validateKnowledgeQuery, listHistoryEventsCtrl);
historyRouter.get("/events/:slug", validateSlugParam, getHistoryEventDetailCtrl);
historyRouter.get("/periods", listHistoryPeriodsCtrl);
historyRouter.get("/search", validateKnowledgeQuery, searchHistoryCtrl);

export const institutionRouter = Router();
institutionRouter.get("/", validateKnowledgeQuery, listInstitutionsCtrl);
institutionRouter.get("/categories", listInstitutionCategoriesCtrl);
institutionRouter.get("/:slug/related", validateSlugParam, getInstitutionRelatedCtrl);
institutionRouter.get("/:slug", validateSlugParam, getInstitutionDetailCtrl);

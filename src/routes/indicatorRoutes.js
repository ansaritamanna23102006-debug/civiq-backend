import { Router } from "express";
import {
  compareIndicator,
  getCategoryIndicators,
  getHistory,
  getIndicatorDetail,
  getStateObservations,
  listCategories,
  listIndicators,
} from "../controllers/indicatorController.js";
import {
  validatePublicIndicatorQuery,
  validateSlugParam,
} from "../validators/indicatorValidator.js";

const router = Router();

router.get("/", validatePublicIndicatorQuery, listIndicators);
router.get("/categories", listCategories);
router.get("/categories/:slug", validateSlugParam, validatePublicIndicatorQuery, getCategoryIndicators);
router.get("/:slug/history", validateSlugParam, validatePublicIndicatorQuery, getHistory);
router.get("/:slug/states", validateSlugParam, validatePublicIndicatorQuery, getStateObservations);
router.get("/:slug/compare", validateSlugParam, validatePublicIndicatorQuery, compareIndicator);
router.get("/:slug", validateSlugParam, getIndicatorDetail);

export default router;

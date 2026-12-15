import { Router } from "express";
import {
  getCategories,
  getCategoryDetail,
  getIndicatorDetail,
  getIndicatorHistory,
  getOverview,
  listIndicators,
  searchTechnology,
} from "../controllers/technologyController.js";
import {
  getInitiativeDetail,
  listFeaturedInitiatives,
  listInitiatives,
} from "../controllers/technologyInitiativeController.js";
import {
  getOrganizationDetail,
  listOrganizations,
} from "../controllers/technologyOrganizationController.js";
import {
  getReportDetail,
  listReports,
} from "../controllers/technologyReportController.js";
import {
  validateSlugParam,
  validateTechnologyListQuery,
  validateTechnologySearchQuery,
} from "../validators/technologyValidator.js";

const router = Router();

router.get("/overview", getOverview);
router.get("/search", validateTechnologySearchQuery, searchTechnology);

router.get("/categories", getCategories);
router.get("/categories/:slug", validateSlugParam, validateTechnologyListQuery, getCategoryDetail);

router.get("/organizations", validateTechnologyListQuery, listOrganizations);
router.get("/organizations/:slug", validateSlugParam, getOrganizationDetail);

router.get("/initiatives/featured", listFeaturedInitiatives);
router.get("/initiatives", validateTechnologyListQuery, listInitiatives);
router.get("/initiatives/:slug", validateSlugParam, getInitiativeDetail);

router.get("/reports", validateTechnologyListQuery, listReports);
router.get("/reports/:slug", validateSlugParam, getReportDetail);

router.get("/indicators", validateTechnologyListQuery, listIndicators);
router.get("/indicators/:slug", validateSlugParam, getIndicatorDetail);
router.get(
  "/indicators/:slug/history",
  validateSlugParam,
  validateTechnologyListQuery,
  getIndicatorHistory
);

export default router;

import { Router } from "express";
import {
  getBusinessDetail,
  listBusinesses,
  listFeaturedBusinesses,
} from "../controllers/businessController.js";
import { getReportDetail, listReports } from "../controllers/economicReportController.js";
import {
  getCategories,
  getHighlights,
  getIndicatorDetail,
  getOverview,
  getTrends,
  getUpdates,
  listIndicators,
} from "../controllers/economyController.js";
import { getSectorDetail, listSectors } from "../controllers/industryController.js";
import { getTradePartners, getTradeSummary, listTrade } from "../controllers/tradeController.js";
import { validateEconomyListQuery, validateSlugParam } from "../validators/economyValidator.js";

const router = Router();

router.get("/overview", getOverview);
router.get("/highlights", getHighlights);
router.get("/categories", getCategories);
router.get("/trends", validateEconomyListQuery, getTrends);
router.get("/updates", getUpdates);

router.get("/indicators", validateEconomyListQuery, listIndicators);
router.get("/indicators/:slug", validateSlugParam, getIndicatorDetail);

router.get("/sectors", validateEconomyListQuery, listSectors);
router.get("/sectors/:slug", validateSlugParam, getSectorDetail);

router.get("/businesses", validateEconomyListQuery, listBusinesses);
router.get("/businesses/featured", listFeaturedBusinesses);
router.get("/businesses/:slug", validateSlugParam, getBusinessDetail);

router.get("/trade", validateEconomyListQuery, listTrade);
router.get("/trade/summary", validateEconomyListQuery, getTradeSummary);
router.get("/trade/partners", getTradePartners);

router.get("/reports", validateEconomyListQuery, listReports);
router.get("/reports/:slug", validateSlugParam, getReportDetail);

export default router;

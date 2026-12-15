import { Router } from "express";
import {
  compareCountryPeersCtrl,
  getCountryRankingsCtrl,
  getIndiaGlobalPositionCtrl,
  getIndiaRankingOverviewCtrl,
  getRankingDetailCtrl,
  getRankingEntriesCtrl,
  getRankingHistoryCtrl,
  getRankingMethodologyCtrl,
  getStateRankingDetailCtrl,
  getStateRankingHistoryCtrl,
  listRankingCategoriesCtrl,
  listRankingsCtrl,
  listStatesWithRankingsCtrl,
} from "../controllers/rankingController.js";
import {
  validateCountryCodeParam,
  validateCountryComparisonQuery,
  validateRankingQuery,
  validateSlugParam,
  validateStateCodeParam,
} from "../validators/rankingValidator.js";

const router = Router();

function attachCountryCompareList(req, _res, next) {
  const base = req.params.countryCode;
  if (!req.query.countries && req.query.peers) {
    req.query.countries = `${base},${req.query.peers}`;
  } else if (typeof req.query.countries === "string") {
    const parts = req.query.countries
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!parts.includes(base)) {
      req.query.countries = [base, ...parts].join(",");
    }
  }
  return next();
}

// Static & specific prefixes must appear before /:slug
router.get("/categories", listRankingCategoriesCtrl);
router.get("/india/global-position", validateRankingQuery, getIndiaGlobalPositionCtrl);
router.get("/india", validateRankingQuery, getIndiaRankingOverviewCtrl);
router.get(
  "/countries/:countryCode/compare",
  validateCountryCodeParam,
  attachCountryCompareList,
  validateCountryComparisonQuery,
  compareCountryPeersCtrl
);
router.get(
  "/countries/:countryCode",
  validateCountryCodeParam,
  validateRankingQuery,
  getCountryRankingsCtrl
);
router.get("/states/:stateCode/history", validateStateCodeParam, getStateRankingHistoryCtrl);
router.get(
  "/states/:stateCode",
  validateStateCodeParam,
  validateRankingQuery,
  getStateRankingDetailCtrl
);
router.get("/states", listStatesWithRankingsCtrl);

router.get("/:slug/entries", validateSlugParam, validateRankingQuery, getRankingEntriesCtrl);
router.get("/:slug/methodology", validateSlugParam, getRankingMethodologyCtrl);
router.get("/:slug/history", validateSlugParam, validateRankingQuery, getRankingHistoryCtrl);
router.get("/:slug", validateSlugParam, getRankingDetailCtrl);
router.get("/", validateRankingQuery, listRankingsCtrl);

export default router;

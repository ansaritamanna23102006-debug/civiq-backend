import { Router } from "express";
import {
  compareCountriesCtrl,
  compareIndicatorsCtrl,
  compareRankingsCtrl,
  compareStatesCtrl,
} from "../controllers/rankingController.js";
import {
  validateCountryComparisonQuery,
  validateRankingQuery,
  validateStateComparisonQuery,
} from "../validators/rankingValidator.js";

const router = Router();

function validateIndicatorsComparison(req, res, next) {
  if (req.query.states !== undefined && req.query.countries === undefined) {
    return validateStateComparisonQuery(req, res, next);
  }
  if (req.query.countries !== undefined && req.query.states === undefined) {
    return validateCountryComparisonQuery(req, res, next);
  }
  return next();
}

router.get("/countries", validateCountryComparisonQuery, compareCountriesCtrl);
router.get("/states", validateStateComparisonQuery, compareStatesCtrl);
router.get("/rankings", validateRankingQuery, compareRankingsCtrl);
router.get("/indicators", validateIndicatorsComparison, compareIndicatorsCtrl);

export default router;

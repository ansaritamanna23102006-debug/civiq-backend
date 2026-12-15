import { Router } from "express";
import {
  compareStatesHandler,
  getStateIndicators,
  listStates,
} from "../controllers/stateController.js";
import {
  validatePublicIndicatorQuery,
  validateStateCodeParam,
  validateStateCompareQuery,
} from "../validators/indicatorValidator.js";

const router = Router();

router.get("/", listStates);
router.get("/compare", validateStateCompareQuery, compareStatesHandler);
router.get(
  "/:stateCode/indicators",
  validateStateCodeParam,
  validatePublicIndicatorQuery,
  getStateIndicators
);

export default router;

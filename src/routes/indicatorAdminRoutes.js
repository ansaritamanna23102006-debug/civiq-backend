import { Router } from "express";
import {
  createAdminDataSource,
  createAdminIndicator,
  createAdminObservation,
  deleteAdminDataSource,
  featureAdminIndicator,
  listAllAdminDataSources,
  listAllAdminIndicators,
  listAllAdminObservations,
  updateAdminDataSource,
  updateAdminIndicator,
  updateAdminObservation,
  verifyAdminObservation,
} from "../controllers/indicatorAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateDataSource,
  validateCreateIndicator,
  validateCreateObservation,
  validateFeatureIndicator,
  validateObjectIdParam,
  validatePublicIndicatorQuery,
  validateUpdateDataSource,
  validateUpdateIndicator,
  validateUpdateObservation,
  validateVerifyObservation,
} from "../validators/indicatorValidator.js";

const router = Router();

router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

router.get("/indicators", validatePublicIndicatorQuery, listAllAdminIndicators);
router.post("/indicators", validateCreateIndicator, createAdminIndicator);
router.patch("/indicators/:id", validateObjectIdParam("id"), validateUpdateIndicator, updateAdminIndicator);
router.patch(
  "/indicators/:id/feature",
  validateObjectIdParam("id"),
  validateFeatureIndicator,
  featureAdminIndicator
);
router.post(
  "/indicators/:id/observations",
  validateObjectIdParam("id"),
  validateCreateObservation,
  createAdminObservation
);

router.get("/observations", validatePublicIndicatorQuery, listAllAdminObservations);
router.patch(
  "/observations/:id",
  validateObjectIdParam("id"),
  validateUpdateObservation,
  updateAdminObservation
);
router.patch(
  "/observations/:id/verify",
  validateObjectIdParam("id"),
  validateVerifyObservation,
  verifyAdminObservation
);

router.get("/data-sources", listAllAdminDataSources);
router.post("/data-sources", validateCreateDataSource, createAdminDataSource);
router.patch(
  "/data-sources/:id",
  validateObjectIdParam("id"),
  validateUpdateDataSource,
  updateAdminDataSource
);
router.delete("/data-sources/:id", validateObjectIdParam("id"), deleteAdminDataSource);

export default router;

import { Router } from "express";
import {
  archiveAdminReport,
  createAdminBusiness,
  createAdminReport,
  createAdminSector,
  createAdminTrade,
  initIndicators,
  publishAdminReport,
  removeEconomyCategory,
  updateAdminBusiness,
  updateAdminBusinessStatus,
  updateAdminReport,
  updateAdminSector,
  updateAdminSectorStatus,
  updateAdminTrade,
  verifyAdminBusiness,
  verifyAdminTrade,
} from "../controllers/economyAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateBusiness,
  validateCreateReport,
  validateCreateSector,
  validateCreateTrade,
  validateObjectIdParam,
  validateStatusFlag,
  validateUpdateBusiness,
  validateUpdateReport,
  validateUpdateSector,
  validateUpdateTrade,
  validateVerificationStatusBody,
} from "../validators/economyValidator.js";

const router = Router();

router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

router.post("/indicators/init", initIndicators);
router.delete("/categories/:id", validateObjectIdParam("id"), removeEconomyCategory);

router.post("/sectors", validateCreateSector, createAdminSector);
router.patch("/sectors/:id", validateObjectIdParam("id"), validateUpdateSector, updateAdminSector);
router.patch(
  "/sectors/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  updateAdminSectorStatus
);

router.post("/businesses", validateCreateBusiness, createAdminBusiness);
router.patch(
  "/businesses/:id",
  validateObjectIdParam("id"),
  validateUpdateBusiness,
  updateAdminBusiness
);
router.patch(
  "/businesses/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyAdminBusiness
);
router.patch(
  "/businesses/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  updateAdminBusinessStatus
);

router.post("/trade", validateCreateTrade, createAdminTrade);
router.patch("/trade/:id", validateObjectIdParam("id"), validateUpdateTrade, updateAdminTrade);
router.patch(
  "/trade/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyAdminTrade
);

router.post("/reports", validateCreateReport, createAdminReport);
router.patch("/reports/:id", validateObjectIdParam("id"), validateUpdateReport, updateAdminReport);
router.patch("/reports/:id/publish", validateObjectIdParam("id"), publishAdminReport);
router.patch("/reports/:id/archive", validateObjectIdParam("id"), archiveAdminReport);

export default router;

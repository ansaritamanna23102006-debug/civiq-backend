import { Router } from "express";
import {
  archiveAdminReport,
  createAdminCategory,
  createAdminInitiative,
  createAdminOrganization,
  createAdminReport,
  initIndicators,
  listAdminCategories,
  listAdminInitiatives,
  listAdminOrganizations,
  listAdminReports,
  publishAdminReport,
  removeAdminCategory,
  removeAdminInitiative,
  removeAdminOrganization,
  removeAdminReport,
  updateAdminCategory,
  updateAdminInitiative,
  updateAdminInitiativeStatus,
  updateAdminOrganization,
  updateAdminOrganizationStatus,
  updateAdminReport,
  verifyAdminInitiative,
  verifyAdminOrganization,
} from "../controllers/technologyAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateTechCategory,
  validateCreateTechInitiative,
  validateCreateTechOrganization,
  validateCreateTechReport,
  validateObjectIdParam,
  validateStatusFlag,
  validateTechnologyListQuery,
  validateUpdateTechCategory,
  validateUpdateTechInitiative,
  validateUpdateTechOrganization,
  validateUpdateTechReport,
  validateVerificationStatusBody,
} from "../validators/technologyValidator.js";

const router = Router();

router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

router.post("/indicators/init", initIndicators);

router.get("/categories", listAdminCategories);
router.post("/categories", validateCreateTechCategory, createAdminCategory);
router.patch(
  "/categories/:id",
  validateObjectIdParam("id"),
  validateUpdateTechCategory,
  updateAdminCategory
);
router.delete("/categories/:id", validateObjectIdParam("id"), removeAdminCategory);

router.get("/organizations", validateTechnologyListQuery, listAdminOrganizations);
router.post("/organizations", validateCreateTechOrganization, createAdminOrganization);
router.patch(
  "/organizations/:id",
  validateObjectIdParam("id"),
  validateUpdateTechOrganization,
  updateAdminOrganization
);
router.patch(
  "/organizations/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyAdminOrganization
);
router.patch(
  "/organizations/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  updateAdminOrganizationStatus
);
router.delete("/organizations/:id", validateObjectIdParam("id"), removeAdminOrganization);

router.get("/initiatives", validateTechnologyListQuery, listAdminInitiatives);
router.post("/initiatives", validateCreateTechInitiative, createAdminInitiative);
router.patch(
  "/initiatives/:id",
  validateObjectIdParam("id"),
  validateUpdateTechInitiative,
  updateAdminInitiative
);
router.patch(
  "/initiatives/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyAdminInitiative
);
router.patch(
  "/initiatives/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  updateAdminInitiativeStatus
);
router.delete("/initiatives/:id", validateObjectIdParam("id"), removeAdminInitiative);

router.get("/reports", validateTechnologyListQuery, listAdminReports);
router.post("/reports", validateCreateTechReport, createAdminReport);
router.patch(
  "/reports/:id",
  validateObjectIdParam("id"),
  validateUpdateTechReport,
  updateAdminReport
);
router.patch("/reports/:id/publish", validateObjectIdParam("id"), publishAdminReport);
router.patch("/reports/:id/archive", validateObjectIdParam("id"), archiveAdminReport);
router.delete("/reports/:id", validateObjectIdParam("id"), removeAdminReport);

export default router;

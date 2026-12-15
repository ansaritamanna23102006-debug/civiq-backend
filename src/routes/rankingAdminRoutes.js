import { Router } from "express";
import {
  approveMethodologyAdmin,
  archiveMethodologyAdmin,
  archiveRankingAdmin,
  calculateDerivedRankingAdmin,
  createMethodologyAdmin,
  createRankingAdmin,
  createRankingCategoryAdmin,
  createRankingEntryAdmin,
  deleteRankingCategoryAdmin,
  deleteRankingEntryAdmin,
  listMethodologiesAdmin,
  listRankingCategoriesAdmin,
  listRankingEntriesAdmin,
  listRankingsAdmin,
  publishRankingAdmin,
  updateMethodologyAdmin,
  updateRankingAdmin,
  updateRankingCategoryAdmin,
  updateRankingEntryAdmin,
  verifyRankingAdmin,
  verifyRankingEntryAdmin,
} from "../controllers/rankingAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCalculateBody,
  validateCategoryBody,
  validateCreateMethodology,
  validateCreateRanking,
  validateCreateRankingEntry,
  validateObjectIdParam,
  validateRankingQuery,
  validateUpdateMethodology,
  validateUpdateRanking,
  validateUpdateRankingEntry,
  validateVerificationStatusBody,
} from "../validators/rankingValidator.js";

export const rankingCategoryAdminRouter = Router();
rankingCategoryAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
rankingCategoryAdminRouter.get("/", listRankingCategoriesAdmin);
rankingCategoryAdminRouter.post(
  "/",
  validateCategoryBody({ isCreate: true }),
  createRankingCategoryAdmin
);
rankingCategoryAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateCategoryBody({ isCreate: false }),
  updateRankingCategoryAdmin
);
rankingCategoryAdminRouter.delete(
  "/:id",
  validateObjectIdParam("id"),
  deleteRankingCategoryAdmin
);

export const rankingMethodologyAdminRouter = Router();
rankingMethodologyAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
rankingMethodologyAdminRouter.get("/", validateRankingQuery, listMethodologiesAdmin);
rankingMethodologyAdminRouter.post("/", validateCreateMethodology, createMethodologyAdmin);
rankingMethodologyAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateUpdateMethodology,
  updateMethodologyAdmin
);
rankingMethodologyAdminRouter.patch(
  "/:id/approve",
  validateObjectIdParam("id"),
  approveMethodologyAdmin
);
rankingMethodologyAdminRouter.patch(
  "/:id/archive",
  validateObjectIdParam("id"),
  archiveMethodologyAdmin
);

export const rankingEntryAdminRouter = Router();
rankingEntryAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
rankingEntryAdminRouter.get("/", validateRankingQuery, listRankingEntriesAdmin);
rankingEntryAdminRouter.patch(
  "/:entryId",
  validateObjectIdParam("entryId"),
  validateUpdateRankingEntry,
  updateRankingEntryAdmin
);
rankingEntryAdminRouter.patch(
  "/:entryId/verify",
  validateObjectIdParam("entryId"),
  validateVerificationStatusBody,
  verifyRankingEntryAdmin
);
rankingEntryAdminRouter.delete(
  "/:entryId",
  validateObjectIdParam("entryId"),
  deleteRankingEntryAdmin
);

export const rankingAdminRouter = Router();
rankingAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
rankingAdminRouter.get("/", validateRankingQuery, listRankingsAdmin);
rankingAdminRouter.post("/", validateCreateRanking, createRankingAdmin);
rankingAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateUpdateRanking,
  updateRankingAdmin
);
rankingAdminRouter.patch(
  "/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyRankingAdmin
);
rankingAdminRouter.patch("/:id/publish", validateObjectIdParam("id"), publishRankingAdmin);
rankingAdminRouter.patch("/:id/archive", validateObjectIdParam("id"), archiveRankingAdmin);
rankingAdminRouter.post(
  "/:id/calculate",
  validateObjectIdParam("id"),
  validateCalculateBody,
  calculateDerivedRankingAdmin
);
rankingAdminRouter.post(
  "/:id/entries",
  validateObjectIdParam("id"),
  validateCreateRankingEntry,
  createRankingEntryAdmin
);

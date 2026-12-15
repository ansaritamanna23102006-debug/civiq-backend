import { Router } from "express";
import {
  archiveFactCheckAdmin,
  archiveManifestoAdmin,
  archivePromiseAdmin,
  createComparisonAdmin,
  createFactCheckAdmin,
  createManifestoAdmin,
  createPromiseAdmin,
  createPromiseEvidenceAdmin,
  deleteEvidenceAdmin,
  deleteManifestoAdmin,
  getFactCheckAdmin,
  listFactChecksAdmin,
  listManifestosAdmin,
  listPromisesAdmin,
  publishFactCheckAdmin,
  publishManifestoAdmin,
  reconcilePromiseEvidenceAdmin,
  rejectFactCheckAdmin,
  submitFactCheckReviewAdmin,
  updateEvidenceAdmin,
  updateFactCheckAdmin,
  updateManifestoAdmin,
  updatePromiseAdmin,
  updatePromiseStatusAdmin,
  verifyComparisonAdmin,
  verifyEvidenceAdmin,
  verifyFactCheckAdmin,
  verifyManifestoAdmin,
  verifyPromiseAdmin,
} from "../controllers/manifestoAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateComparison,
  validateCreateEvidence,
  validateCreateFactCheck,
  validateCreateManifesto,
  validateCreatePromise,
  validateFactCheckActionBody,
  validateManifestoQuery,
  validateObjectIdParam,
  validatePromiseStatusBody,
  validateUpdateEvidence,
  validateUpdateFactCheck,
  validateUpdateManifesto,
  validateUpdatePromise,
  validateVerificationStatusBody,
} from "../validators/manifestoValidator.js";

export const manifestoAdminRouter = Router();
manifestoAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
manifestoAdminRouter.get("/", validateManifestoQuery, listManifestosAdmin);
manifestoAdminRouter.post("/", validateCreateManifesto, createManifestoAdmin);
manifestoAdminRouter.post("/comparisons", validateCreateComparison, createComparisonAdmin);
manifestoAdminRouter.patch(
  "/comparisons/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyComparisonAdmin
);
manifestoAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateUpdateManifesto,
  updateManifestoAdmin
);
manifestoAdminRouter.post(
  "/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyManifestoAdmin
);
manifestoAdminRouter.post("/:id/publish", validateObjectIdParam("id"), publishManifestoAdmin);
manifestoAdminRouter.post("/:id/archive", validateObjectIdParam("id"), archiveManifestoAdmin);
manifestoAdminRouter.delete("/:id", validateObjectIdParam("id"), deleteManifestoAdmin);

export const promiseAdminRouter = Router();
promiseAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
promiseAdminRouter.get("/", validateManifestoQuery, listPromisesAdmin);
promiseAdminRouter.post("/", validateCreatePromise, createPromiseAdmin);
promiseAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateUpdatePromise,
  updatePromiseAdmin
);
promiseAdminRouter.post(
  "/:id/status",
  validateObjectIdParam("id"),
  validatePromiseStatusBody,
  updatePromiseStatusAdmin
);
promiseAdminRouter.post(
  "/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyPromiseAdmin
);
promiseAdminRouter.post("/:id/archive", validateObjectIdParam("id"), archivePromiseAdmin);
promiseAdminRouter.post(
  "/:id/evidence",
  validateObjectIdParam("id"),
  validateCreateEvidence,
  createPromiseEvidenceAdmin
);
promiseAdminRouter.post(
  "/:id/reconcile-evidence",
  validateObjectIdParam("id"),
  reconcilePromiseEvidenceAdmin
);

export const evidenceAdminRouter = Router();
evidenceAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
evidenceAdminRouter.patch(
  "/:evidenceId",
  validateObjectIdParam("evidenceId"),
  validateUpdateEvidence,
  updateEvidenceAdmin
);
evidenceAdminRouter.post(
  "/:evidenceId/verify",
  validateObjectIdParam("evidenceId"),
  validateVerificationStatusBody,
  verifyEvidenceAdmin
);
evidenceAdminRouter.delete("/:evidenceId", validateObjectIdParam("evidenceId"), deleteEvidenceAdmin);

export const factCheckAdminRouter = Router();
factCheckAdminRouter.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));
factCheckAdminRouter.get("/", validateManifestoQuery, listFactChecksAdmin);
factCheckAdminRouter.get("/:id", validateObjectIdParam("id"), getFactCheckAdmin);
factCheckAdminRouter.post("/", validateCreateFactCheck, createFactCheckAdmin);
factCheckAdminRouter.patch(
  "/:id",
  validateObjectIdParam("id"),
  validateUpdateFactCheck,
  updateFactCheckAdmin
);
factCheckAdminRouter.post(
  "/:id/submit-review",
  validateObjectIdParam("id"),
  validateFactCheckActionBody(),
  submitFactCheckReviewAdmin
);
factCheckAdminRouter.post(
  "/:id/verify",
  validateObjectIdParam("id"),
  validateFactCheckActionBody(),
  verifyFactCheckAdmin
);
factCheckAdminRouter.post(
  "/:id/publish",
  validateObjectIdParam("id"),
  validateFactCheckActionBody(),
  publishFactCheckAdmin
);
factCheckAdminRouter.post(
  "/:id/reject",
  validateObjectIdParam("id"),
  validateFactCheckActionBody({ requireReason: true }),
  rejectFactCheckAdmin
);
factCheckAdminRouter.post(
  "/:id/archive",
  validateObjectIdParam("id"),
  validateFactCheckActionBody(),
  archiveFactCheckAdmin
);

import { Router } from "express";
import {
  buildDomainAdminHandlers,
  buildDomainPublicHandlers,
} from "../controllers/domainControllerFactory.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import { validateObjectIdParam, validateSlugParam } from "../validators/commonValidator.js";

export function buildDomainPublicRouter(service, validators, label, { hasInstitutions = true } = {}) {
  const router = Router();
  const h = buildDomainPublicHandlers(service, label);

  router.get("/overview", h.getOverview);
  router.get("/search", validators.validateSearchQuery, h.search);

  router.get("/categories", h.getCategories);
  router.get("/categories/:slug", validateSlugParam, validators.validateListQuery, h.getCategoryDetail);

  if (hasInstitutions) {
    router.get("/institutions", validators.validateListQuery, h.listInstitutions);
    router.get("/institutions/:slug", validateSlugParam, h.getInstitutionDetail);
  }

  router.get("/initiatives/featured", h.listFeaturedInitiatives);
  router.get("/initiatives", validators.validateListQuery, h.listInitiatives);
  router.get("/initiatives/:slug", validateSlugParam, h.getInitiativeDetail);

  router.get("/reports", validators.validateListQuery, h.listReports);
  router.get("/reports/:slug", validateSlugParam, h.getReportDetail);

  router.get("/indicators", validators.validateListQuery, h.listIndicators);
  router.get("/indicators/:slug", validateSlugParam, h.getIndicatorDetail);
  router.get(
    "/indicators/:slug/history",
    validateSlugParam,
    validators.validateListQuery,
    h.getIndicatorHistory
  );

  return router;
}

export function buildDomainAdminRouter(
  service,
  initIndicatorsFn,
  validators,
  label,
  { hasInstitutions = true } = {}
) {
  const router = Router();
  const h = buildDomainAdminHandlers(service, initIndicatorsFn, label);

  router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

  router.post("/indicators/init", h.initIndicators);

  router.get("/categories", h.listCategories);
  router.post("/categories", validators.validateCreateCategory, h.createCategory);
  router.patch(
    "/categories/:id",
    validateObjectIdParam("id"),
    validators.validateUpdateCategory,
    h.updateCategory
  );
  router.delete("/categories/:id", validateObjectIdParam("id"), h.deleteCategory);

  if (hasInstitutions) {
    router.get("/institutions", validators.validateListQuery, h.listInstitutions);
    router.post("/institutions", validators.validateCreateInstitution, h.createInstitution);
    router.patch(
      "/institutions/:id",
      validateObjectIdParam("id"),
      validators.validateUpdateInstitution,
      h.updateInstitution
    );
    router.patch(
      "/institutions/:id/verify",
      validateObjectIdParam("id"),
      validators.validateVerificationStatusBody,
      h.verifyInstitution
    );
    router.patch(
      "/institutions/:id/status",
      validateObjectIdParam("id"),
      validators.validateStatusFlag,
      h.updateInstitutionStatus
    );
    router.delete("/institutions/:id", validateObjectIdParam("id"), h.deleteInstitution);
  }

  router.get("/initiatives", validators.validateListQuery, h.listInitiatives);
  router.post("/initiatives", validators.validateCreateInitiative, h.createInitiative);
  router.patch(
    "/initiatives/:id",
    validateObjectIdParam("id"),
    validators.validateUpdateInitiative,
    h.updateInitiative
  );
  router.patch(
    "/initiatives/:id/verify",
    validateObjectIdParam("id"),
    validators.validateVerificationStatusBody,
    h.verifyInitiative
  );
  router.patch(
    "/initiatives/:id/status",
    validateObjectIdParam("id"),
    validators.validateStatusFlag,
    h.updateInitiativeStatus
  );
  router.delete("/initiatives/:id", validateObjectIdParam("id"), h.deleteInitiative);

  router.get("/reports", validators.validateListQuery, h.listReports);
  router.post("/reports", validators.validateCreateReport, h.createReport);
  router.patch(
    "/reports/:id",
    validateObjectIdParam("id"),
    validators.validateUpdateReport,
    h.updateReport
  );
  router.patch("/reports/:id/publish", validateObjectIdParam("id"), h.publishReport);
  router.patch("/reports/:id/archive", validateObjectIdParam("id"), h.archiveReport);
  router.delete("/reports/:id", validateObjectIdParam("id"), h.deleteReport);

  return router;
}

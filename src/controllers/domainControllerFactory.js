import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

export function buildDomainPublicHandlers(service, label) {
  return {
    getOverview: wrap(async (_req, res) =>
      sendSuccess(res, await service.getOverview(), `${label} overview fetched successfully`, 200)
    ),
    getCategories: wrap(async (_req, res) =>
      sendSuccess(
        res,
        { categories: await service.getCategoriesWithCounts() },
        `${label} categories fetched successfully`,
        200
      )
    ),
    getCategoryDetail: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.getPublicCategoryBySlug(req.params.slug, req.query),
        `${label} category details fetched successfully`,
        200
      )
    ),
    listInstitutions: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listPublicInstitutions(req.query),
        `${label} institutions fetched successfully`,
        200
      )
    ),
    getInstitutionDetail: wrap(async (req, res) =>
      sendSuccess(
        res,
        { institution: await service.getPublicInstitutionBySlug(req.params.slug) },
        `${label} institution fetched successfully`,
        200
      )
    ),
    listInitiatives: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listPublicInitiatives(req.query),
        `${label} initiatives fetched successfully`,
        200
      )
    ),
    listFeaturedInitiatives: wrap(async (_req, res) =>
      sendSuccess(
        res,
        { initiatives: await service.getFeaturedInitiatives() },
        `Featured ${label.toLowerCase()} initiatives fetched successfully`,
        200
      )
    ),
    getInitiativeDetail: wrap(async (req, res) =>
      sendSuccess(
        res,
        { initiative: await service.getPublicInitiativeBySlug(req.params.slug) },
        `${label} initiative fetched successfully`,
        200
      )
    ),
    listReports: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listPublicReports(req.query),
        `${label} reports fetched successfully`,
        200
      )
    ),
    getReportDetail: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.getPublicReportBySlug(req.params.slug),
        `${label} report fetched successfully`,
        200
      )
    ),
    listIndicators: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listVerifiedIndicators(req.query),
        `${label} indicators fetched successfully`,
        200
      )
    ),
    getIndicatorDetail: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.getDomainIndicatorDetailBySlug(req.params.slug),
        `${label} indicator details fetched successfully`,
        200
      )
    ),
    getIndicatorHistory: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.getDomainIndicatorHistoryBySlug(req.params.slug, req.query),
        `${label} indicator history fetched successfully`,
        200
      )
    ),
    search: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.searchDomain(req.query),
        `${label} search results fetched successfully`,
        200
      )
    ),
  };
}

export function buildDomainAdminHandlers(service, initIndicatorsFn, label) {
  return {
    initIndicators: wrap(async (req, res) =>
      sendSuccess(
        res,
        await initIndicatorsFn(req.user.id),
        `${label} indicator definitions initialized`,
        200
      )
    ),
    listCategories: wrap(async (req, res) =>
      sendSuccess(
        res,
        { categories: await service.listAdminCategories(req.query) },
        `Admin ${label.toLowerCase()} categories fetched`,
        200
      )
    ),
    createCategory: wrap(async (req, res) =>
      sendSuccess(
        res,
        { category: await service.createCategory(req.body) },
        `${label} category created successfully`,
        201
      )
    ),
    updateCategory: wrap(async (req, res) =>
      sendSuccess(
        res,
        { category: await service.updateCategory(req.params.id, req.body) },
        `${label} category updated successfully`,
        200
      )
    ),
    deleteCategory: wrap(async (req, res) =>
      sendSuccess(res, await service.deleteCategory(req.params.id), `${label} category deleted`, 200)
    ),
    listInstitutions: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listAdminInstitutions(req.query),
        `Admin ${label.toLowerCase()} institutions fetched`,
        200
      )
    ),
    createInstitution: wrap(async (req, res) =>
      sendSuccess(
        res,
        { institution: await service.createInstitution(req.body, req.user.id) },
        `${label} institution created successfully`,
        201
      )
    ),
    updateInstitution: wrap(async (req, res) =>
      sendSuccess(
        res,
        { institution: await service.updateInstitution(req.params.id, req.body, req.user.id) },
        `${label} institution updated successfully`,
        200
      )
    ),
    verifyInstitution: wrap(async (req, res) =>
      sendSuccess(
        res,
        {
          institution: await service.verifyInstitution(
            req.params.id,
            req.body.verificationStatus,
            req.user.id
          ),
        },
        `${label} institution verification updated`,
        200
      )
    ),
    updateInstitutionStatus: wrap(async (req, res) =>
      sendSuccess(
        res,
        {
          institution: await service.setInstitutionStatus(
            req.params.id,
            req.body.isActive,
            req.user.id
          ),
        },
        `${label} institution status updated`,
        200
      )
    ),
    deleteInstitution: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.deleteInstitution(req.params.id),
        `${label} institution deleted`,
        200
      )
    ),
    listInitiatives: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listAdminInitiatives(req.query),
        `Admin ${label.toLowerCase()} initiatives fetched`,
        200
      )
    ),
    createInitiative: wrap(async (req, res) =>
      sendSuccess(
        res,
        { initiative: await service.createInitiative(req.body, req.user.id) },
        `${label} initiative created successfully`,
        201
      )
    ),
    updateInitiative: wrap(async (req, res) =>
      sendSuccess(
        res,
        { initiative: await service.updateInitiative(req.params.id, req.body, req.user.id) },
        `${label} initiative updated successfully`,
        200
      )
    ),
    verifyInitiative: wrap(async (req, res) =>
      sendSuccess(
        res,
        {
          initiative: await service.verifyInitiative(
            req.params.id,
            req.body.verificationStatus,
            req.user.id
          ),
        },
        `${label} initiative verification updated`,
        200
      )
    ),
    updateInitiativeStatus: wrap(async (req, res) =>
      sendSuccess(
        res,
        {
          initiative: await service.setInitiativeStatus(req.params.id, req.body.isActive, req.user.id),
        },
        `${label} initiative status updated`,
        200
      )
    ),
    deleteInitiative: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.deleteInitiative(req.params.id),
        `${label} initiative deleted`,
        200
      )
    ),
    listReports: wrap(async (req, res) =>
      sendSuccess(
        res,
        await service.listAdminReports(req.query),
        `Admin ${label.toLowerCase()} reports fetched`,
        200
      )
    ),
    createReport: wrap(async (req, res) =>
      sendSuccess(
        res,
        { report: await service.createReport(req.body, req.user.id) },
        `${label} report created successfully`,
        201
      )
    ),
    updateReport: wrap(async (req, res) =>
      sendSuccess(
        res,
        { report: await service.updateReport(req.params.id, req.body, req.user.id) },
        `${label} report updated successfully`,
        200
      )
    ),
    publishReport: wrap(async (req, res) =>
      sendSuccess(
        res,
        { report: await service.publishReport(req.params.id, req.user.id) },
        `${label} report published successfully`,
        200
      )
    ),
    archiveReport: wrap(async (req, res) =>
      sendSuccess(
        res,
        { report: await service.archiveReport(req.params.id, req.user.id) },
        `${label} report archived successfully`,
        200
      )
    ),
    deleteReport: wrap(async (req, res) =>
      sendSuccess(res, await service.deleteReport(req.params.id), `${label} report deleted`, 200)
    ),
  };
}

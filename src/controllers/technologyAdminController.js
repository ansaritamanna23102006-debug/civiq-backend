import {
  archiveTechReport,
  createTechCategory,
  createTechInitiative,
  createTechOrganization,
  createTechReport,
  deleteTechCategory,
  deleteTechInitiative,
  deleteTechOrganization,
  deleteTechReport,
  listAdminTechCategories,
  listAdminTechInitiatives,
  listAdminTechOrganizations,
  listAdminTechReports,
  publishTechReport,
  setTechInitiativeStatus,
  setTechOrganizationStatus,
  updateTechCategory,
  updateTechInitiative,
  updateTechOrganization,
  updateTechReport,
  verifyTechInitiative,
  verifyTechOrganization,
} from "../services/technologyAdminService.js";
import { initializeTechnologyIndicators } from "../services/technologyIndicatorService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function initIndicators(req, res, next) {
  try {
    const result = await initializeTechnologyIndicators(req.user.id);
    return sendSuccess(res, result, "Technology indicator definitions initialized", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminCategories(req, res, next) {
  try {
    const categories = await listAdminTechCategories(req.query);
    return sendSuccess(res, { categories }, "Admin technology categories fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminCategory(req, res, next) {
  try {
    const category = await createTechCategory(req.body);
    return sendSuccess(res, { category }, "Technology category created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminCategory(req, res, next) {
  try {
    const category = await updateTechCategory(req.params.id, req.body);
    return sendSuccess(res, { category }, "Technology category updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function removeAdminCategory(req, res, next) {
  try {
    const result = await deleteTechCategory(req.params.id);
    return sendSuccess(res, result, "Technology category deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminOrganizations(req, res, next) {
  try {
    const data = await listAdminTechOrganizations(req.query);
    return sendSuccess(res, data, "Admin technology organizations fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminOrganization(req, res, next) {
  try {
    const organization = await createTechOrganization(req.body, req.user.id);
    return sendSuccess(res, { organization }, "Technology organization created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminOrganization(req, res, next) {
  try {
    const organization = await updateTechOrganization(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { organization }, "Technology organization updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyAdminOrganization(req, res, next) {
  try {
    const organization = await verifyTechOrganization(
      req.params.id,
      req.body.verificationStatus,
      req.user.id
    );
    return sendSuccess(
      res,
      { organization },
      "Technology organization verification updated",
      200
    );
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminOrganizationStatus(req, res, next) {
  try {
    const organization = await setTechOrganizationStatus(
      req.params.id,
      req.body.isActive,
      req.user.id
    );
    return sendSuccess(res, { organization }, "Technology organization status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function removeAdminOrganization(req, res, next) {
  try {
    const result = await deleteTechOrganization(req.params.id);
    return sendSuccess(res, result, "Technology organization deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminInitiatives(req, res, next) {
  try {
    const data = await listAdminTechInitiatives(req.query);
    return sendSuccess(res, data, "Admin technology initiatives fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminInitiative(req, res, next) {
  try {
    const initiative = await createTechInitiative(req.body, req.user.id);
    return sendSuccess(res, { initiative }, "Technology initiative created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminInitiative(req, res, next) {
  try {
    const initiative = await updateTechInitiative(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { initiative }, "Technology initiative updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyAdminInitiative(req, res, next) {
  try {
    const initiative = await verifyTechInitiative(
      req.params.id,
      req.body.verificationStatus,
      req.user.id
    );
    return sendSuccess(res, { initiative }, "Technology initiative verification updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminInitiativeStatus(req, res, next) {
  try {
    const initiative = await setTechInitiativeStatus(req.params.id, req.body.isActive, req.user.id);
    return sendSuccess(res, { initiative }, "Technology initiative status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function removeAdminInitiative(req, res, next) {
  try {
    const result = await deleteTechInitiative(req.params.id);
    return sendSuccess(res, result, "Technology initiative deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminReports(req, res, next) {
  try {
    const data = await listAdminTechReports(req.query);
    return sendSuccess(res, data, "Admin technology reports fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminReport(req, res, next) {
  try {
    const report = await createTechReport(req.body, req.user.id);
    return sendSuccess(res, { report }, "Technology report created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminReport(req, res, next) {
  try {
    const report = await updateTechReport(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { report }, "Technology report updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function publishAdminReport(req, res, next) {
  try {
    const report = await publishTechReport(req.params.id, req.user.id);
    return sendSuccess(res, { report }, "Technology report published successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function archiveAdminReport(req, res, next) {
  try {
    const report = await archiveTechReport(req.params.id, req.user.id);
    return sendSuccess(res, { report }, "Technology report archived successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function removeAdminReport(req, res, next) {
  try {
    const result = await deleteTechReport(req.params.id);
    return sendSuccess(res, result, "Technology report deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

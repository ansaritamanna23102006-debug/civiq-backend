import {
  archiveEconomicReport,
  createBusinessProfile,
  createEconomicReport,
  createSector,
  createTradeRecord,
  deleteEconomyCategory,
  publishEconomicReport,
  setBusinessStatus,
  setSectorStatus,
  updateBusinessProfile,
  updateEconomicReport,
  updateSector,
  updateTradeRecord,
  verifyBusinessProfile,
  verifyTradeRecord,
} from "../services/economyAdminService.js";
import { initializeEconomyIndicators } from "../services/economyIndicatorService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function initIndicators(req, res, next) {
  try {
    const result = await initializeEconomyIndicators(req.user.id);
    return sendSuccess(res, result, "Economic indicator definitions initialized", 200);
  } catch (err) {
    return next(err);
  }
}

export async function removeEconomyCategory(req, res, next) {
  try {
    const result = await deleteEconomyCategory(req.params.id);
    return sendSuccess(res, result, "Economy category deleted", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminSector(req, res, next) {
  try {
    const sector = await createSector(req.body, req.user.id);
    return sendSuccess(res, { sector }, "Industry sector created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminSector(req, res, next) {
  try {
    const sector = await updateSector(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { sector }, "Industry sector updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminSectorStatus(req, res, next) {
  try {
    const sector = await setSectorStatus(req.params.id, req.body.isActive, req.user.id);
    return sendSuccess(res, { sector }, "Industry sector status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminBusiness(req, res, next) {
  try {
    const business = await createBusinessProfile(req.body, req.user.id);
    return sendSuccess(res, { business }, "Business profile created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminBusiness(req, res, next) {
  try {
    const business = await updateBusinessProfile(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { business }, "Business profile updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyAdminBusiness(req, res, next) {
  try {
    const business = await verifyBusinessProfile(
      req.params.id,
      req.body.verificationStatus,
      req.user.id
    );
    return sendSuccess(res, { business }, "Business profile verification updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminBusinessStatus(req, res, next) {
  try {
    const business = await setBusinessStatus(req.params.id, req.body.isActive, req.user.id);
    return sendSuccess(res, { business }, "Business profile status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminTrade(req, res, next) {
  try {
    const record = await createTradeRecord(req.body, req.user.id);
    return sendSuccess(res, { record }, "Trade record created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminTrade(req, res, next) {
  try {
    const record = await updateTradeRecord(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { record }, "Trade record updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyAdminTrade(req, res, next) {
  try {
    const record = await verifyTradeRecord(req.params.id, req.body.verificationStatus, req.user.id);
    return sendSuccess(res, { record }, "Trade record verification updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminReport(req, res, next) {
  try {
    const report = await createEconomicReport(req.body, req.user.id);
    return sendSuccess(res, { report }, "Economic report draft created", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminReport(req, res, next) {
  try {
    const report = await updateEconomicReport(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { report }, "Economic report updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function publishAdminReport(req, res, next) {
  try {
    const report = await publishEconomicReport(req.params.id, req.user.id);
    return sendSuccess(res, { report }, "Economic report published", 200);
  } catch (err) {
    return next(err);
  }
}

export async function archiveAdminReport(req, res, next) {
  try {
    const report = await archiveEconomicReport(req.params.id, req.user.id);
    return sendSuccess(res, { report }, "Economic report archived", 200);
  } catch (err) {
    return next(err);
  }
}

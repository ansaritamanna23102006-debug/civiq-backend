import { getIndiaMacro } from "../integrations/imf/imf.service.js";
import {
  getAvailableStatesFromDashboard,
  getDashboardCategories,
  getDashboardHighlights,
  getDashboardOverview,
  getDashboardSummary,
  getDashboardTrends,
  getRecentVerifiedUpdates,
} from "../services/dashboardService.js";
import { getLiveMacroIndicators } from "../services/liveMacroService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function getOverview(_req, res, next) {
  try {
    const overview = await getDashboardOverview();
    return sendSuccess(res, overview, "India dashboard overview fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getSummary(_req, res, next) {
  try {
    const summary = await getDashboardSummary();
    return sendSuccess(res, summary, "India dashboard summary fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getHighlights(_req, res, next) {
  try {
    const highlights = await getDashboardHighlights();
    return sendSuccess(res, { highlights }, "Dashboard highlights fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getTrends(_req, res, next) {
  try {
    const trends = await getDashboardTrends();
    return sendSuccess(res, { trends }, "National indicator trends fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategories(_req, res, next) {
  try {
    const categories = await getDashboardCategories();
    return sendSuccess(res, { categories }, "Indicator categories fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getRecentUpdates(_req, res, next) {
  try {
    const updates = await getRecentVerifiedUpdates();
    return sendSuccess(res, { updates }, "Recent verified updates fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getStates(_req, res, next) {
  try {
    const states = await getAvailableStatesFromDashboard();
    return sendSuccess(res, { states }, "Available states fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getLiveMacro(_req, res, next) {
  try {
    const liveMacro = await getLiveMacroIndicators();
    return sendSuccess(res, liveMacro, "Live India macroeconomic indicators fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getMacro(_req, res, next) {
  try {
    const macro = await getIndiaMacro();
    return sendSuccess(res, macro, "India macro indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

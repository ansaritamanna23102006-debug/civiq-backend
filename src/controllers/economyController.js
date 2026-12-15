import {
  getEconomicIndicatorDetailBySlug,
  getEconomicTrends,
  listVerifiedEconomicIndicators,
} from "../services/economyIndicatorService.js";
import {
  getEconomyCategoriesWithCounts,
  getEconomyHighlights,
  getEconomyOverview,
  getRecentEconomyUpdates,
} from "../services/economyService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function getOverview(_req, res, next) {
  try {
    const overview = await getEconomyOverview();
    return sendSuccess(res, overview, "Economy overview fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getHighlights(_req, res, next) {
  try {
    const highlights = await getEconomyHighlights();
    return sendSuccess(res, { highlights }, "Economy highlights fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategories(_req, res, next) {
  try {
    const categories = await getEconomyCategoriesWithCounts();
    return sendSuccess(res, { categories }, "Economy categories fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getTrends(req, res, next) {
  try {
    const trends = await getEconomicTrends(req.query);
    return sendSuccess(res, { trends }, "Economic trends fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listIndicators(req, res, next) {
  try {
    const data = await listVerifiedEconomicIndicators(req.query);
    return sendSuccess(res, data, "Economic indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getIndicatorDetail(req, res, next) {
  try {
    const data = await getEconomicIndicatorDetailBySlug(req.params.slug);
    return sendSuccess(res, data, "Economic indicator details fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getUpdates(_req, res, next) {
  try {
    const updates = await getRecentEconomyUpdates();
    return sendSuccess(res, { updates }, "Recent economic updates fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

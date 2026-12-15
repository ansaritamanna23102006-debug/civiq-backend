import {
  compareIndicatorNationalAndStates,
  getIndicatorDetailBySlug,
  getIndicatorHistory,
  getIndicatorsByCategorySlug,
  getIndicatorStateObservations,
  listIndicatorCategoriesWithCounts,
  listPublicIndicators,
} from "../services/indicatorService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listIndicators(req, res, next) {
  try {
    const data = await listPublicIndicators(req.query);
    return sendSuccess(res, data, "Indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listCategories(_req, res, next) {
  try {
    const categories = await listIndicatorCategoriesWithCounts();
    return sendSuccess(res, { categories }, "Indicator categories fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategoryIndicators(req, res, next) {
  try {
    const data = await getIndicatorsByCategorySlug(req.params.slug, req.query);
    return sendSuccess(res, data, "Category indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getIndicatorDetail(req, res, next) {
  try {
    const data = await getIndicatorDetailBySlug(req.params.slug);
    return sendSuccess(res, data, "Indicator details fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getHistory(req, res, next) {
  try {
    const data = await getIndicatorHistory(req.params.slug, req.query);
    return sendSuccess(res, data, "Indicator historical observations fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getStateObservations(req, res, next) {
  try {
    const data = await getIndicatorStateObservations(req.params.slug, req.query);
    return sendSuccess(res, data, "Indicator state observations fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function compareIndicator(req, res, next) {
  try {
    const data = await compareIndicatorNationalAndStates(req.params.slug, req.query);
    return sendSuccess(res, data, "Indicator comparison fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

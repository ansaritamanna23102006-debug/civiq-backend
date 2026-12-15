import {
  getTechnologyIndicatorDetailBySlug,
  getTechnologyIndicatorHistoryBySlug,
  listVerifiedTechnologyIndicators,
} from "../services/technologyIndicatorService.js";
import {
  getPublicTechCategoryBySlug,
  getTechnologyCategoriesWithCounts,
  getTechnologyOverview,
  searchPublicTechnology,
} from "../services/technologyService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function getOverview(_req, res, next) {
  try {
    const overview = await getTechnologyOverview();
    return sendSuccess(res, overview, "Technology overview fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategories(_req, res, next) {
  try {
    const categories = await getTechnologyCategoriesWithCounts();
    return sendSuccess(res, { categories }, "Technology categories fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategoryDetail(req, res, next) {
  try {
    const data = await getPublicTechCategoryBySlug(req.params.slug, req.query);
    return sendSuccess(res, data, "Technology category details fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listIndicators(req, res, next) {
  try {
    const data = await listVerifiedTechnologyIndicators(req.query);
    return sendSuccess(res, data, "Technology indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getIndicatorDetail(req, res, next) {
  try {
    const data = await getTechnologyIndicatorDetailBySlug(req.params.slug);
    return sendSuccess(res, data, "Technology indicator details fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getIndicatorHistory(req, res, next) {
  try {
    const data = await getTechnologyIndicatorHistoryBySlug(req.params.slug, req.query);
    return sendSuccess(res, data, "Technology indicator history fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function searchTechnology(req, res, next) {
  try {
    const data = await searchPublicTechnology(req.query);
    return sendSuccess(res, data, "Technology search results fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

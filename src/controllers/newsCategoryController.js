import {
  createCategory,
  deleteCategory,
  getActiveCategoryBySlug,
  listActiveCategoriesWithCounts,
  updateCategory,
} from "../services/newsCategoryService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listCategories(_req, res, next) {
  try {
    const categories = await listActiveCategoriesWithCounts();
    return sendSuccess(res, { categories }, "News categories fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getCategoryBySlug(req, res, next) {
  try {
    const category = await getActiveCategoryBySlug(req.params.slug);
    return sendSuccess(res, { category }, "News category fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createNewsCategory(req, res, next) {
  try {
    const category = await createCategory(req.body);
    return sendSuccess(res, { category }, "News category created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateNewsCategory(req, res, next) {
  try {
    const category = await updateCategory(req.params.id, req.body);
    return sendSuccess(res, { category }, "News category updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function deleteNewsCategory(req, res, next) {
  try {
    const result = await deleteCategory(req.params.id);
    return sendSuccess(res, result, "News category deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

import {
  archiveArticle,
  createDraftArticle,
  deleteArticle,
  listAdminArticles,
  publishArticle,
  updateArticle,
  verifyArticle,
} from "../services/newsAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listAdminNews(req, res, next) {
  try {
    const data = await listAdminArticles(req.query);
    return sendSuccess(res, data, "Admin news articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createNews(req, res, next) {
  try {
    const article = await createDraftArticle(req.body, req.user.id);
    return sendSuccess(res, { article }, "News draft created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateNews(req, res, next) {
  try {
    const article = await updateArticle(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { article }, "News article updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function publishNews(req, res, next) {
  try {
    const article = await publishArticle(req.params.id, req.user.id);
    return sendSuccess(res, { article }, "News article published successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyNews(req, res, next) {
  try {
    const article = await verifyArticle(req.params.id, req.body.verificationStatus, req.user.id);
    return sendSuccess(res, { article }, "News verification status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function archiveNews(req, res, next) {
  try {
    const article = await archiveArticle(req.params.id, req.user.id);
    return sendSuccess(res, { article }, "News article archived successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function deleteNews(req, res, next) {
  try {
    const result = await deleteArticle(req.params.id, req.user.id);
    const message = result.archived
      ? "Published news article archived safely"
      : "News article deleted permanently";
    return sendSuccess(res, result, message, 200);
  } catch (err) {
    return next(err);
  }
}

import {
  getFeaturedPublishedNews,
  getLatestPublishedNews,
  getPublishedArticleBySlug,
  getPublishedNewsByCategorySlug,
  getRelatedPublishedArticles,
  listPublishedNews,
} from "../services/newsService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listNews(req, res, next) {
  try {
    const data = await listPublishedNews(req.query);
    return sendSuccess(res, data, "News articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getFeaturedNews(req, res, next) {
  try {
    const data = await getFeaturedPublishedNews(req.query);
    return sendSuccess(res, data, "Featured news articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getLatestNews(req, res, next) {
  try {
    const data = await getLatestPublishedNews(req.query);
    return sendSuccess(res, data, "Latest news articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getNewsByCategorySlug(req, res, next) {
  try {
    const data = await getPublishedNewsByCategorySlug(req.params.slug, req.query);
    return sendSuccess(res, data, "Category news articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getNewsBySlug(req, res, next) {
  try {
    const article = await getPublishedArticleBySlug(req.params.slug);
    return sendSuccess(res, { article }, "News article fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getRelatedNews(req, res, next) {
  try {
    const articles = await getRelatedPublishedArticles(req.params.slug);
    return sendSuccess(res, { articles }, "Related news articles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

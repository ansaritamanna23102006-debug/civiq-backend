import {
  getFeaturedBusinesses,
  getVerifiedBusinessBySlug,
  listVerifiedBusinesses,
} from "../services/businessService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listBusinesses(req, res, next) {
  try {
    const data = await listVerifiedBusinesses(req.query);
    return sendSuccess(res, data, "Business profiles fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listFeaturedBusinesses(_req, res, next) {
  try {
    const businesses = await getFeaturedBusinesses();
    return sendSuccess(res, { businesses }, "Featured business profiles fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getBusinessDetail(req, res, next) {
  try {
    const business = await getVerifiedBusinessBySlug(req.params.slug);
    return sendSuccess(res, { business }, "Business profile fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

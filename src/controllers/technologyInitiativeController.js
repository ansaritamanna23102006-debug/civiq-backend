import {
  getFeaturedInitiatives,
  getPublicInitiativeBySlug,
  listPublicInitiatives,
} from "../services/technologyInitiativeService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listInitiatives(req, res, next) {
  try {
    const data = await listPublicInitiatives(req.query);
    return sendSuccess(res, data, "Technology initiatives fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listFeaturedInitiatives(_req, res, next) {
  try {
    const initiatives = await getFeaturedInitiatives();
    return sendSuccess(res, { initiatives }, "Featured technology initiatives fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getInitiativeDetail(req, res, next) {
  try {
    const initiative = await getPublicInitiativeBySlug(req.params.slug);
    return sendSuccess(res, { initiative }, "Technology initiative fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

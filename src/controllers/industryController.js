import { getActiveSectorBySlug, listActiveSectors } from "../services/industryService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listSectors(req, res, next) {
  try {
    const data = await listActiveSectors(req.query);
    return sendSuccess(res, data, "Industry sectors fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getSectorDetail(req, res, next) {
  try {
    const data = await getActiveSectorBySlug(req.params.slug);
    return sendSuccess(res, data, "Industry sector fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

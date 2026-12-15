import {
  getPublicTechReportBySlug,
  listPublicTechReports,
} from "../services/technologyReportService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listReports(req, res, next) {
  try {
    const data = await listPublicTechReports(req.query);
    return sendSuccess(res, data, "Technology reports fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getReportDetail(req, res, next) {
  try {
    const data = await getPublicTechReportBySlug(req.params.slug);
    return sendSuccess(res, data, "Technology report fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

import {
  getPublishedEconomicReportBySlug,
  listPublishedEconomicReports,
} from "../services/economicReportService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listReports(req, res, next) {
  try {
    const data = await listPublishedEconomicReports(req.query);
    return sendSuccess(res, data, "Economic reports fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getReportDetail(req, res, next) {
  try {
    const data = await getPublishedEconomicReportBySlug(req.params.slug);
    return sendSuccess(res, data, "Economic report fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

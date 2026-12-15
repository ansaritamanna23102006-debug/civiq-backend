import {
  getPublicOrganizationBySlug,
  listPublicOrganizations,
} from "../services/technologyOrganizationService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listOrganizations(req, res, next) {
  try {
    const data = await listPublicOrganizations(req.query);
    return sendSuccess(res, data, "Technology organizations fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getOrganizationDetail(req, res, next) {
  try {
    const organization = await getPublicOrganizationBySlug(req.params.slug);
    return sendSuccess(res, { organization }, "Technology organization fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

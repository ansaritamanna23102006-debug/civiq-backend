import {
  getVerifiedMapStateDetail,
  listVerifiedMapStates,
} from "../services/verifiedMapService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listVerifiedMapStatesCtrl(req, res, next) {
  try {
    const data = await listVerifiedMapStates(req.query);
    return sendSuccess(res, data, "Verified 36 Indian States and UTs loaded", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getVerifiedMapStateDetailCtrl(req, res, next) {
  try {
    const data = await getVerifiedMapStateDetail(req.params.stateCode);
    return sendSuccess(res, data, "Verified jurisdiction audit detail loaded", 200);
  } catch (err) {
    return next(err);
  }
}

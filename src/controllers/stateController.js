import {
  compareStates,
  getIndicatorsForState,
  listAvailableStates,
} from "../services/stateComparisonService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function listStates(_req, res, next) {
  try {
    const states = await listAvailableStates();
    return sendSuccess(res, { states }, "States fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getStateIndicators(req, res, next) {
  try {
    const indicators = await getIndicatorsForState(req.params.stateCode, req.query);
    return sendSuccess(
      res,
      { stateCode: req.params.stateCode, indicators },
      "State indicators fetched successfully",
      200
    );
  } catch (err) {
    return next(err);
  }
}

export async function compareStatesHandler(req, res, next) {
  try {
    const data = await compareStates(req.query);
    return sendSuccess(res, data, "State comparison fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

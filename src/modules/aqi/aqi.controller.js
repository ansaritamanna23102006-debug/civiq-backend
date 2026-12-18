import { sendSuccess } from "../../utils/apiResponse.js";
import { listLocationsCatalogue } from "./aqi.locations.js";
import {
  auditNationalLocationCoverage,
  compareCitiesAirQuality,
  getCityAirQuality,
  getNationalAqiOverview,
} from "./aqi.service.js";
import {
  validateAqiCityQuery,
  validateAqiCompareQuery,
  validateAqiLocationsQuery,
} from "./aqi.validation.js";

export async function getCityAqiController(req, res, next) {
  try {
    const query = validateAqiCityQuery(req.query);
    const data = await getCityAirQuality(query);
    sendSuccess(res, data, "City air quality fetched successfully", 200);
  } catch (err) {
    next(err);
  }
}

export async function listAqiLocationsController(req, res, next) {
  try {
    const query = validateAqiLocationsQuery(req.query);
    const data = listLocationsCatalogue(query);
    sendSuccess(res, data, "India AQI locations catalogue loaded", 200);
  } catch (err) {
    next(err);
  }
}

export async function compareCitiesAqiController(req, res, next) {
  try {
    const citySpecs = validateAqiCompareQuery(req.query);
    const data = await compareCitiesAirQuality(citySpecs);
    sendSuccess(res, data, "City AQI comparison completed", 200);
  } catch (err) {
    next(err);
  }
}

export async function getAqiOverviewController(_req, res, next) {
  try {
    const data = await getNationalAqiOverview();
    sendSuccess(res, data, "National AQI overview loaded", 200);
  } catch (err) {
    next(err);
  }
}

export async function getAqiAuditController(_req, res, next) {
  try {
    const data = await auditNationalLocationCoverage();
    sendSuccess(res, data, "Controlled national AQI location audit completed", 200);
  } catch (err) {
    next(err);
  }
}

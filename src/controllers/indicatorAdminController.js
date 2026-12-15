import {
  createDataSource,
  deleteDataSource,
  listDataSources,
  updateDataSource,
} from "../services/dataSourceService.js";
import {
  createIndicator,
  createObservation,
  listAdminIndicators,
  listAdminObservations,
  setIndicatorFeatured,
  updateIndicator,
  updateObservation,
  verifyObservation,
} from "../services/indicatorAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function createAdminIndicator(req, res, next) {
  try {
    const indicator = await createIndicator(req.body, req.user.id);
    return sendSuccess(res, { indicator }, "Indicator created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminIndicator(req, res, next) {
  try {
    const indicator = await updateIndicator(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { indicator }, "Indicator updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function featureAdminIndicator(req, res, next) {
  try {
    const indicator = await setIndicatorFeatured(req.params.id, req.body.isFeatured, req.user.id);
    return sendSuccess(res, { indicator }, "Indicator featured status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAllAdminIndicators(req, res, next) {
  try {
    const data = await listAdminIndicators(req.query);
    return sendSuccess(res, data, "Admin indicators fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminObservation(req, res, next) {
  try {
    const observation = await createObservation(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { observation }, "Indicator observation created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminObservation(req, res, next) {
  try {
    const observation = await updateObservation(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { observation }, "Indicator observation updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function verifyAdminObservation(req, res, next) {
  try {
    const observation = await verifyObservation(
      req.params.id,
      req.body.verificationStatus,
      req.user.id
    );
    return sendSuccess(res, { observation }, "Observation verification status updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function listAllAdminObservations(req, res, next) {
  try {
    const data = await listAdminObservations(req.query);
    return sendSuccess(res, data, "Admin observations fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminDataSource(req, res, next) {
  try {
    const dataSource = await createDataSource(req.body, req.user.id);
    return sendSuccess(res, { dataSource }, "Data source created successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function listAllAdminDataSources(req, res, next) {
  try {
    const dataSources = await listDataSources(req.query);
    return sendSuccess(res, { dataSources }, "Data sources fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminDataSource(req, res, next) {
  try {
    const dataSource = await updateDataSource(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { dataSource }, "Data source updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function deleteAdminDataSource(req, res, next) {
  try {
    const result = await deleteDataSource(req.params.id);
    return sendSuccess(res, result, "Data source deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
}

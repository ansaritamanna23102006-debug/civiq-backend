import express from "express";
import {
  compareCitiesAqiController,
  getAqiAuditController,
  getAqiOverviewController,
  getCityAqiController,
  listAqiLocationsController,
} from "./aqi.controller.js";

const router = express.Router();

router.get("/locations", listAqiLocationsController);
router.get("/overview", getAqiOverviewController);
router.get("/audit", getAqiAuditController);
router.get("/compare", compareCitiesAqiController);
router.get("/", getCityAqiController);

export default router;

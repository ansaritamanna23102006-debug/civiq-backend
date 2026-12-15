import { Router } from "express";
import env from "../config/env.js";
import { getDatabaseStatus, isDatabaseConnected } from "../config/db.js";
import { sendError, sendSuccess } from "../utils/apiResponse.js";

const router = Router();

function buildHealthPayload(dbConnected, dbStatus) {
  return {
    apiStatus: dbConnected ? "ok" : "degraded",
    serverStatus: "running",
    database: dbStatus,
    environment: env.nodeEnv,
  };
}

router.get("/live", (_req, res) =>
  sendSuccess(
    res,
    { apiStatus: "ok", serverStatus: "running", environment: env.nodeEnv },
    "Process is alive",
    200
  )
);

router.get("/ready", (_req, res) => {
  const dbConnected = isDatabaseConnected();
  const payload = buildHealthPayload(dbConnected, getDatabaseStatus());
  if (!dbConnected) return sendError(res, "Database is unavailable", 503, { data: payload });
  return sendSuccess(res, payload, "API is ready", 200);
});

router.get("/", (_req, res) => {
  const dbConnected = isDatabaseConnected();
  const dbStatus = getDatabaseStatus();
  const payload = buildHealthPayload(dbConnected, dbStatus);

  if (!dbConnected) {
    return sendError(res, "Database is unavailable", 503, { data: payload });
  }

  return sendSuccess(res, payload, "API is running", 200);
});

export default router;

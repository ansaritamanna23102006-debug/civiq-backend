import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import env from "./config/env.js";
import corsOptions from "./config/cors.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import newsRoutes from "./routes/newsRoutes.js";
import newsAdminRoutes from "./routes/newsAdminRoutes.js";
import newsCategoryRoutes from "./routes/newsCategoryRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import indicatorRoutes from "./routes/indicatorRoutes.js";
import indicatorAdminRoutes from "./routes/indicatorAdminRoutes.js";
import stateRoutes from "./routes/stateRoutes.js";
import economyRoutes from "./routes/economyRoutes.js";
import economyAdminRoutes from "./routes/economyAdminRoutes.js";
import technologyRoutes from "./routes/technologyRoutes.js";
import technologyAdminRoutes from "./routes/technologyAdminRoutes.js";
import educationRoutes from "./routes/educationRoutes.js";
import educationAdminRoutes from "./routes/educationAdminRoutes.js";
import healthcareRoutes from "./routes/healthcareRoutes.js";
import healthcareAdminRoutes from "./routes/healthcareAdminRoutes.js";
import environmentRoutes from "./routes/environmentRoutes.js";
import environmentAdminRoutes from "./routes/environmentAdminRoutes.js";
import politicsRoutes from "./routes/politicsRoutes.js";
import politicsAdminRoutes from "./routes/politicsAdminRoutes.js";
import manifestoRoutes from "./routes/manifestoRoutes.js";
import promiseRoutes from "./routes/promiseRoutes.js";
import factCheckRoutes from "./routes/factCheckRoutes.js";
import {
  evidenceAdminRouter,
  factCheckAdminRouter,
  manifestoAdminRouter,
  promiseAdminRouter,
} from "./routes/manifestoAdminRoutes.js";
import rankingRoutes from "./routes/rankingRoutes.js";
import comparisonRoutes from "./routes/comparisonRoutes.js";
import {
  rankingAdminRouter,
  rankingCategoryAdminRouter,
  rankingEntryAdminRouter,
  rankingMethodologyAdminRouter,
} from "./routes/rankingAdminRoutes.js";
import {
  constitutionRouter,
  historyRouter,
  institutionRouter,
  knowledgeRouter,
} from "./routes/knowledgeRoutes.js";
import mapRoutes from "./routes/mapRoutes.js";
import civicSenseRoutes from "./modules/civicSense/civicSense.routes.js";
import {
  constitutionAdminRouter,
  historyAdminRouter,
  institutionAdminRouter,
  knowledgeAdminRouter,
  mapAdminRouter,
} from "./routes/knowledgeAdminRoutes.js";
import notFoundMiddleware from "./middlewares/notFoundMiddleware.js";
import errorMiddleware from "./middlewares/errorMiddleware.js";
import { sendError, sendSuccess } from "./utils/apiResponse.js";
import logger from "./utils/logger.js";

const app = express();

if (env.nodeEnv === "production") {
  app.set("trust proxy", 1);
}
app.disable("x-powered-by");

app.use(helmet());
app.use(cors(corsOptions));
app.use((req, res, next) => {
  const incomingId = req.get("x-request-id");
  req.id =
    incomingId && /^[A-Za-z0-9_-]{8,64}$/.test(incomingId) ? incomingId : randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

function hasUnsafeKey(val, depth = 0) {
  if (!val || typeof val !== "object" || depth > 12) return false;
  if (Array.isArray(val)) return val.some((item) => hasUnsafeKey(item, depth + 1));
  for (const key of Object.keys(val)) {
    if (key.startsWith("$") || key === "__proto__" || key === "constructor" || key === "prototype") {
      return true;
    }
    if (hasUnsafeKey(val[key], depth + 1)) return true;
  }
  return false;
}

app.use((req, res, next) => {
  if (hasUnsafeKey(req.query) || hasUnsafeKey(req.params) || hasUnsafeKey(req.body)) {
    return sendError(res, "Invalid query or payload operator key", 400);
  }
  return next();
});

if (env.nodeEnv !== "test") {
  app.use(morgan(env.nodeEnv === "production" ? "combined" : "short", { stream: logger.stream }));
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === "test" ? 1000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    req.path === "/health" ||
    req.path === "/health/live" ||
    req.path === "/health/ready" ||
    req.path === "/auth/login" ||
    req.path === "/auth/register" ||
    req.path === "/users/me/password",
  handler: (_req, res) => sendError(res, "Too many requests, please try again later.", 429),
});

export const expensiveReadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === "test" ? 1000 : 90,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    sendError(res, "Too many search or comparison requests, please try again later.", 429),
});

app.use(env.apiPrefix, apiLimiter);
app.use(`${env.apiPrefix}/comparisons`, expensiveReadRateLimiter);
app.use(`${env.apiPrefix}/map/compare`, expensiveReadRateLimiter);
app.use(`${env.apiPrefix}/knowledge/search`, expensiveReadRateLimiter);
app.use(`${env.apiPrefix}/constitution/search`, expensiveReadRateLimiter);
app.use(`${env.apiPrefix}/history/search`, expensiveReadRateLimiter);
app.get("/", (_req, res) =>
  sendSuccess(
    res,
    {
      service: "civiq-backend",
      apiPrefix: env.apiPrefix,
      health: `${env.apiPrefix}/health/ready`,
    },
    "CIVIQ Backend API is running"
  )
);
app.use(`${env.apiPrefix}/health`, healthRoutes);
app.use(`${env.apiPrefix}/auth`, authRoutes);
app.use(`${env.apiPrefix}/users`, userRoutes);
app.use(`${env.apiPrefix}/news`, newsRoutes);
app.use(`${env.apiPrefix}/admin/news`, newsAdminRoutes);
app.use(`${env.apiPrefix}/admin/economy`, economyAdminRoutes);
app.use(`${env.apiPrefix}/admin/technology`, technologyAdminRoutes);
app.use(`${env.apiPrefix}/admin/education`, educationAdminRoutes);
app.use(`${env.apiPrefix}/admin/healthcare`, healthcareAdminRoutes);
app.use(`${env.apiPrefix}/admin/environment`, environmentAdminRoutes);
app.use(`${env.apiPrefix}/admin/politics`, politicsAdminRoutes);
app.use(`${env.apiPrefix}/admin/manifestos`, manifestoAdminRouter);
app.use(`${env.apiPrefix}/admin/promises`, promiseAdminRouter);
app.use(`${env.apiPrefix}/admin/evidence`, evidenceAdminRouter);
app.use(`${env.apiPrefix}/admin/fact-checks`, factCheckAdminRouter);
app.use(`${env.apiPrefix}/admin/ranking-categories`, rankingCategoryAdminRouter);
app.use(`${env.apiPrefix}/admin/ranking-methodologies`, rankingMethodologyAdminRouter);
app.use(`${env.apiPrefix}/admin/ranking-entries`, rankingEntryAdminRouter);
app.use(`${env.apiPrefix}/admin/rankings`, rankingAdminRouter);
app.use(`${env.apiPrefix}/admin/knowledge`, knowledgeAdminRouter);
app.use(`${env.apiPrefix}/admin/constitution`, constitutionAdminRouter);
app.use(`${env.apiPrefix}/admin/history`, historyAdminRouter);
app.use(`${env.apiPrefix}/admin/institutions`, institutionAdminRouter);
app.use(`${env.apiPrefix}/admin/map`, mapAdminRouter);
app.use(`${env.apiPrefix}/admin`, indicatorAdminRoutes);
app.use(`${env.apiPrefix}/categories`, newsCategoryRoutes);
app.use(`${env.apiPrefix}/dashboard`, dashboardRoutes);
app.use(`${env.apiPrefix}/indicators`, indicatorRoutes);
app.use(`${env.apiPrefix}/states`, stateRoutes);
app.use(`${env.apiPrefix}/economy`, economyRoutes);
app.use(`${env.apiPrefix}/technology`, technologyRoutes);
app.use(`${env.apiPrefix}/education`, educationRoutes);
app.use(`${env.apiPrefix}/healthcare`, healthcareRoutes);
app.use(`${env.apiPrefix}/environment`, environmentRoutes);
app.use(`${env.apiPrefix}/politics`, politicsRoutes);
app.use(`${env.apiPrefix}/manifestos`, manifestoRoutes);
app.use(`${env.apiPrefix}/promises`, promiseRoutes);
app.use(`${env.apiPrefix}/fact-checks`, factCheckRoutes);
app.use(`${env.apiPrefix}/rankings`, rankingRoutes);
app.use(`${env.apiPrefix}/comparisons`, comparisonRoutes);
app.use(`${env.apiPrefix}/knowledge`, knowledgeRouter);
app.use(`${env.apiPrefix}/constitution`, constitutionRouter);
app.use(`${env.apiPrefix}/history`, historyRouter);
app.use(`${env.apiPrefix}/institutions`, institutionRouter);
app.use(`${env.apiPrefix}/map`, mapRoutes);
app.use(`${env.apiPrefix}/ai/civic-sense`, civicSenseRoutes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;

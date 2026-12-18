import { Router } from "express";
import {
  getCategories,
  getHighlights,
  getLiveMacro,
  getMacro,
  getOverview,
  getRecentUpdates,
  getStates,
  getSummary,
  getTrends,
} from "../controllers/dashboardController.js";

const router = Router();

router.get("/overview", getOverview);
router.get("/summary", getSummary);
router.get("/highlights", getHighlights);
router.get("/trends", getTrends);
router.get("/categories", getCategories);
router.get("/recent-updates", getRecentUpdates);
router.get("/states", getStates);
router.get("/macro", getMacro);
router.get("/live-macro", getLiveMacro);

export default router;

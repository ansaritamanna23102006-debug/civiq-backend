import express from "express";
import authMiddleware from "../../middlewares/authMiddleware.js";
import {
  deleteCivicSenseConversation,
  getCivicSenseStatus,
  getCivicSenseSuggestionsController,
  postCivicSenseChat,
} from "./civicSense.controller.js";
import { civicSenseChatLimiter } from "./civicSense.rateLimit.js";

function optionalCivicAuth(req, res, next) {
  if (!req.headers.authorization) {
    return next();
  }
  return authMiddleware(req, res, next);
}

const router = express.Router();

router.get("/health", getCivicSenseStatus);
router.get("/suggestions", getCivicSenseSuggestionsController);
router.post("/chat", optionalCivicAuth, civicSenseChatLimiter, postCivicSenseChat);
router.delete("/conversations/:conversationId", optionalCivicAuth, deleteCivicSenseConversation);

export default router;

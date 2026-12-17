import { sendSuccess } from "../../utils/apiResponse.js";
import { getContextualSuggestions } from "./civicSense.context.service.js";
import { CIVIC_SENSE_META } from "./civicSense.prompt.js";
import {
  clearConversationForOwner,
  generateCivicSenseReply,
  getCivicSenseHealth,
  resolveOwnerKey,
} from "./civicSense.service.js";
import {
  sanitizeRoute,
  validateChatPayload,
  validateConversationIdParam,
} from "./civicSense.validation.js";

export async function postCivicSenseChat(req, res, next) {
  try {
    const validated = validateChatPayload(req.body, req.headers);
    const result = await generateCivicSenseReply(validated, {
      user: req.user || null,
      clientIp: req.ip || "",
    });
    sendSuccess(res, result, "Civic Sense response generated");
  } catch (error) {
    next(error);
  }
}

export async function getCivicSenseStatus(_req, res, next) {
  try {
    const health = getCivicSenseHealth();
    sendSuccess(res, health, "Civic Sense status");
  } catch (error) {
    next(error);
  }
}

export async function getCivicSenseSuggestionsController(req, res, next) {
  try {
    const currentPage = sanitizeRoute(
      typeof req.query.currentPage === "string" ? req.query.currentPage : "/"
    );
    const selectedModule =
      typeof req.query.module === "string" ? req.query.module.trim().toLowerCase() : "general";
    const suggestions = getContextualSuggestions(currentPage, selectedModule);
    sendSuccess(
      res,
      {
        assistant: CIVIC_SENSE_META,
        currentPage,
        suggestions,
      },
      "Civic Sense suggestions loaded"
    );
  } catch (error) {
    next(error);
  }
}

export async function deleteCivicSenseConversation(req, res, next) {
  try {
    const conversationId = validateConversationIdParam(req.params.conversationId);
    const rawSession = req.headers["x-civic-session"] || req.query.sessionId || "";
    const ownerKey = resolveOwnerKey({
      user: req.user || null,
      sessionId: typeof rawSession === "string" ? rawSession.trim() : "",
      clientIp: req.ip || "",
    });
    const outcome = clearConversationForOwner({ conversationId, ownerKey });
    sendSuccess(res, outcome, "Conversation state updated");
  } catch (error) {
    next(error);
  }
}

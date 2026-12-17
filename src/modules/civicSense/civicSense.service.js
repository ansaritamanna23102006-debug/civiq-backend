import crypto from "node:crypto";
import env from "../../config/env.js";
import { ApiError } from "../../utils/apiResponse.js";
import logger from "../../utils/logger.js";
import {
  getContextualSuggestions,
  matchNavigationQuery,
  retrieveCiviqContext,
} from "./civicSense.context.service.js";
import {
  buildCivicSenseSystemPrompt,
  CIVIC_SENSE_META,
  SECURITY_REFUSAL_MAP,
} from "./civicSense.prompt.js";
import { detectSecurityProbe } from "./civicSense.validation.js";

const XAI_CHAT_COMPLETIONS_URL = "https://api.x.ai/v1/chat/completions";
const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_FALLBACK_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
];

const CONVERSATION_TTL_MS = 30 * 60 * 1000;
const MAX_CONVERSATIONS = 500;
const MAX_HISTORY_MESSAGES = 12;

const conversationStore = new Map();

export function resetCivicSenseConversations() {
  conversationStore.clear();
}

export function resolveAiProviderConfig(config = env) {
  const apiKey = String(config.grokApiKey || config.geminiApiKey || "").trim();
  if (!apiKey) {
    return {
      configured: false,
      provider: null,
      model: null,
      apiKey: "",
    };
  }

  let provider = config.aiProvider && config.aiProvider !== "auto" ? config.aiProvider : null;
  if (!provider) {
    if (apiKey.startsWith("xai-")) {
      provider = "xai";
    } else if (apiKey.startsWith("AQ.") || apiKey.startsWith("AIza")) {
      provider = "gemini";
    } else {
      provider = "xai";
    }
  }

  const defaultModel = provider === "gemini" ? config.geminiModel || "gemini-3-flash-preview" : "grok-4.7";
  const requestedModel = String(config.grokModel || "").trim();
  const model =
    requestedModel && !(provider === "gemini" && requestedModel.startsWith("grok"))
      ? requestedModel
      : defaultModel;

  return {
    configured: true,
    provider,
    model,
    apiKey,
  };
}

export function redactSecrets(text, extraSecrets = []) {
  let out = String(text || "")
    .replace(/\b(xai-|AIza|AQ\.)[A-Za-z0-9._-]{10,}/g, "$1***REDACTED***")
    .replace(/(mongodb(?:\+srv)?:\/\/)([^@]+)@/gi, "$1***@");

  for (const secret of extraSecrets) {
    if (secret && typeof secret === "string" && secret.length >= 8 && out.includes(secret)) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

function pruneConversations() {
  const now = Date.now();
  for (const [id, entry] of conversationStore.entries()) {
    if (entry.expiresAt <= now) {
      conversationStore.delete(id);
    }
  }
  while (conversationStore.size >= MAX_CONVERSATIONS) {
    const oldestKey = conversationStore.keys().next().value;
    if (!oldestKey) break;
    conversationStore.delete(oldestKey);
  }
}

export function resolveOwnerKey({ user, sessionId, clientIp }) {
  if (user?.id) {
    return `user:${user.id}`;
  }
  const raw = sessionId ? `sess:${sessionId}` : `ip:${clientIp || "anonymous"}`;
  const digest = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
  return `anon:${digest}`;
}

function getOrCreateConversation({ conversationId, ownerKey }) {
  pruneConversations();

  if (conversationId) {
    const existing = conversationStore.get(conversationId);
    if (existing) {
      if (existing.ownerKey !== ownerKey) {
        throw new ApiError(403, "You do not have access to this conversation");
      }
      existing.expiresAt = Date.now() + CONVERSATION_TTL_MS;
      return existing;
    }
    const created = {
      id: conversationId,
      ownerKey,
      messages: [],
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + CONVERSATION_TTL_MS,
    };
    conversationStore.set(conversationId, created);
    return created;
  }

  const newId = `cs_${crypto.randomUUID()}`;
  const created = {
    id: newId,
    ownerKey,
    messages: [],
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + CONVERSATION_TTL_MS,
  };
  conversationStore.set(newId, created);
  return created;
}

export function clearConversationForOwner({ conversationId, ownerKey }) {
  const existing = conversationStore.get(conversationId);
  if (!existing) {
    return { cleared: false };
  }
  if (existing.ownerKey !== ownerKey) {
    throw new ApiError(403, "You do not have access to clear this conversation");
  }
  conversationStore.delete(conversationId);
  return { cleared: true, conversationId };
}

function parseProviderText(provider, payload) {
  if (!payload || typeof payload !== "object") {
    throw new ApiError(502, "Malformed response received from AI provider");
  }

  if (provider === "gemini") {
    const candidate = payload.candidates?.[0];
    const parts = candidate?.content?.parts;
    const text = Array.isArray(parts)
      ? parts
          .map((p) => (typeof p?.text === "string" ? p.text : ""))
          .join("")
          .trim()
      : "";
    if (!text) {
      throw new ApiError(502, "AI provider returned an empty response");
    }
    return text;
  }

  const text = payload.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new ApiError(502, "AI provider returned an empty response");
  }
  return text.trim();
}

async function callUpstreamAiProvider({
  providerConfig,
  systemPrompt,
  historyMessages,
  userMessage,
  fetchImpl = globalThis.fetch,
  timeoutMs = env.aiTimeoutMs,
  maxOutputTokens = env.aiMaxOutputTokens,
  retryAttempts = env.aiRetryAttempts,
}) {
  if (!providerConfig.configured) {
    throw new ApiError(503, "Civic Sense AI assistant is currently not configured");
  }

  const candidateModels =
    providerConfig.provider === "gemini"
      ? [
          providerConfig.model,
          ...GEMINI_FALLBACK_MODELS.filter((m) => m !== providerConfig.model),
        ]
      : Array.from({ length: retryAttempts + 1 }, () => providerConfig.model);

  let lastError = null;

  for (let idx = 0; idx < candidateModels.length; idx += 1) {
    const activeModel = candidateModels[idx];
    const hasMoreAttempts = idx < candidateModels.length - 1;
    const perAttemptTimeout =
      providerConfig.provider === "gemini" && hasMoreAttempts
        ? Math.min(timeoutMs, 16000)
        : timeoutMs;
    const controller = new globalThis.AbortController();
    const timer = setTimeout(() => controller.abort(), perAttemptTimeout);

    try {
      let url;
      let headers;
      let body;

      if (providerConfig.provider === "gemini") {
        url = `${GEMINI_API_BASE_URL}/${encodeURIComponent(activeModel)}:generateContent`;
        headers = {
          "Content-Type": "application/json",
          "x-goog-api-key": providerConfig.apiKey,
        };
        const contents = [
          ...historyMessages.map((msg) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: msg.content }],
          })),
          {
            role: "user",
            parts: [{ text: userMessage }],
          },
        ];
        body = JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens,
          },
        });
      } else {
        url = XAI_CHAT_COMPLETIONS_URL;
        headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${providerConfig.apiKey}`,
        };
        body = JSON.stringify({
          model: activeModel,
          messages: [
            { role: "system", content: systemPrompt },
            ...historyMessages.map((msg) => ({
              role: msg.role === "assistant" ? "assistant" : "user",
              content: msg.content,
            })),
            { role: "user", content: userMessage },
          ],
          temperature: 0.3,
          max_tokens: maxOutputTokens,
        });
      }

      const response = await fetchImpl(url, {
        method: "POST",
        headers,
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.ok) {
        let data;
        try {
          data = await response.json();
        } catch {
          throw new ApiError(502, "Invalid JSON received from AI provider");
        }
        return parseProviderText(providerConfig.provider, data);
      }

      if (response.status === 401 || response.status === 403 || response.status === 400) {
        logger.warn("Civic Sense upstream authentication/request rejection", {
          provider: providerConfig.provider,
          model: activeModel,
          status: response.status,
        });
        throw new ApiError(502, "AI service authentication or configuration error");
      }

      if (
        response.status === 429 ||
        response.status >= 500 ||
        (providerConfig.provider === "gemini" && response.status === 404)
      ) {
        const err = new ApiError(
          response.status === 429 ? 429 : 502,
          response.status === 429
            ? "Civic Sense AI service is temporarily busy. Please try again shortly."
            : "AI service is temporarily unavailable. Please try again."
        );
        lastError = err;
        if (hasMoreAttempts) {
          logger.warn("Civic Sense retrying with fallback model after upstream error", {
            provider: providerConfig.provider,
            failedModel: activeModel,
            status: response.status,
          });
          continue;
        }
        throw err;
      }

      throw new ApiError(502, "Unexpected response from AI service");
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof ApiError) {
        if (
          (error.statusCode >= 500 || error.statusCode === 429) &&
          hasMoreAttempts &&
          error.message.includes("temporarily")
        ) {
          lastError = error;
          continue;
        }
        throw error;
      }

      const isTimeout = error?.name === "AbortError";
      lastError = new ApiError(
        isTimeout ? 504 : 502,
        isTimeout
          ? "Civic Sense timed out while generating a response. Please try a shorter question."
          : "Unable to reach the AI service right now. Please try again."
      );
      if (hasMoreAttempts) {
        logger.warn("Civic Sense retrying after upstream network/timeout issue", {
          provider: providerConfig.provider,
          failedModel: activeModel,
          isTimeout,
        });
        continue;
      }
      throw lastError;
    }
  }

  throw lastError || new ApiError(502, "Civic Sense failed to generate a response");
}

export async function generateCivicSenseReply(
  validatedInput,
  { user = null, clientIp = "", fetchImpl = globalThis.fetch, contextRetriever = retrieveCiviqContext } = {}
) {
  const { message, conversationId, sessionId, context } = validatedInput;
  const ownerKey = resolveOwnerKey({ user, sessionId, clientIp });
  const conversation = getOrCreateConversation({ conversationId, ownerKey });
  const suggestions = getContextualSuggestions(context.currentPage, context.selectedModule);

  const probe = detectSecurityProbe(message);
  if (probe.isProbe) {
    const safeReply = SECURITY_REFUSAL_MAP[probe.category] || SECURITY_REFUSAL_MAP.UNSAFE_PAYLOAD;
    return {
      conversationId: conversation.id,
      assistant: CIVIC_SENSE_META,
      reply: safeReply,
      sources: [],
      relatedPages: [
        { title: "Constitution & Rights", route: "/constitution", module: "constitution" },
        { title: "Verified Data Sources", route: "/sources", module: "general" },
      ],
      suggestions,
      grounding: {
        mode: "SECURITY_GUARD",
        usedLocalData: false,
        verifiedRecordCount: 0,
        aiUsed: false,
      },
    };
  }

  const navFastMatch = matchNavigationQuery(message);
  if (navFastMatch) {
    conversation.messages.push(
      { role: "user", content: message },
      { role: "assistant", content: navFastMatch.reply }
    );
    if (conversation.messages.length > MAX_HISTORY_MESSAGES) {
      conversation.messages = conversation.messages.slice(-MAX_HISTORY_MESSAGES);
    }
    return {
      conversationId: conversation.id,
      assistant: CIVIC_SENSE_META,
      reply: navFastMatch.reply,
      sources: navFastMatch.sources,
      relatedPages: navFastMatch.relatedPages,
      suggestions,
      grounding: {
        mode: "STATIC_NAVIGATION",
        usedLocalData: true,
        verifiedRecordCount: navFastMatch.relatedPages.length,
        aiUsed: false,
      },
    };
  }

  const retrieved = await contextRetriever(message, context);
  const systemPrompt = buildCivicSenseSystemPrompt({
    context,
    responseDepth: context.responseDepth,
    retrievedSummaryText: retrieved.summaryText,
  });

  const providerConfig = resolveAiProviderConfig(env);
  const historySlice = conversation.messages.slice(-(MAX_HISTORY_MESSAGES - 2));
  const rawReply = await callUpstreamAiProvider({
    providerConfig,
    systemPrompt,
    historyMessages: historySlice,
    userMessage: `<USER_MESSAGE>\n${message}\n</USER_MESSAGE>`,
    fetchImpl,
  });

  const cleanReply = redactSecrets(rawReply, [
    env.grokApiKey,
    env.geminiApiKey,
    env.jwtAccessSecret,
    env.mongoUri,
  ]);

  conversation.messages.push(
    { role: "user", content: message },
    { role: "assistant", content: cleanReply }
  );
  if (conversation.messages.length > MAX_HISTORY_MESSAGES) {
    conversation.messages = conversation.messages.slice(-MAX_HISTORY_MESSAGES);
  }

  return {
    conversationId: conversation.id,
    assistant: CIVIC_SENSE_META,
    reply: cleanReply,
    sources: retrieved.sources,
    relatedPages: retrieved.relatedPages,
    suggestions,
    grounding: {
      mode: retrieved.usedLocalData ? "CIVIQ_GROUNDED" : "GENERAL_CIVIC_KNOWLEDGE",
      usedLocalData: retrieved.usedLocalData,
      verifiedRecordCount: retrieved.verifiedRecordCount,
      unavailableNotes: retrieved.unavailableNotes,
      aiUsed: true,
      provider: providerConfig.provider,
    },
  };
}

export function getCivicSenseHealth() {
  const cfg = resolveAiProviderConfig(env);
  return {
    assistant: CIVIC_SENSE_META,
    configured: cfg.configured,
    provider: cfg.provider,
    model: cfg.model,
    activeConversations: conversationStore.size,
  };
}

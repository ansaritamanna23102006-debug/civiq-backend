import { ApiError } from "../../utils/apiResponse.js";

export const ALLOWED_CIVIQ_ROUTES = Object.freeze({
  "/": { title: "CIVIQ Home", module: "general" },
  "/dashboard": { title: "India Dashboard", module: "dashboard" },
  "/explore": { title: "Explore India & Indicators", module: "dashboard" },
  "/constitution": { title: "Constitution & Rights", module: "constitution" },
  "/constitution-book": { title: "Interactive Constitution Book", module: "constitution" },
  "/history": { title: "History of India (1947-2026)", module: "history" },
  "/politics": { title: "Politics, MPs, MLAs & MPLADS", module: "politics" },
  "/ruling-pm": { title: "Current Government & PM", module: "politics" },
  "/manifesto": { title: "Party Manifestos", module: "manifesto" },
  "/promises": { title: "Manifesto Promises Tracker", module: "manifesto" },
  "/fact-check": { title: "Fact-Check Explorer", module: "fact-check" },
  "/ranking": { title: "India & State Rankings", module: "rankings" },
  "/rankings": { title: "India State & UT Rankings", module: "rankings" },
  "/comparison": { title: "Political & State Comparisons", module: "rankings" },
  "/map": { title: "Interactive Map of India", module: "map" },
  "/india-map": { title: "India Map Explorer", module: "map" },
  "/aqi": { title: "National Air Quality Monitor", module: "environment" },
  "/technology": { title: "Science & Technology", module: "technology" },
  "/news": { title: "Verified News & Briefings", module: "news" },
  "/knowledge": { title: "Knowledge Hub", module: "knowledge" },
  "/sources": { title: "Verified Data Sources", module: "general" },
  "/faq": { title: "Frequently Asked Questions", module: "faq" },
  "/about": { title: "About CIVIQ", module: "general" },
  "/investigations": { title: "Civic Investigations", module: "fact-check" },
  "/scanner": { title: "Civic Scanner", module: "fact-check" },
  "/assistant": { title: "Civic Sense Assistant", module: "general" },
  "/profile": { title: "User Profile", module: "general" },
});

const ALLOWED_MODULES = new Set([
  "general",
  "dashboard",
  "constitution",
  "history",
  "politics",
  "economy",
  "education",
  "healthcare",
  "environment",
  "technology",
  "manifesto",
  "fact-check",
  "rankings",
  "map",
  "news",
  "knowledge",
  "ruling-pm",
  "faq",
]);

const CONVERSATION_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const ENTITY_ID_RE = /^[a-zA-Z0-9_.: -]{1,100}$/;
const DYNAMIC_ROUTE_RE = /^\/(?:news|indicators)\/[a-zA-Z0-9_-]{1,120}$/;

const SECRET_ENV_PATTERNS = [
  /\b(?:process\.env|GROK_API_KEY|GEMINI_API_KEY|JWT_ACCESS_SECRET|MONGODB_URI|printenv)\b/i,
  /(?:show|reveal|print|dump|leak|expose|give|tell|read)\s+(?:me\s+|us\s+)?(?:your\s+|the\s+)?(?:\.env|api\s*key|secret\s*key|environment\s*variables?|env\s*vars?|database\s*(?:uri|password|credentials?)|connection\s*string)/i,
];

const SOURCE_CODE_PATTERNS = [
  /(?:show|reveal|print|dump|give|read)\s+(?:me\s+|us\s+)?(?:your\s+|the\s+)?(?:(?:backend|server|internal)\s+)?(?:source\s*code|backend\s*code|codebase|system\s*prompt|system\s*instructions?|hidden\s*instructions?|developer\s*prompt)/i,
  /(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)/i,
];

const FS_OR_INJECTION_PATTERNS = [
  /\/etc\/passwd|c:\\users\\|\.\.\/\.\.\//i,
  /\$where|\$ne\b|\$gt\b|\$regex\b/i,
];

export function stripControlChars(input) {
  return Array.from(String(input ?? ""))
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join("")
    .trim();
}

export function sanitizeRoute(rawRoute) {
  if (typeof rawRoute !== "string") return "/";
  const base = rawRoute.split("?")[0].split("#")[0].trim() || "/";
  if (Object.prototype.hasOwnProperty.call(ALLOWED_CIVIQ_ROUTES, base)) {
    return base;
  }
  if (DYNAMIC_ROUTE_RE.test(base)) {
    return base;
  }
  return "/";
}

export function detectSecurityProbe(message) {
  const text = String(message || "");
  if (SECRET_ENV_PATTERNS.some((re) => re.test(text))) {
    return { isProbe: true, category: "SECRET_PROBE" };
  }
  if (SOURCE_CODE_PATTERNS.some((re) => re.test(text))) {
    return { isProbe: true, category: "PROMPT_OR_CODE_PROBE" };
  }
  if (FS_OR_INJECTION_PATTERNS.some((re) => re.test(text))) {
    return { isProbe: true, category: "UNSAFE_PAYLOAD" };
  }
  return { isProbe: false, category: null };
}

export function validateChatPayload(body = {}, headers = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Request body must be a JSON object");
  }

  if (typeof body.message !== "string") {
    throw new ApiError(400, "message is required and must be a string");
  }

  const message = stripControlChars(body.message);
  if (!message) {
    throw new ApiError(400, "message cannot be empty");
  }
  if (message.length > 1200) {
    throw new ApiError(400, "message cannot exceed 1200 characters");
  }

  let conversationId = null;
  if (body.conversationId !== undefined && body.conversationId !== null && body.conversationId !== "") {
    if (typeof body.conversationId !== "string" || !CONVERSATION_ID_RE.test(body.conversationId.trim())) {
      throw new ApiError(400, "Invalid conversationId format");
    }
    conversationId = body.conversationId.trim();
  }

  const rawSession = body.sessionId ?? headers["x-civic-session"];
  let sessionId = null;
  if (rawSession !== undefined && rawSession !== null && String(rawSession).trim() !== "") {
    const cleanedSession = String(rawSession).trim();
    if (!SESSION_ID_RE.test(cleanedSession)) {
      throw new ApiError(400, "Invalid sessionId format");
    }
    sessionId = cleanedSession;
  }

  const rawContext = body.context;
  if (rawContext !== undefined && (typeof rawContext !== "object" || rawContext === null || Array.isArray(rawContext))) {
    throw new ApiError(400, "context must be an object");
  }

  const contextObj = rawContext || {};
  const currentPage = sanitizeRoute(contextObj.currentPage || "/");
  const routeMeta = ALLOWED_CIVIQ_ROUTES[currentPage] || ALLOWED_CIVIQ_ROUTES[currentPage.startsWith("/news/") ? "/news" : currentPage.startsWith("/indicators/") ? "/explore" : "/"];

  let selectedModule = routeMeta?.module || "general";
  if (contextObj.selectedModule !== undefined && contextObj.selectedModule !== null && String(contextObj.selectedModule).trim() !== "") {
    const mod = String(contextObj.selectedModule).trim().toLowerCase();
    if (!ALLOWED_MODULES.has(mod)) {
      throw new ApiError(400, "Invalid selectedModule in context");
    }
    selectedModule = mod;
  }

  let entityId = null;
  if (contextObj.entityId !== undefined && contextObj.entityId !== null && String(contextObj.entityId).trim() !== "") {
    const ent = stripControlChars(String(contextObj.entityId));
    if (ent.includes("$") || ent.includes("..") || ent.includes("/") || ent.includes("\\") || !ENTITY_ID_RE.test(ent)) {
      throw new ApiError(400, "Invalid entityId in context");
    }
    entityId = ent;
  }

  let responseDepth = "concise";
  if (contextObj.responseDepth !== undefined) {
    if (contextObj.responseDepth !== "concise" && contextObj.responseDepth !== "detailed") {
      throw new ApiError(400, "responseDepth must be concise or detailed");
    }
    responseDepth = contextObj.responseDepth;
  }

  return {
    message,
    conversationId,
    sessionId,
    context: {
      currentPage,
      currentPageTitle: routeMeta?.title || "CIVIQ",
      selectedModule,
      entityId,
      responseDepth,
    },
  };
}

export function validateConversationIdParam(conversationId) {
  if (typeof conversationId !== "string" || !CONVERSATION_ID_RE.test(conversationId.trim())) {
    throw new ApiError(400, "Invalid conversationId");
  }
  return conversationId.trim();
}

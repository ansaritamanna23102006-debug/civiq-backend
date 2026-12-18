import path from "node:path";
import { URL, fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const PHASE1_REQUIRED_VARS = ["PORT", "NODE_ENV", "MONGODB_URI", "CLIENT_URL", "API_PREFIX"];
const PHASE2_REQUIRED_VARS = ["JWT_ACCESS_SECRET", "JWT_ACCESS_EXPIRES_IN", "BCRYPT_SALT_ROUNDS"];
const ALL_REQUIRED_VARS = [...PHASE1_REQUIRED_VARS, ...PHASE2_REQUIRED_VARS];
const ALLOWED_ENVS = new Set(["development", "production", "test"]);

function isMissing(value) {
  return value === undefined || String(value).trim() === "";
}

export function validateEnv(source = process.env) {
  const missingPhase1 = PHASE1_REQUIRED_VARS.filter((key) => isMissing(source[key]));
  if (missingPhase1.length > 0) {
    const missingAll = ALL_REQUIRED_VARS.filter((key) => isMissing(source[key]));
    throw new Error(`Missing required environment variables: ${missingAll.join(", ")}`);
  }

  const port = Number(source.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Environment variable PORT must be a valid integer between 1 and 65535");
  }

  const nodeEnv = String(source.NODE_ENV).trim();
  if (!ALLOWED_ENVS.has(nodeEnv)) {
    throw new Error("Environment variable NODE_ENV must be one of: development, production, test");
  }

  const apiPrefix = String(source.API_PREFIX).trim();
  if (!apiPrefix.startsWith("/")) {
    throw new Error("Environment variable API_PREFIX must start with '/'");
  }

  const clientUrl = String(source.CLIENT_URL).trim();
  const clientOrigins = clientUrl.split(",").map((o) => o.trim()).filter(Boolean);
  if (nodeEnv === "production" && clientOrigins.some((origin) => origin === "*")) {
    throw new Error("Wildcard CORS origin '*' is not allowed in production");
  }
  if (
    nodeEnv === "production" &&
    (clientOrigins.length === 0 || clientOrigins.some((origin) => !/^https?:\/\/.+/i.test(origin)))
  ) {
    throw new Error("CLIENT_URL must contain valid http(s) origins in production");
  }

  const missingPhase2 = PHASE2_REQUIRED_VARS.filter((key) => isMissing(source[key]));
  if (missingPhase2.length > 0) {
    throw new Error(`Missing required environment variables: ${missingPhase2.join(", ")}`);
  }

  const jwtAccessSecret = String(source.JWT_ACCESS_SECRET).trim();
  const secretBytes = Buffer.byteLength(jwtAccessSecret, "utf8");
  const isHexSecret = /^[0-9a-f]+$/i.test(jwtAccessSecret);
  const minBytes = isHexSecret ? 64 : 32;

  if (secretBytes < minBytes) {
    throw new Error(
      isHexSecret
        ? "Environment variable JWT_ACCESS_SECRET must be at least 64 hex characters (32 bytes of entropy)"
        : "Environment variable JWT_ACCESS_SECRET must be at least 32 bytes"
    );
  }

  if (nodeEnv === "production") {
    const lower = jwtAccessSecret.toLowerCase();
    const isPlaceholder =
      lower.startsWith("replace_with_") ||
      lower.includes("changeme") ||
      lower.includes("your_secret") ||
      lower.startsWith("test_only");
    if (isPlaceholder || new Set(jwtAccessSecret).size < 8) {
      throw new Error(
        "Environment variable JWT_ACCESS_SECRET must be a cryptographically random secret in production"
      );
    }
  }

  const jwtAccessExpiresIn = String(source.JWT_ACCESS_EXPIRES_IN).trim();
  const bcryptSaltRounds = Number(source.BCRYPT_SALT_ROUNDS);
  if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds < 4 || bcryptSaltRounds > 15) {
    throw new Error("Environment variable BCRYPT_SALT_ROUNDS must be an integer between 4 and 15");
  }

  const mongoMaxPoolSize =
    source.MONGODB_MAX_POOL_SIZE !== undefined && String(source.MONGODB_MAX_POOL_SIZE).trim() !== ""
      ? Number(source.MONGODB_MAX_POOL_SIZE)
      : 10;
  if (!Number.isInteger(mongoMaxPoolSize) || mongoMaxPoolSize < 1 || mongoMaxPoolSize > 100) {
    throw new Error("Environment variable MONGODB_MAX_POOL_SIZE must be an integer between 1 and 100");
  }

  const mongoSocketTimeoutMs =
    source.MONGODB_SOCKET_TIMEOUT_MS !== undefined && String(source.MONGODB_SOCKET_TIMEOUT_MS).trim() !== ""
      ? Number(source.MONGODB_SOCKET_TIMEOUT_MS)
      : 45000;
  if (!Number.isInteger(mongoSocketTimeoutMs) || mongoSocketTimeoutMs < 1000) {
    throw new Error("Environment variable MONGODB_SOCKET_TIMEOUT_MS must be an integer >= 1000");
  }

  const mynetaApiBaseUrl = (
    source.MYNETA_API_BASE_URL && String(source.MYNETA_API_BASE_URL).trim()
      ? String(source.MYNETA_API_BASE_URL).trim()
      : "https://nish.space/my_neta"
  ).replace(/\/+$/, "");

  const indiaElectionsApiBaseUrl = (
    source.INDIA_ELECTIONS_API_BASE_URL && String(source.INDIA_ELECTIONS_API_BASE_URL).trim()
      ? String(source.INDIA_ELECTIONS_API_BASE_URL).trim()
      : "https://indiaelections.org/api/v1"
  ).replace(/\/+$/, "");

  for (const [label, urlStr] of [
    ["MYNETA_API_BASE_URL", mynetaApiBaseUrl],
    ["INDIA_ELECTIONS_API_BASE_URL", indiaElectionsApiBaseUrl],
  ]) {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      throw new Error(`Environment variable ${label} must be a valid http(s) URL`);
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`Environment variable ${label} must use http or https`);
    }
  }

  const externalApiTimeoutMs =
    source.EXTERNAL_API_TIMEOUT_MS !== undefined && String(source.EXTERNAL_API_TIMEOUT_MS).trim() !== ""
      ? Number(source.EXTERNAL_API_TIMEOUT_MS)
      : 10000;
  if (!Number.isInteger(externalApiTimeoutMs) || externalApiTimeoutMs < 1000 || externalApiTimeoutMs > 60000) {
    throw new Error("Environment variable EXTERNAL_API_TIMEOUT_MS must be an integer between 1000 and 60000");
  }

  const externalCacheTtlSeconds =
    source.EXTERNAL_CACHE_TTL_SECONDS !== undefined && String(source.EXTERNAL_CACHE_TTL_SECONDS).trim() !== ""
      ? Number(source.EXTERNAL_CACHE_TTL_SECONDS)
      : 3600;
  if (!Number.isInteger(externalCacheTtlSeconds) || externalCacheTtlSeconds < 60 || externalCacheTtlSeconds > 86400) {
    throw new Error("Environment variable EXTERNAL_CACHE_TTL_SECONDS must be an integer between 60 and 86400");
  }

  const externalStaleTtlSeconds =
    source.EXTERNAL_STALE_TTL_SECONDS !== undefined && String(source.EXTERNAL_STALE_TTL_SECONDS).trim() !== ""
      ? Number(source.EXTERNAL_STALE_TTL_SECONDS)
      : 86400;
  if (!Number.isInteger(externalStaleTtlSeconds) || externalStaleTtlSeconds < externalCacheTtlSeconds) {
    throw new Error("Environment variable EXTERNAL_STALE_TTL_SECONDS must be >= EXTERNAL_CACHE_TTL_SECONDS");
  }

  const grokApiKey = String(source.GROK_API_KEY || source.GEMINI_API_KEY || "").trim();
  const geminiApiKey = String(source.GEMINI_API_KEY || "").trim();
  const grokModel = String(source.GROK_MODEL || "").trim();
  const geminiModel = String(source.GEMINI_MODEL || "gemini-3-flash-preview").trim();
  const aiProvider = String(source.AI_PROVIDER || "auto").trim().toLowerCase();
  if (!["auto", "xai", "gemini"].includes(aiProvider)) {
    throw new Error("Environment variable AI_PROVIDER must be one of: auto, xai, gemini");
  }

  const aiTimeoutMs =
    source.AI_TIMEOUT_MS !== undefined && String(source.AI_TIMEOUT_MS).trim() !== ""
      ? Number(source.AI_TIMEOUT_MS)
      : 25000;
  if (!Number.isInteger(aiTimeoutMs) || aiTimeoutMs < 1000 || aiTimeoutMs > 60000) {
    throw new Error("Environment variable AI_TIMEOUT_MS must be an integer between 1000 and 60000");
  }

  const aiMaxOutputTokens =
    source.AI_MAX_OUTPUT_TOKENS !== undefined && String(source.AI_MAX_OUTPUT_TOKENS).trim() !== ""
      ? Number(source.AI_MAX_OUTPUT_TOKENS)
      : 900;
  if (!Number.isInteger(aiMaxOutputTokens) || aiMaxOutputTokens < 128 || aiMaxOutputTokens > 4096) {
    throw new Error("Environment variable AI_MAX_OUTPUT_TOKENS must be an integer between 128 and 4096");
  }

  const aiRetryAttempts =
    source.AI_RETRY_ATTEMPTS !== undefined && String(source.AI_RETRY_ATTEMPTS).trim() !== ""
      ? Number(source.AI_RETRY_ATTEMPTS)
      : 1;
  if (!Number.isInteger(aiRetryAttempts) || aiRetryAttempts < 0 || aiRetryAttempts > 3) {
    throw new Error("Environment variable AI_RETRY_ATTEMPTS must be an integer between 0 and 3");
  }

  const aqiApiBaseUrl = (
    source.AQI_API_BASE_URL || "https://api.dharun.dev/v1/air-quality"
  )
    .trim()
    .replace(/\/+$/, "");
  const openMeteoAqiBaseUrl = (
    source.OPEN_METEO_AQI_BASE_URL || "https://air-quality-api.open-meteo.com/v1/air-quality"
  )
    .trim()
    .replace(/\/+$/, "");
  const aqiCacheTtlSeconds =
    source.AQI_CACHE_TTL_SECONDS !== undefined && String(source.AQI_CACHE_TTL_SECONDS).trim() !== ""
      ? Number(source.AQI_CACHE_TTL_SECONDS)
      : 600;
  if (!Number.isInteger(aqiCacheTtlSeconds) || aqiCacheTtlSeconds < 30 || aqiCacheTtlSeconds > 86400) {
    throw new Error("Environment variable AQI_CACHE_TTL_SECONDS must be an integer between 30 and 86400");
  }
  const aqiStaleTtlSeconds =
    source.AQI_STALE_TTL_SECONDS !== undefined && String(source.AQI_STALE_TTL_SECONDS).trim() !== ""
      ? Number(source.AQI_STALE_TTL_SECONDS)
      : 3600;
  if (!Number.isInteger(aqiStaleTtlSeconds) || aqiStaleTtlSeconds < aqiCacheTtlSeconds || aqiStaleTtlSeconds > 604800) {
    throw new Error("Environment variable AQI_STALE_TTL_SECONDS must be an integer >= AQI_CACHE_TTL_SECONDS");
  }

  return {
    port,
    nodeEnv,
    mongoUri: String(source.MONGODB_URI).trim(),
    mongoMaxPoolSize,
    mongoSocketTimeoutMs,
    clientUrl,
    apiPrefix: apiPrefix.replace(/\/+$/, "") || "/api/v1",
    jwtAccessSecret,
    jwtAccessExpiresIn,
    bcryptSaltRounds,
    mynetaApiBaseUrl,
    indiaElectionsApiBaseUrl,
    externalApiTimeoutMs,
    externalCacheTtlSeconds,
    externalStaleTtlSeconds,
    grokApiKey,
    geminiApiKey,
    grokModel,
    geminiModel,
    aiProvider,
    aiTimeoutMs,
    aiMaxOutputTokens,
    aiRetryAttempts,
    aqiApiBaseUrl,
    openMeteoAqiBaseUrl,
    aqiCacheTtlSeconds,
    aqiStaleTtlSeconds,
  };
}

const env =
  process.env.NODE_ENV === "test" && !process.env.MONGODB_URI
    ? {
        port: Number(process.env.PORT) || 5000,
        nodeEnv: "test",
        mongoUri: "",
        clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
        apiPrefix: (process.env.API_PREFIX || "/api/v1").replace(/\/+$/, ""),
        jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "test_only_jwt_access_secret_123456",
        jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
        bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 4,
        mynetaApiBaseUrl: (process.env.MYNETA_API_BASE_URL || "https://nish.space/my_neta").replace(/\/+$/, ""),
        indiaElectionsApiBaseUrl: (process.env.INDIA_ELECTIONS_API_BASE_URL || "https://indiaelections.org/api/v1").replace(/\/+$/, ""),
        externalApiTimeoutMs: Number(process.env.EXTERNAL_API_TIMEOUT_MS) || 10000,
        externalCacheTtlSeconds: Number(process.env.EXTERNAL_CACHE_TTL_SECONDS) || 3600,
        externalStaleTtlSeconds: Number(process.env.EXTERNAL_STALE_TTL_SECONDS) || 86400,
        grokApiKey: String(process.env.GROK_API_KEY || process.env.GEMINI_API_KEY || "").trim(),
        geminiApiKey: String(process.env.GEMINI_API_KEY || "").trim(),
        grokModel: String(process.env.GROK_MODEL || "").trim(),
        geminiModel: String(process.env.GEMINI_MODEL || "gemini-3-flash-preview").trim(),
        aiProvider: String(process.env.AI_PROVIDER || "auto").trim().toLowerCase(),
        aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 25000,
        aiMaxOutputTokens: Number(process.env.AI_MAX_OUTPUT_TOKENS) || 900,
        aiRetryAttempts: Number(process.env.AI_RETRY_ATTEMPTS) || 1,
        aqiApiBaseUrl: (process.env.AQI_API_BASE_URL || "https://api.dharun.dev/v1/air-quality").replace(/\/+$/, ""),
        openMeteoAqiBaseUrl: (process.env.OPEN_METEO_AQI_BASE_URL || "https://air-quality-api.open-meteo.com/v1/air-quality").replace(/\/+$/, ""),
        aqiCacheTtlSeconds: Number(process.env.AQI_CACHE_TTL_SECONDS) || 600,
        aqiStaleTtlSeconds: Number(process.env.AQI_STALE_TTL_SECONDS) || 3600,
      }
    : validateEnv(process.env);

export default env;

import path from "node:path";
import { fileURLToPath } from "node:url";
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
      }
    : validateEnv(process.env);

export default env;

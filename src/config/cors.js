import env from "./env.js";

export function parseAllowedOrigins(clientUrl = env.clientUrl) {
  return String(clientUrl)
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function createCorsOptions(clientUrl = env.clientUrl, nodeEnv = env.nodeEnv) {
  const allowedOrigins = parseAllowedOrigins(clientUrl);

  return {
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalizedOrigin = origin.trim().replace(/\/+$/, "");
      if (nodeEnv !== "production" && allowedOrigins.includes("*")) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Civic-Session"],
  };
}

export default createCorsOptions();

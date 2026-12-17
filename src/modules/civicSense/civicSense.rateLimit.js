import rateLimit from "express-rate-limit";

export function createCivicSenseRateLimiter({
  windowMs = 15 * 60 * 1000,
  authenticatedMax = 40,
  anonymousMax = 20,
} = {}) {
  return rateLimit({
    windowMs,
    max: (req) => {
      if (req.user?.id) return authenticatedMax;
      return anonymousMax;
    },
    keyGenerator: (req) => {
      if (req.user?.id) return `user:${req.user.id}`;
      const session = req.headers["x-civic-session"] || req.body?.sessionId || "";
      const ip = req.ip || "unknown";
      return session ? `anon:${ip}:${String(session).slice(0, 32)}` : `ip:${ip}`;
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many Civic Sense requests. Please wait a moment and try again.",
        code: "CIVIC_SENSE_RATE_LIMIT",
        timestamp: new Date().toISOString(),
      });
    },
  });
}

export const civicSenseChatLimiter = createCivicSenseRateLimiter();

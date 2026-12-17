const SENSITIVE_KEYS = new Set([
  "password",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "token",
  "authorization",
  "secret",
  "jwtaccesssecret",
  "mongodburi",
  "apikey",
  "grokapikey",
  "geminiapikey",
  "x-goog-api-key",
]);

function redactString(val) {
  return String(val)
    .replace(/(mongodb(?:\+srv)?:\/\/)([^@]+)@/gi, "$1***@")
    .replace(/\b(xai-|AIza|AQ\.)[A-Za-z0-9._-]{12,}/g, "$1***REDACTED***");
}

function sanitizeMeta(value, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value !== "object") return value;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeMeta(item, seen));

  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      clean[k] = "[REDACTED]";
    } else {
      clean[k] = sanitizeMeta(v, seen);
    }
  }
  return clean;
}

function writeLog(level, message, meta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message: redactString(message),
    ...(meta !== undefined ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

const logger = {
  info: (message, meta) => writeLog("info", message, meta),
  warn: (message, meta) => writeLog("warn", message, meta),
  error: (message, meta) => writeLog("error", message, meta),
  stream: {
    write: (message) => writeLog("info", message.trim()),
  },
};

export default logger;

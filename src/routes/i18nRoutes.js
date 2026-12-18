import { Router } from "express";
import rateLimit from "express-rate-limit";
import env from "../config/env.js";
import { sendError, sendSuccess } from "../utils/apiResponse.js";

const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English", nativeLabel: "English", ttsLang: "en-IN" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", ttsLang: "hi-IN" },
  { code: "mr", label: "Marathi", nativeLabel: "मराठी", ttsLang: "mr-IN" },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", ttsLang: "ta-IN" },
  { code: "te", label: "Telugu", nativeLabel: "తెలుగు", ttsLang: "te-IN" },
  { code: "bn", label: "Bengali", nativeLabel: "বাংলা", ttsLang: "bn-IN" },
  { code: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી", ttsLang: "gu-IN" },
  { code: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ", ttsLang: "kn-IN" },
  { code: "ml", label: "Malayalam", nativeLabel: "മലയാളം", ttsLang: "ml-IN" },
  { code: "pa", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", ttsLang: "pa-IN" },
];

const VALID_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
const translationCache = new Map();

const translateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.nodeEnv === "test" ? 1000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => sendError(res, "Too many translation requests", 429),
});

async function translateViaGtx(text, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(text)}`;
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await globalThis.fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CIVIQ-Platform/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const segments = Array.isArray(data?.[0]) ? data[0] : [];
    const combined = segments.map((seg) => (Array.isArray(seg) ? seg[0] || "" : "")).join("");
    return combined || text;
  } finally {
    clearTimeout(timer);
  }
}

const router = Router();

router.get("/languages", (_req, res) =>
  sendSuccess(res, { languages: SUPPORTED_LANGUAGES }, "Supported languages fetched", 200)
);

router.post("/translate", translateLimiter, async (req, res) => {
  const targetLang = String(req.body?.targetLang || "en").trim().toLowerCase();
  const text = String(req.body?.text || "").trim();

  if (!text) {
    return sendError(res, "text is required", 400);
  }
  if (text.length > 3500) {
    return sendError(res, "text must not exceed 3500 characters", 400);
  }
  if (!VALID_CODES.has(targetLang)) {
    return sendError(res, "Unsupported target language", 400);
  }
  if (targetLang === "en") {
    return sendSuccess(res, { translatedText: text, targetLang, translated: true, cached: true }, "No translation needed", 200);
  }

  const cacheKey = `${targetLang}:${text}`;
  if (translationCache.has(cacheKey)) {
    return sendSuccess(
      res,
      { translatedText: translationCache.get(cacheKey), targetLang, translated: true, cached: true },
      "Translated from cache",
      200
    );
  }

  try {
    const translatedText = await translateViaGtx(text, targetLang);
    if (translationCache.size > 1500) {
      const firstKey = translationCache.keys().next().value;
      translationCache.delete(firstKey);
    }
    translationCache.set(cacheKey, translatedText);
    return sendSuccess(
      res,
      { translatedText, targetLang, translated: true, cached: false },
      "Translated successfully",
      200
    );
  } catch {
    return sendSuccess(
      res,
      { translatedText: text, targetLang, translated: false, cached: false },
      "Translation unavailable; returned original text",
      200
    );
  }
});

export default router;

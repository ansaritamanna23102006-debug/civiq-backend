import env from "../config/env.js";
import { ApiError } from "../utils/apiResponse.js";
import logger from "../utils/logger.js";

/**
 * Fetches JSON from a trusted external civic data provider with timeout,
 * transient retry on network/5xx errors, and normalized upstream errors.
 */
export async function fetchExternalJson(
  url,
  {
    providerName = "External Provider",
    timeoutMs = env.externalApiTimeoutMs,
    retries = 1,
    headers = {},
    fetchImpl = null,
  } = {}
) {
  const fetcher = fetchImpl || globalThis.fetch;
  if (typeof fetcher !== "function") {
    throw new ApiError(500, "Server fetch runtime is unavailable");
  }

  let lastError = null;
  const maxAttempts = Math.max(1, Number(retries) + 1);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new globalThis.AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Request timeout")), timeoutMs);

    try {
      const response = await fetcher(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "CIVIQ-Civic-Platform/1.0",
          ...headers,
        },
        signal: controller.signal,
      });

      if (response.status === 429) {
        const retryAfter = response.headers?.get?.("retry-after") || null;
        logger.warn("External provider rate limit reached", {
          provider: providerName,
          status: 429,
          retryAfter,
        });
        const err = new ApiError(429, `${providerName} rate limit exceeded; please try again shortly`);
        err.upstreamStatus = 429;
        err.retryAfter = retryAfter;
        throw err;
      }

      if (response.status >= 500 && attempt < maxAttempts) {
        logger.warn("Transient 5xx from external provider, retrying", {
          provider: providerName,
          status: response.status,
          attempt,
        });
        lastError = new ApiError(502, `${providerName} returned HTTP ${response.status}`);
        lastError.upstreamStatus = response.status;
        continue;
      }

      if (!response.ok) {
        const err = new ApiError(
          response.status >= 500 ? 502 : 503,
          `${providerName} returned HTTP ${response.status}`
        );
        err.upstreamStatus = response.status;
        throw err;
      }

      const rawText = await response.text();
      if (!rawText) {
        throw new ApiError(502, `${providerName} returned an empty response body`);
      }

      try {
        return {
          data: JSON.parse(rawText),
          headers: response.headers,
          status: response.status,
        };
      } catch {
        throw new ApiError(502, `${providerName} returned invalid JSON`);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.upstreamStatus && err.upstreamStatus >= 500 && attempt < maxAttempts) {
          lastError = err;
          continue;
        }
        throw err;
      }

      const isTimeout = controller.signal.aborted || err?.name === "AbortError";
      lastError = new ApiError(
        isTimeout ? 504 : 503,
        isTimeout
          ? `${providerName} request timed out after ${timeoutMs}ms`
          : `Failed to connect to ${providerName}`
      );
      lastError.isTransient = true;

      if (attempt < maxAttempts) {
        logger.warn("Transient fetch failure from external provider, retrying", {
          provider: providerName,
          reason: isTimeout ? "timeout" : "network",
          attempt,
        });
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new ApiError(503, `Failed to reach ${providerName}`);
}

import env from "../../config/env.js";
import { ApiError } from "../../utils/apiResponse.js";
import { fetchExternalJson } from "../httpClient.js";

export async function fetchLokSabhaMpsRaw({ fetchImpl = null, timeoutMs } = {}) {
  const sourceUrl = `${env.mynetaApiBaseUrl}/mps/2024`;
  const { data } = await fetchExternalJson(sourceUrl, {
    providerName: "MyNeta Lok Sabha MPs API",
    timeoutMs,
    fetchImpl,
  });

  if (!data || typeof data !== "object" || !Array.isArray(data.mps)) {
    throw new ApiError(502, "MyNeta Lok Sabha MPs API returned an unexpected payload structure");
  }

  return {
    sourceUrl,
    declaredCount: Number.isFinite(Number(data.count)) ? Number(data.count) : data.mps.length,
    rawRecords: data.mps,
  };
}

export async function fetchMaharashtraMlasRaw({ fetchImpl = null, timeoutMs } = {}) {
  const sourceUrl = `${env.mynetaApiBaseUrl}/mlas/maharashtra`;
  const { data } = await fetchExternalJson(sourceUrl, {
    providerName: "MyNeta Maharashtra MLAs API",
    timeoutMs,
    fetchImpl,
  });

  if (!data || typeof data !== "object" || !Array.isArray(data.mlas)) {
    throw new ApiError(502, "MyNeta Maharashtra MLAs API returned an unexpected payload structure");
  }

  return {
    sourceUrl,
    state: typeof data.state === "string" && data.state.trim() ? data.state.trim() : "Maharashtra",
    declaredCount: Number.isFinite(Number(data.count)) ? Number(data.count) : data.mlas.length,
    rawRecords: data.mlas,
  };
}

import { URL } from "node:url";

export const INDIA_ELECTIONS_ATTRIBUTION = Object.freeze({
  source: "India Elections",
  url: "https://indiaelections.org",
  license: "CC-BY-4.0",
  citationRequired:
    "Public applications and dashboards must attribute India Elections and link to https://indiaelections.org or the record page_url.",
});

function stringOrNull(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function safeRecordUrl(url) {
  if (typeof url !== "string" || !url.trim()) return INDIA_ELECTIONS_ATTRIBUTION.url;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return INDIA_ELECTIONS_ATTRIBUTION.url;
    }
    return parsed.pathname === "/" && !parsed.search ? parsed.origin : parsed.toString();
  } catch {
    return INDIA_ELECTIONS_ATTRIBUTION.url;
  }
}

export function normalizeMpladsMpRecord(raw) {
  if (!raw || typeof raw !== "object") return null;

  const mpName = stringOrNull(raw.mp_name);
  if (!mpName) return null;

  const pageUrl = safeRecordUrl(raw.page_url);
  return {
    id: stringOrNull(raw.id) || stringOrNull(raw.slug) || mpName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    slug: stringOrNull(raw.slug),
    mpName,
    house: stringOrNull(raw.house),
    session: numberOrNull(raw.session),
    state: stringOrNull(raw.state_name),
    constituency: stringOrNull(raw.constituency),
    allocatedAmount: numberOrNull(raw.allocated_amount),
    totalExpenditure: numberOrNull(raw.total_expenditure),
    utilizationPercentage: numberOrNull(raw.utilization_percentage),
    completedWorksCount: numberOrNull(raw.completed_works_count),
    recommendedWorksCount: numberOrNull(raw.recommended_works_count),
    completionRate: numberOrNull(raw.completion_rate),
    pendingWorks: numberOrNull(raw.pending_works),
    unspentAmount: numberOrNull(raw.unspent_amount),
    completedWorksValue: numberOrNull(raw.completed_works_value),
    inProgressPayments: numberOrNull(raw.in_progress_payments),
    paymentGapPercentage: numberOrNull(raw.payment_gap_percentage),
    updatedAt: stringOrNull(raw.updated_at),
    pageUrl,
    sourceName: INDIA_ELECTIONS_ATTRIBUTION.source,
    sourceUrl: INDIA_ELECTIONS_ATTRIBUTION.url,
    license: INDIA_ELECTIONS_ATTRIBUTION.license,
  };
}

export function normalizeMpladsWorkRecord(raw) {
  if (!raw || typeof raw !== "object") return null;

  const workDescription = stringOrNull(raw.work_description);
  const workId = stringOrNull(raw.work_id);
  const id = stringOrNull(raw.id) || workId;
  if (!id && !workDescription) return null;

  const pageUrl = safeRecordUrl(raw.page_url);
  return {
    id: id || workDescription.slice(0, 40),
    workId,
    workCategory: stringOrNull(raw.work_category),
    workDescription,
    state: stringOrNull(raw.state_name),
    constituency: stringOrNull(raw.constituency),
    mpName: stringOrNull(raw.mp_name),
    ida: stringOrNull(raw.ida),
    workStatus: stringOrNull(raw.work_status),
    amountDisbursed: numberOrNull(raw.amount_disbursed),
    completedDate: stringOrNull(raw.completed_date),
    house: stringOrNull(raw.house),
    session: numberOrNull(raw.session),
    createdAt: stringOrNull(raw.created_at),
    pageUrl,
    sourceName: INDIA_ELECTIONS_ATTRIBUTION.source,
    sourceUrl: INDIA_ELECTIONS_ATTRIBUTION.url,
    license: INDIA_ELECTIONS_ATTRIBUTION.license,
  };
}

export function normalizeMpladsCollection(rawItems = [], kind = "mp") {
  const seen = new Set();
  const normalized = [];

  for (const item of rawItems) {
    const mapped = kind === "mp" ? normalizeMpladsMpRecord(item) : normalizeMpladsWorkRecord(item);
    if (!mapped) continue;
    const dedupKey = kind === "work" ? mapped.workId || mapped.id : mapped.id;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    normalized.push(mapped);
  }

  return normalized;
}

export function summarizeReturnedMpladsPage(items = [], kind = "mp") {
  if (kind === "mp") {
    const withAlloc = items.filter((i) => i.allocatedAmount !== null);
    const withExp = items.filter((i) => i.totalExpenditure !== null);
    return {
      returnedRecords: items.length,
      pageAllocatedAmountSum:
        withAlloc.length > 0 ? withAlloc.reduce((sum, i) => sum + i.allocatedAmount, 0) : null,
      pageTotalExpenditureSum:
        withExp.length > 0 ? withExp.reduce((sum, i) => sum + i.totalExpenditure, 0) : null,
      scopeNote: "Summed strictly from non-null values on the current returned page only; not a national total.",
    };
  }

  const withDisbursed = items.filter((i) => i.amountDisbursed !== null);
  return {
    returnedRecords: items.length,
    pageDisbursedAmountSum:
      withDisbursed.length > 0 ? withDisbursed.reduce((sum, i) => sum + i.amountDisbursed, 0) : null,
    scopeNote: "Summed strictly from non-null disbursed amounts on the current returned page only; not a national total.",
  };
}

export function buildAttributionMeta(rawAttribution) {
  return {
    source: stringOrNull(rawAttribution?.source) || INDIA_ELECTIONS_ATTRIBUTION.source,
    url: safeRecordUrl(rawAttribution?.url || INDIA_ELECTIONS_ATTRIBUTION.url),
    license: stringOrNull(rawAttribution?.license) || INDIA_ELECTIONS_ATTRIBUTION.license,
    citationRequired:
      stringOrNull(rawAttribution?.citation_required) || INDIA_ELECTIONS_ATTRIBUTION.citationRequired,
  };
}

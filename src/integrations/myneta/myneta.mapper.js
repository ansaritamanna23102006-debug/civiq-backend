export const MYNETA_AFFIDAVIT_DISCLAIMER = "Declared in election affidavit; not a conviction.";

export const MYNETA_ATTRIBUTION = Object.freeze({
  sourceName: "MyNeta (Election Affidavit Disclosures)",
  providerName: "nish.space",
  providerUrl: "https://nish.space",
  disclaimer: MYNETA_AFFIDAVIT_DISCLAIMER,
  recordOrigin: "Candidate self-declared election affidavit records",
});

function toSlugPart(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanStringOrNull(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function nonNegativeIntOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.trunc(num);
}

function finiteNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

const OFFICIAL_STATE_ALIASES = Object.freeze({
  chattisgarh: "Chhattisgarh",
  chhattisgarh: "Chhattisgarh",
  "jammu and kashmir": "Jammu and Kashmir",
  "jammu & kashmir": "Jammu and Kashmir",
});

export function normalizeStateName(value) {
  const cleaned = cleanStringOrNull(value);
  if (!cleaned) return null;
  return OFFICIAL_STATE_ALIASES[cleaned.toLowerCase()] || cleaned;
}

function makeUniqueSlug(baseSlug, seenSlugs) {
  const safeBase = baseSlug || "record";
  const count = (seenSlugs.get(safeBase) || 0) + 1;
  seenSlugs.set(safeBase, count);
  return count === 1 ? safeBase : `${safeBase}-${count}`;
}

export function normalizeMyNetaRecord(
  raw,
  {
    personType = "MP",
    electionYear = null,
    stateFallback = null,
    sourceUrl,
    retrievedAt,
    seenSlugs = new Map(),
  } = {}
) {
  if (!raw || typeof raw !== "object") return null;

  const name = cleanStringOrNull(raw.name);
  if (!name) return null;

  const rawState = cleanStringOrNull(raw.state_or_ut) || cleanStringOrNull(raw.state) || cleanStringOrNull(stateFallback);
  const stateOrUt = normalizeStateName(rawState);
  const constituency = cleanStringOrNull(raw.constituency);
  const party = cleanStringOrNull(raw.party);
  const education = cleanStringOrNull(raw.education);
  const declaredCriminalCases = nonNegativeIntOrNull(raw.criminal_cases);
  const declaredAssetsInr = finiteNumberOrNull(raw.assets);

  const prefix = personType === "MP" ? `mp-${electionYear || "2024"}` : "mla";
  const baseSlug = [prefix, rawState, constituency, name].map(toSlugPart).filter(Boolean).join("-");
  const slug = makeUniqueSlug(baseSlug, seenSlugs);

  return {
    id: slug,
    slug,
    personType,
    electionYear,
    name,
    stateOrUt,
    constituency,
    party,
    declaredCriminalCases,
    education,
    declaredAssetsInr,
    affidavitDisclaimer: MYNETA_AFFIDAVIT_DISCLAIMER,
    sourceName: MYNETA_ATTRIBUTION.sourceName,
    providerName: MYNETA_ATTRIBUTION.providerName,
    sourceUrl,
    retrievedAt,
    originalFields: {
      ...(raw.state_or_ut !== undefined ? { state_or_ut: raw.state_or_ut } : {}),
      ...(raw.state !== undefined ? { state: raw.state } : {}),
      name: raw.name ?? null,
      constituency: raw.constituency ?? null,
      party: raw.party ?? null,
      criminal_cases: raw.criminal_cases ?? null,
      education: raw.education ?? null,
      assets: raw.assets ?? null,
    },
  };
}

export function normalizeMyNetaCollection(
  rawRecords = [],
  { personType, electionYear = null, stateFallback = null, sourceUrl, retrievedAt }
) {
  const seenSlugs = new Map();
  const seenExact = new Set();
  const normalized = [];

  for (const item of rawRecords) {
    if (!item || typeof item !== "object") continue;
    const dedupKey = [
      personType,
      cleanStringOrNull(item.state_or_ut) || cleanStringOrNull(item.state) || cleanStringOrNull(stateFallback) || "",
      cleanStringOrNull(item.constituency) || "",
      cleanStringOrNull(item.name) || "",
      cleanStringOrNull(item.party) || "",
    ]
      .join("|")
      .toLowerCase();

    if (seenExact.has(dedupKey)) continue;
    seenExact.add(dedupKey);

    const record = normalizeMyNetaRecord(item, {
      personType,
      electionYear,
      stateFallback,
      sourceUrl,
      retrievedAt,
      seenSlugs,
    });
    if (record) normalized.push(record);
  }

  return normalized;
}

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ManifestoDocument from "../models/ManifestoDocument.js";
import { ApiError } from "../utils/apiResponse.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, "../data/manifestoLibrarySeed.json");

let seedPromise = null;

export async function ensureManifestoLibrarySeeded() {
  const existingCount = await ManifestoDocument.countDocuments();
  if (existingCount >= 28) return { seeded: false, total: existingCount };
  if (seedPromise) return seedPromise;

  seedPromise = seedManifestoLibrary().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}

export async function seedManifestoLibrary() {
  if (!fs.existsSync(SEED_PATH)) {
    return { seeded: false, total: 0, error: "Seed JSON missing" };
  }
  // Drop legacy text index without language_override if present so non-English languages ("Hindi", "Tamil") insert cleanly.
  await ManifestoDocument.collection
    .dropIndex("title_text_party_text_partyAbbreviation_text_summary_text_highlights_text")
    .catch(() => {});
  await ManifestoDocument.syncIndexes().catch(() => {});
  const raw = JSON.parse(fs.readFileSync(SEED_PATH, "utf-8"));
  if (!Array.isArray(raw) || raw.length === 0) {
    return { seeded: false, total: 0 };
  }

  const ops = raw.map((doc) => ({
    updateOne: {
      filter: { slug: doc.slug },
      update: { $set: { ...doc, isActive: true } },
      upsert: true,
    },
  }));

  await ManifestoDocument.bulkWrite(ops, { ordered: false });
  const total = await ManifestoDocument.countDocuments({ isActive: true });
  return { seeded: true, count: raw.length, total };
}

export async function listManifestoLibrary(query = {}) {
  await ensureManifestoLibrarySeeded();

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 28));
  const skip = (page - 1) * limit;

  const filter = { isActive: true };
  if (query.party && query.party !== "All") {
    filter.partyAbbreviation = String(query.party).trim();
  }
  if (query.year && query.year !== "All") {
    const yr = Number.parseInt(query.year, 10);
    if (!Number.isNaN(yr)) filter.electionYear = yr;
  }
  if (query.electionType && query.electionType !== "All") {
    filter.electionType = String(query.electionType).trim();
  }
  if (query.search && String(query.search).trim()) {
    const esc = String(query.search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(esc, "i");
    filter.$or = [
      { title: rx },
      { party: rx },
      { partyAbbreviation: rx },
      { state: rx },
      { summary: rx },
      { keyThemes: rx },
      { highlights: rx },
    ];
  }

  const [documents, total, facets] = await Promise.all([
    ManifestoDocument.find(filter)
      .select("-sections -__v")
      .sort({ electionYear: -1, partyAbbreviation: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ManifestoDocument.countDocuments(filter),
    ManifestoDocument.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          parties: { $addToSet: "$partyAbbreviation" },
          years: { $addToSet: "$electionYear" },
          electionTypes: { $addToSet: "$electionType" },
          states: { $addToSet: "$state" },
        },
      },
    ]),
  ]);

  const f = facets[0] || { parties: [], years: [], electionTypes: [], states: [] };

  return {
    documents,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
    filters: {
      parties: [...f.parties].sort(),
      years: [...f.years].sort((a, b) => b - a),
      electionTypes: [...f.electionTypes].sort(),
      states: [...f.states].sort(),
    },
    storage: "MongoDB",
  };
}

export async function getManifestoLibraryBySlug(slug) {
  await ensureManifestoLibrarySeeded();
  const doc = await ManifestoDocument.findOne({
    slug: String(slug || "").trim().toLowerCase(),
    isActive: true,
  })
    .select("-__v")
    .lean();

  if (!doc) {
    throw new ApiError(404, "Manifesto document not found");
  }
  return { document: doc };
}

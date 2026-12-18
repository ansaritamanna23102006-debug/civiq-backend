import {
  getPublicConstituencyBySlug,
  getPublicConstituencyResultsBySlug,
  listPublicConstituencies,
} from "../services/constituencyService.js";
import { getPublicResultById, listPublicResults } from "../services/electionResultService.js";
import {
  getPublicElectionBySlug,
  getPublicElectionResultsBySlug,
  listPublicElections,
} from "../services/electionService.js";
import { getPublicPolicyBySlug, listPublicPolicies } from "../services/governmentPolicyService.js";
import {
  getPoliticianParliamentaryRecordsBySlug,
  getPublicParliamentaryRecordById,
  listPublicParliamentaryRecords,
} from "../services/parliamentaryService.js";
import {
  getCurrentRulingPartyOverview,
  getPublicPartyBySlug,
  listPublicParties,
} from "../services/politicalPartyService.js";
import { getPublicPoliticianBySlug, listPublicPoliticians } from "../services/politicianService.js";
import { getPoliticsOverview } from "../services/politicsService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

export const getOverview = wrap(async (_req, res) =>
  sendSuccess(res, await getPoliticsOverview(), "Politics overview fetched successfully", 200)
);

export const getRulingParty = wrap(async (_req, res) =>
  sendSuccess(
    res,
    await getCurrentRulingPartyOverview(),
    "Current ruling party overview fetched successfully",
    200
  )
);

export const listParties = wrap(async (req, res) =>
  sendSuccess(res, await listPublicParties(req.query), "Political parties fetched successfully", 200)
);

export const getPartyDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    { party: await getPublicPartyBySlug(req.params.slug) },
    "Political party fetched successfully",
    200
  )
);

export const listPoliticians = wrap(async (req, res) =>
  sendSuccess(res, await listPublicPoliticians(req.query), "Politicians fetched successfully", 200)
);

export const getPoliticianDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicPoliticianBySlug(req.params.slug),
    "Politician profile fetched successfully",
    200
  )
);

export const getPoliticianParliamentaryRecords = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPoliticianParliamentaryRecordsBySlug(req.params.slug, req.query),
    "Politician parliamentary records fetched successfully",
    200
  )
);

export const listConstituencies = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listPublicConstituencies(req.query),
    "Constituencies fetched successfully",
    200
  )
);

export const getConstituencyDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    { constituency: await getPublicConstituencyBySlug(req.params.slug) },
    "Constituency fetched successfully",
    200
  )
);

export const getConstituencyResults = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicConstituencyResultsBySlug(req.params.slug, req.query),
    "Constituency election results fetched successfully",
    200
  )
);

export const listElections = wrap(async (req, res) =>
  sendSuccess(res, await listPublicElections(req.query), "Elections fetched successfully", 200)
);

export const getElectionDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    { election: await getPublicElectionBySlug(req.params.slug) },
    "Election fetched successfully",
    200
  )
);

export const getElectionResults = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicElectionResultsBySlug(req.params.slug, req.query),
    "Election results fetched successfully",
    200
  )
);

export const listResults = wrap(async (req, res) =>
  sendSuccess(res, await listPublicResults(req.query), "Election results fetched successfully", 200)
);

export const getResultDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    { result: await getPublicResultById(req.params.id) },
    "Election result fetched successfully",
    200
  )
);

export const listParliamentaryRecords = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listPublicParliamentaryRecords(req.query),
    "Parliamentary records fetched successfully",
    200
  )
);

export const getParliamentaryRecordDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    { record: await getPublicParliamentaryRecordById(req.params.id) },
    "Parliamentary record fetched successfully",
    200
  )
);

export const listPolicies = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listPublicPolicies(req.query),
    "Government policies fetched successfully",
    200
  )
);

export const getPolicyDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicPolicyBySlug(req.params.slug),
    "Government policy fetched successfully",
    200
  )
);

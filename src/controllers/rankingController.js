import {
  compareCountries,
  compareIndicators,
  compareRankings,
  compareStatesEngine,
} from "../services/comparisonService.js";
import {
  getCountryRankings,
  getIndiaGlobalPosition,
  getIndiaRankingOverview,
  getPublicRankingBySlug,
  getPublicRankingEntries,
  getPublicRankingHistory,
  getPublicRankingMethodology,
  getStateRankingDetail,
  getStateRankingHistory,
  listPublicRankingCategories,
  listPublicRankings,
  listPublicStatesWithRankings,
} from "../services/rankingService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

export const listRankingCategoriesCtrl = wrap(async (_req, res) =>
  sendSuccess(
    res,
    await listPublicRankingCategories(),
    "Ranking categories fetched successfully",
    200
  )
);

export const listRankingsCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicRankings(req.query), "Rankings fetched successfully", 200)
);

export const getRankingDetailCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicRankingBySlug(req.params.slug),
    "Ranking details fetched successfully",
    200
  )
);

export const getRankingEntriesCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicRankingEntries(req.params.slug, req.query),
    "Ranking entries fetched successfully",
    200
  )
);

export const getRankingMethodologyCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicRankingMethodology(req.params.slug),
    "Ranking methodology fetched successfully",
    200
  )
);

export const getRankingHistoryCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicRankingHistory(req.params.slug, req.query),
    "Ranking history fetched successfully",
    200
  )
);

export const getIndiaGlobalPositionCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getIndiaGlobalPosition(req.query),
    "India global positions fetched successfully",
    200
  )
);

export const getIndiaRankingOverviewCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getIndiaRankingOverview(req.query),
    "India ranking overview fetched successfully",
    200
  )
);

export const getCountryRankingsCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getCountryRankings(req.params.countryCode, req.query),
    "Country rankings fetched successfully",
    200
  )
);

export const compareCountryPeersCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await compareCountries(req.query),
    "Country comparison generated successfully",
    200
  )
);

export const listStatesWithRankingsCtrl = wrap(async (_req, res) =>
  sendSuccess(
    res,
    await listPublicStatesWithRankings(),
    "States with verified rankings fetched successfully",
    200
  )
);

export const getStateRankingDetailCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getStateRankingDetail(req.params.stateCode, req.query),
    "State rankings fetched successfully",
    200
  )
);

export const getStateRankingHistoryCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getStateRankingHistory(req.params.stateCode),
    "State ranking history fetched successfully",
    200
  )
);

export const compareCountriesCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await compareCountries(req.query),
    "Country comparison generated successfully",
    200
  )
);

export const compareStatesCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await compareStatesEngine(req.query),
    "State comparison generated successfully",
    200
  )
);

export const compareRankingsCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await compareRankings(req.query),
    "Ranking comparison generated successfully",
    200
  )
);

export const compareIndicatorsCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await compareIndicators(req.query),
    "Indicator comparison generated successfully",
    200
  )
);

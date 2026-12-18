import { getPublicFactCheckBySlug, listPublicFactChecks } from "../services/factCheckService.js";
import {
  compareManifestos,
  getPublicManifestoBySlug,
  getPublicManifestoCategories,
  getPublicManifestoPromises,
  getPublicManifestoSummary,
  getPublicPromiseById,
  getPublicPromiseEvidence,
  getPublicPromiseHistory,
  listPublicManifestos,
  listPublicPromises,
} from "../services/manifestoService.js";
import {
  getManifestoLibraryBySlug,
  listManifestoLibrary,
} from "../services/manifestoLibraryService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

export const listManifestos = wrap(async (req, res) =>
  sendSuccess(res, await listPublicManifestos(req.query), "Manifestos fetched successfully", 200)
);

export const listManifestoLibraryCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listManifestoLibrary(req.query), "Manifesto PDF library fetched from MongoDB", 200)
);

export const getManifestoLibraryDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getManifestoLibraryBySlug(req.params.slug), "Manifesto PDF document fetched from MongoDB", 200)
);

export const compareManifestosCtrl = wrap(async (req, res) =>
  sendSuccess(res, await compareManifestos(req.query), "Manifesto comparison generated", 200)
);

export const getManifestoDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicManifestoBySlug(req.params.slug),
    "Manifesto fetched successfully",
    200
  )
);

export const getManifestoPromisesCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicManifestoPromises(req.params.slug, req.query),
    "Manifesto promises fetched successfully",
    200
  )
);

export const getManifestoCategoriesCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicManifestoCategories(req.params.slug),
    "Manifesto categories fetched successfully",
    200
  )
);

export const getManifestoSummaryCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicManifestoSummary(req.params.slug),
    "Manifesto summary fetched successfully",
    200
  )
);

export const listPromisesCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicPromises(req.query), "Promises fetched successfully", 200)
);

export const getPromiseDetailCtrl = wrap(async (req, res) =>
  sendSuccess(res, await getPublicPromiseById(req.params.id), "Promise fetched successfully", 200)
);

export const getPromiseEvidenceCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicPromiseEvidence(req.params.id),
    "Promise evidence fetched successfully",
    200
  )
);

export const getPromiseHistoryCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getPublicPromiseHistory(req.params.id),
    "Promise status history fetched successfully",
    200
  )
);

export const listFactChecksCtrl = wrap(async (req, res) =>
  sendSuccess(res, await listPublicFactChecks(req.query), "Fact-checks fetched successfully", 200)
);

export const getFactCheckDetailCtrl = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await getPublicFactCheckBySlug(req.params.slug) },
    "Fact-check fetched successfully",
    200
  )
);

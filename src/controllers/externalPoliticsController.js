import {
  listMpladsMps as listMpladsMpsService,
  listMpladsWorks as listMpladsWorksService,
} from "../integrations/indiaElections/indiaElections.service.js";
import {
  getLokSabhaMpBySlug as getLokSabhaMpBySlugService,
  getMlaBySlug as getMlaBySlugService,
  getMaharashtraMlaBySlug as getMaharashtraMlaBySlugService,
  listLokSabhaMps as listLokSabhaMpsService,
  listMlas as listMlasService,
  listMaharashtraMlas as listMaharashtraMlasService,
} from "../integrations/myneta/myneta.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

export const listLokSabhaMps = wrap(async (req, res) =>
  sendSuccess(res, await listLokSabhaMpsService(req.query), "2024 Lok Sabha MPs fetched successfully", 200)
);

export const getLokSabhaMpDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getLokSabhaMpBySlugService(req.params.slug),
    "Lok Sabha MP affidavit profile fetched successfully",
    200
  )
);

export const listMlas = wrap(async (req, res) =>
  sendSuccess(res, await listMlasService(req.query), "State MLAs fetched successfully", 200)
);

export const getMlaDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getMlaBySlugService(req.params.slug),
    "MLA affidavit profile fetched successfully",
    200
  )
);

export const listMaharashtraMlas = wrap(async (req, res) =>
  sendSuccess(res, await listMaharashtraMlasService(req.query), "Maharashtra MLAs fetched successfully", 200)
);

export const getMaharashtraMlaDetail = wrap(async (req, res) =>
  sendSuccess(
    res,
    await getMaharashtraMlaBySlugService(req.params.slug),
    "Maharashtra MLA affidavit profile fetched successfully",
    200
  )
);

export const listMpladsMps = wrap(async (req, res) =>
  sendSuccess(res, await listMpladsMpsService(req.query), "MPLADS MP summaries fetched successfully", 200)
);

export const listMpladsWorks = wrap(async (req, res) =>
  sendSuccess(res, await listMpladsWorksService(req.query), "MPLADS development works fetched successfully", 200)
);

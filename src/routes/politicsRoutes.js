import { Router } from "express";
import {
  getConstituencyDetail,
  getConstituencyResults,
  getElectionDetail,
  getElectionResults,
  getOverview,
  getParliamentaryRecordDetail,
  getPartyDetail,
  getPolicyDetail,
  getPoliticianDetail,
  getPoliticianParliamentaryRecords,
  getResultDetail,
  listConstituencies,
  listElections,
  listParliamentaryRecords,
  listParties,
  listPolicies,
  listPoliticians,
  listResults,
} from "../controllers/politicsController.js";
import {
  validateObjectIdParam,
  validatePoliticsQuery,
  validateSlugParam,
} from "../validators/politicsValidator.js";

const router = Router();

router.get("/overview", getOverview);

router.get("/parties", validatePoliticsQuery, listParties);
router.get("/parties/:slug", validateSlugParam, getPartyDetail);

router.get("/politicians", validatePoliticsQuery, listPoliticians);
router.get("/politicians/:slug", validateSlugParam, getPoliticianDetail);
router.get(
  "/politicians/:slug/parliamentary-records",
  validateSlugParam,
  validatePoliticsQuery,
  getPoliticianParliamentaryRecords
);

router.get("/constituencies", validatePoliticsQuery, listConstituencies);
router.get("/constituencies/:slug", validateSlugParam, getConstituencyDetail);
router.get(
  "/constituencies/:slug/results",
  validateSlugParam,
  validatePoliticsQuery,
  getConstituencyResults
);

router.get("/elections", validatePoliticsQuery, listElections);
router.get("/elections/:slug", validateSlugParam, getElectionDetail);
router.get(
  "/elections/:slug/results",
  validateSlugParam,
  validatePoliticsQuery,
  getElectionResults
);

router.get("/results", validatePoliticsQuery, listResults);
router.get("/results/:id", validateObjectIdParam("id"), getResultDetail);

router.get("/parliament", validatePoliticsQuery, listParliamentaryRecords);
router.get("/parliament/:id", validateObjectIdParam("id"), getParliamentaryRecordDetail);

router.get("/policies", validatePoliticsQuery, listPolicies);
router.get("/policies/:slug", validateSlugParam, getPolicyDetail);

export default router;

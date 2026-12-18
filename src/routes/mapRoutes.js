import { Router } from "express";
import {
  compareMapRegionsCtrl,
  getMapDistrictDetailCtrl,
  getMapLayerDetailCtrl,
  getMapOverviewCtrl,
  getMapRegionDetailCtrl,
  getMapStateDetailCtrl,
  getMapStateDistrictsCtrl,
  getRegionIndicatorsCtrl,
  getRegionKnowledgeCtrl,
  getRegionRankingsCtrl,
  listMapLayersCtrl,
  listMapRegionsCtrl,
  listMapStatesCtrl,
} from "../controllers/knowledgeController.js";
import {
  getVerifiedMapStateDetailCtrl,
  listVerifiedMapStatesCtrl,
} from "../controllers/verifiedMapController.js";
import {
  validateKnowledgeQuery,
  validateRegionCodeParam,
  validateSlugParam,
  validateStateCodeParam,
} from "../validators/knowledgeValidator.js";

const router = Router();

router.get("/overview", getMapOverviewCtrl);
router.get("/verified", listVerifiedMapStatesCtrl);
router.get("/verified/:stateCode", getVerifiedMapStateDetailCtrl);
router.get("/layers", validateKnowledgeQuery, listMapLayersCtrl);
router.get("/layers/:slug", validateSlugParam, getMapLayerDetailCtrl);
router.get("/regions", validateKnowledgeQuery, listMapRegionsCtrl);
router.get("/regions/:code/indicators", validateRegionCodeParam("code"), validateKnowledgeQuery, getRegionIndicatorsCtrl);
router.get("/regions/:code/rankings", validateRegionCodeParam("code"), validateKnowledgeQuery, getRegionRankingsCtrl);
router.get("/regions/:code/knowledge", validateRegionCodeParam("code"), validateKnowledgeQuery, getRegionKnowledgeCtrl);
router.get("/regions/:code", validateRegionCodeParam("code"), getMapRegionDetailCtrl);
router.get("/states", listMapStatesCtrl);
router.get("/states/:stateCode/districts", validateStateCodeParam, validateKnowledgeQuery, getMapStateDistrictsCtrl);
router.get("/states/:stateCode", validateStateCodeParam, getMapStateDetailCtrl);
router.get("/districts/:districtCode", validateRegionCodeParam("districtCode"), getMapDistrictDetailCtrl);
router.get("/compare", validateKnowledgeQuery, compareMapRegionsCtrl);

export default router;

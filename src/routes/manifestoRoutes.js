import { Router } from "express";
import {
  compareManifestosCtrl,
  getManifestoCategoriesCtrl,
  getManifestoDetail,
  getManifestoLibraryDetailCtrl,
  getManifestoPromisesCtrl,
  getManifestoSummaryCtrl,
  listManifestoLibraryCtrl,
  listManifestos,
} from "../controllers/manifestoController.js";
import {
  validateCompareQuery,
  validateManifestoQuery,
  validateSlugParam,
} from "../validators/manifestoValidator.js";

const router = Router();

router.get("/", validateManifestoQuery, listManifestos);
router.get("/library", listManifestoLibraryCtrl);
router.get("/library/:slug", validateSlugParam, getManifestoLibraryDetailCtrl);
// /compare must stay before /:slug so it is never interpreted as a manifesto slug
router.get("/compare", validateCompareQuery, compareManifestosCtrl);
router.get("/:slug", validateSlugParam, getManifestoDetail);
router.get("/:slug/promises", validateSlugParam, validateManifestoQuery, getManifestoPromisesCtrl);
router.get("/:slug/categories", validateSlugParam, getManifestoCategoriesCtrl);
router.get("/:slug/summary", validateSlugParam, getManifestoSummaryCtrl);

export default router;

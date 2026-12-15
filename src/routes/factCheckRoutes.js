import { Router } from "express";
import { getFactCheckDetailCtrl, listFactChecksCtrl } from "../controllers/manifestoController.js";
import { validateManifestoQuery, validateSlugParam } from "../validators/manifestoValidator.js";

const router = Router();

router.get("/", validateManifestoQuery, listFactChecksCtrl);
router.get("/:slug", validateSlugParam, getFactCheckDetailCtrl);

export default router;

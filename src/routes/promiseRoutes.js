import { Router } from "express";
import {
  getPromiseDetailCtrl,
  getPromiseEvidenceCtrl,
  getPromiseHistoryCtrl,
  listPromisesCtrl,
} from "../controllers/manifestoController.js";
import { validateManifestoQuery, validateObjectIdParam } from "../validators/manifestoValidator.js";

const router = Router();

router.get("/", validateManifestoQuery, listPromisesCtrl);
router.get("/:id", validateObjectIdParam("id"), getPromiseDetailCtrl);
router.get("/:id/evidence", validateObjectIdParam("id"), getPromiseEvidenceCtrl);
router.get("/:id/history", validateObjectIdParam("id"), getPromiseHistoryCtrl);

export default router;

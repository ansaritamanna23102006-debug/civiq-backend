import { Router } from "express";
import {
  createConstituencyAdmin,
  createElectionAdmin,
  createParliamentaryAdmin,
  createPartyAdmin,
  createPolicyAdmin,
  createPoliticianAdmin,
  createResultAdmin,
  deleteConstituencyAdmin,
  deleteElectionAdmin,
  deleteParliamentaryAdmin,
  deletePartyAdmin,
  deletePolicyAdmin,
  deletePoliticianAdmin,
  deleteResultAdmin,
  listConstituenciesAdmin,
  listElectionsAdmin,
  listParliamentaryAdmin,
  listPartiesAdmin,
  listPoliciesAdmin,
  listPoliticiansAdmin,
  listResultsAdmin,
  setConstituencyStatusAdmin,
  setElectionStatusAdmin,
  setPartyStatusAdmin,
  setPolicyStatusAdmin,
  setPoliticianStatusAdmin,
  updateConstituencyAdmin,
  updateElectionAdmin,
  updateParliamentaryAdmin,
  updatePartyAdmin,
  updatePolicyAdmin,
  updatePoliticianAdmin,
  updateResultAdmin,
  verifyConstituencyAdmin,
  verifyElectionAdmin,
  verifyParliamentaryAdmin,
  verifyPartyAdmin,
  verifyPolicyAdmin,
  verifyPoliticianAdmin,
  verifyResultAdmin,
} from "../controllers/politicsAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateConstituency,
  validateCreateElection,
  validateCreateElectionResult,
  validateCreateParliamentaryRecord,
  validateCreateParty,
  validateCreatePolicy,
  validateCreatePolitician,
  validateObjectIdParam,
  validatePoliticsQuery,
  validateStatusFlag,
  validateUpdateConstituency,
  validateUpdateElection,
  validateUpdateElectionResult,
  validateUpdateParliamentaryRecord,
  validateUpdateParty,
  validateUpdatePolicy,
  validateUpdatePolitician,
  validateVerificationStatusBody,
} from "../validators/politicsValidator.js";

const router = Router();

router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

// Parties
router.get("/parties", validatePoliticsQuery, listPartiesAdmin);
router.post("/parties", validateCreateParty, createPartyAdmin);
router.patch("/parties/:id", validateObjectIdParam("id"), validateUpdateParty, updatePartyAdmin);
router.patch(
  "/parties/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyPartyAdmin
);
router.patch(
  "/parties/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  setPartyStatusAdmin
);
router.delete("/parties/:id", validateObjectIdParam("id"), deletePartyAdmin);

// Politicians
router.get("/politicians", validatePoliticsQuery, listPoliticiansAdmin);
router.post("/politicians", validateCreatePolitician, createPoliticianAdmin);
router.patch(
  "/politicians/:id",
  validateObjectIdParam("id"),
  validateUpdatePolitician,
  updatePoliticianAdmin
);
router.patch(
  "/politicians/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyPoliticianAdmin
);
router.patch(
  "/politicians/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  setPoliticianStatusAdmin
);
router.delete("/politicians/:id", validateObjectIdParam("id"), deletePoliticianAdmin);

// Constituencies
router.get("/constituencies", validatePoliticsQuery, listConstituenciesAdmin);
router.post("/constituencies", validateCreateConstituency, createConstituencyAdmin);
router.patch(
  "/constituencies/:id",
  validateObjectIdParam("id"),
  validateUpdateConstituency,
  updateConstituencyAdmin
);
router.patch(
  "/constituencies/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyConstituencyAdmin
);
router.patch(
  "/constituencies/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  setConstituencyStatusAdmin
);
router.delete("/constituencies/:id", validateObjectIdParam("id"), deleteConstituencyAdmin);

// Elections
router.get("/elections", validatePoliticsQuery, listElectionsAdmin);
router.post("/elections", validateCreateElection, createElectionAdmin);
router.patch("/elections/:id", validateObjectIdParam("id"), validateUpdateElection, updateElectionAdmin);
router.patch(
  "/elections/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyElectionAdmin
);
router.patch(
  "/elections/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  setElectionStatusAdmin
);
router.delete("/elections/:id", validateObjectIdParam("id"), deleteElectionAdmin);

// Results
router.get("/results", validatePoliticsQuery, listResultsAdmin);
router.post("/results", validateCreateElectionResult, createResultAdmin);
router.patch(
  "/results/:id",
  validateObjectIdParam("id"),
  validateUpdateElectionResult,
  updateResultAdmin
);
router.patch(
  "/results/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyResultAdmin
);
router.delete("/results/:id", validateObjectIdParam("id"), deleteResultAdmin);

// Parliamentary Records
router.get("/parliament", validatePoliticsQuery, listParliamentaryAdmin);
router.post("/parliament", validateCreateParliamentaryRecord, createParliamentaryAdmin);
router.patch(
  "/parliament/:id",
  validateObjectIdParam("id"),
  validateUpdateParliamentaryRecord,
  updateParliamentaryAdmin
);
router.patch(
  "/parliament/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyParliamentaryAdmin
);
router.delete("/parliament/:id", validateObjectIdParam("id"), deleteParliamentaryAdmin);

// Government Policies
router.get("/policies", validatePoliticsQuery, listPoliciesAdmin);
router.post("/policies", validateCreatePolicy, createPolicyAdmin);
router.patch("/policies/:id", validateObjectIdParam("id"), validateUpdatePolicy, updatePolicyAdmin);
router.patch(
  "/policies/:id/verify",
  validateObjectIdParam("id"),
  validateVerificationStatusBody,
  verifyPolicyAdmin
);
router.patch(
  "/policies/:id/status",
  validateObjectIdParam("id"),
  validateStatusFlag,
  setPolicyStatusAdmin
);
router.delete("/policies/:id", validateObjectIdParam("id"), deletePolicyAdmin);

export default router;

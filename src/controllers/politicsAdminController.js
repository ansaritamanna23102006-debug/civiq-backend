import {
  createConstituency,
  createElection,
  createParliamentaryRecord,
  createParty,
  createPolicy,
  createPolitician,
  createResult,
  deleteConstituency,
  deleteElection,
  deleteParliamentaryRecord,
  deleteParty,
  deletePolicy,
  deletePolitician,
  deleteResult,
  listAdminConstituencies,
  listAdminElections,
  listAdminParliamentaryRecords,
  listAdminParties,
  listAdminPolicies,
  listAdminPoliticians,
  listAdminResults,
  setConstituencyStatus,
  setElectionStatus,
  setPartyStatus,
  setPolicyStatus,
  setPoliticianStatus,
  updateConstituency,
  updateElection,
  updateParliamentaryRecord,
  updateParty,
  updatePolicy,
  updatePolitician,
  updateResult,
  verifyConstituency,
  verifyElection,
  verifyParliamentaryRecord,
  verifyParty,
  verifyPolicy,
  verifyPolitician,
  verifyResult,
} from "../services/politicsAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

// Parties
export const listPartiesAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminParties(req.query), "Admin political parties fetched", 200)
);
export const createPartyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { party: await createParty(req.body, req.user.id) },
    "Political party created successfully",
    201
  )
);
export const updatePartyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { party: await updateParty(req.params.id, req.body, req.user.id) },
    "Political party updated successfully",
    200
  )
);
export const verifyPartyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { party: await verifyParty(req.params.id, req.body.verificationStatus, req.user.id) },
    "Political party verification updated",
    200
  )
);
export const setPartyStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { party: await setPartyStatus(req.params.id, req.body.isActive, req.user.id) },
    "Political party status updated",
    200
  )
);
export const deletePartyAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteParty(req.params.id), "Political party deleted", 200)
);

// Politicians
export const listPoliticiansAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminPoliticians(req.query), "Admin politicians fetched", 200)
);
export const createPoliticianAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { politician: await createPolitician(req.body, req.user.id) },
    "Politician profile created successfully",
    201
  )
);
export const updatePoliticianAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { politician: await updatePolitician(req.params.id, req.body, req.user.id) },
    "Politician profile updated successfully",
    200
  )
);
export const verifyPoliticianAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { politician: await verifyPolitician(req.params.id, req.body.verificationStatus, req.user.id) },
    "Politician verification updated",
    200
  )
);
export const setPoliticianStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { politician: await setPoliticianStatus(req.params.id, req.body.isActive, req.user.id) },
    "Politician status updated",
    200
  )
);
export const deletePoliticianAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deletePolitician(req.params.id), "Politician profile deleted", 200)
);

// Constituencies
export const listConstituenciesAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminConstituencies(req.query), "Admin constituencies fetched", 200)
);
export const createConstituencyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { constituency: await createConstituency(req.body, req.user.id) },
    "Constituency created successfully",
    201
  )
);
export const updateConstituencyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { constituency: await updateConstituency(req.params.id, req.body, req.user.id) },
    "Constituency updated successfully",
    200
  )
);
export const verifyConstituencyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      constituency: await verifyConstituency(
        req.params.id,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Constituency verification updated",
    200
  )
);
export const setConstituencyStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { constituency: await setConstituencyStatus(req.params.id, req.body.isActive, req.user.id) },
    "Constituency status updated",
    200
  )
);
export const deleteConstituencyAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteConstituency(req.params.id), "Constituency deleted", 200)
);

// Elections
export const listElectionsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminElections(req.query), "Admin elections fetched", 200)
);
export const createElectionAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { election: await createElection(req.body, req.user.id) },
    "Election created successfully",
    201
  )
);
export const updateElectionAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { election: await updateElection(req.params.id, req.body, req.user.id) },
    "Election updated successfully",
    200
  )
);
export const verifyElectionAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { election: await verifyElection(req.params.id, req.body.verificationStatus, req.user.id) },
    "Election verification updated",
    200
  )
);
export const setElectionStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { election: await setElectionStatus(req.params.id, req.body.isActive, req.user.id) },
    "Election status updated",
    200
  )
);
export const deleteElectionAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteElection(req.params.id), "Election deleted", 200)
);

// Results
export const listResultsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminResults(req.query), "Admin election results fetched", 200)
);
export const createResultAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { result: await createResult(req.body, req.user.id) },
    "Election result created successfully",
    201
  )
);
export const updateResultAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { result: await updateResult(req.params.id, req.body, req.user.id) },
    "Election result updated successfully",
    200
  )
);
export const verifyResultAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { result: await verifyResult(req.params.id, req.body.verificationStatus, req.user.id) },
    "Election result verification updated",
    200
  )
);
export const deleteResultAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteResult(req.params.id), "Election result deleted", 200)
);

// Parliamentary Records
export const listParliamentaryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listAdminParliamentaryRecords(req.query),
    "Admin parliamentary records fetched",
    200
  )
);
export const createParliamentaryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { record: await createParliamentaryRecord(req.body, req.user.id) },
    "Parliamentary record created successfully",
    201
  )
);
export const updateParliamentaryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { record: await updateParliamentaryRecord(req.params.id, req.body, req.user.id) },
    "Parliamentary record updated successfully",
    200
  )
);
export const verifyParliamentaryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      record: await verifyParliamentaryRecord(
        req.params.id,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Parliamentary record verification updated",
    200
  )
);
export const deleteParliamentaryAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteParliamentaryRecord(req.params.id), "Parliamentary record deleted", 200)
);

// Government Policies
export const listPoliciesAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminPolicies(req.query), "Admin government policies fetched", 200)
);
export const createPolicyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { policy: await createPolicy(req.body, req.user.id) },
    "Government policy created successfully",
    201
  )
);
export const updatePolicyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { policy: await updatePolicy(req.params.id, req.body, req.user.id) },
    "Government policy updated successfully",
    200
  )
);
export const verifyPolicyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { policy: await verifyPolicy(req.params.id, req.body.verificationStatus, req.user.id) },
    "Government policy verification updated",
    200
  )
);
export const setPolicyStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { policy: await setPolicyStatus(req.params.id, req.body.isActive, req.user.id) },
    "Government policy status updated",
    200
  )
);
export const deletePolicyAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deletePolicy(req.params.id), "Government policy deleted", 200)
);

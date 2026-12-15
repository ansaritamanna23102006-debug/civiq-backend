import {
  archiveFactCheck,
  createFactCheck,
  getAdminFactCheckById,
  listAdminFactChecks,
  publishFactCheck,
  rejectFactCheck,
  submitFactCheckForReview,
  updateFactCheck,
  verifyFactCheck,
} from "../services/factCheckAdminService.js";
import {
  archiveManifesto,
  archivePromise,
  createManifesto,
  createPromise,
  createPromiseComparison,
  createPromiseEvidence,
  deleteEvidence,
  deleteManifesto,
  listAdminManifestos,
  listAdminPromises,
  publishManifesto,
  reconcilePromiseEvidenceStatus,
  updateEvidence,
  updateManifesto,
  updatePromise,
  updatePromiseStatus,
  verifyEvidence,
  verifyManifesto,
  verifyPromise,
  verifyPromiseComparison,
} from "../services/manifestoAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

// Manifestos
export const listManifestosAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminManifestos(req.query), "Admin manifestos fetched", 200)
);
export const createManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { manifesto: await createManifesto(req.body, req.user.id) },
    "Manifesto created successfully",
    201
  )
);
export const updateManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { manifesto: await updateManifesto(req.params.id, req.body, req.user.id) },
    "Manifesto updated successfully",
    200
  )
);
export const verifyManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { manifesto: await verifyManifesto(req.params.id, req.body.verificationStatus, req.user.id) },
    "Manifesto verification updated",
    200
  )
);
export const publishManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { manifesto: await publishManifesto(req.params.id, req.user.id) },
    "Manifesto published successfully",
    200
  )
);
export const archiveManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { manifesto: await archiveManifesto(req.params.id, req.user.id) },
    "Manifesto archived successfully",
    200
  )
);
export const deleteManifestoAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteManifesto(req.params.id), "Manifesto deleted", 200)
);

// Comparisons
export const createComparisonAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { comparison: await createPromiseComparison(req.body, req.user.id) },
    "Promise comparison created successfully",
    201
  )
);
export const verifyComparisonAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      comparison: await verifyPromiseComparison(
        req.params.id,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Promise comparison verification updated",
    200
  )
);

// Promises
export const listPromisesAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminPromises(req.query), "Admin promises fetched", 200)
);
export const createPromiseAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { promise: await createPromise(req.body, req.user.id) },
    "Manifesto promise created successfully",
    201
  )
);
export const updatePromiseAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { promise: await updatePromise(req.params.id, req.body, req.user.id) },
    "Manifesto promise updated successfully",
    200
  )
);
export const updatePromiseStatusAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { promise: await updatePromiseStatus(req.params.id, req.body, req.user.id) },
    "Promise implementation status updated",
    200
  )
);
export const verifyPromiseAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { promise: await verifyPromise(req.params.id, req.body.verificationStatus, req.user.id) },
    "Promise verification updated",
    200
  )
);
export const archivePromiseAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { promise: await archivePromise(req.params.id, req.user.id) },
    "Promise archived successfully",
    200
  )
);

// Evidence
export const createPromiseEvidenceAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { evidence: await createPromiseEvidence(req.params.id, req.body, req.user.id) },
    "Promise evidence created successfully",
    201
  )
);
export const reconcilePromiseEvidenceAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { reconciliation: await reconcilePromiseEvidenceStatus(req.params.id, { actorId: req.user.id }) },
    "Promise evidence reconciled",
    200
  )
);
export const updateEvidenceAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { evidence: await updateEvidence(req.params.evidenceId, req.body, req.user.id) },
    "Promise evidence updated successfully",
    200
  )
);
export const verifyEvidenceAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      evidence: await verifyEvidence(
        req.params.evidenceId,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Promise evidence verification updated",
    200
  )
);
export const deleteEvidenceAdmin = wrap(async (req, res) =>
  sendSuccess(res, await deleteEvidence(req.params.evidenceId), "Promise evidence deleted", 200)
);

// Fact Checks
export const listFactChecksAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminFactChecks(req.query), "Admin fact-checks fetched", 200)
);
export const getFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await getAdminFactCheckById(req.params.id) },
    "Admin fact-check fetched",
    200
  )
);
export const createFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await createFactCheck(req.body, req.user.id) },
    "Fact-check created successfully",
    201
  )
);
export const updateFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await updateFactCheck(req.params.id, req.body, req.user.id) },
    "Fact-check updated successfully",
    200
  )
);
export const submitFactCheckReviewAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await submitFactCheckForReview(req.params.id, req.body, req.user.id) },
    "Fact-check submitted for review",
    200
  )
);
export const verifyFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await verifyFactCheck(req.params.id, req.body, req.user.id) },
    "Fact-check verified successfully",
    200
  )
);
export const publishFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await publishFactCheck(req.params.id, req.body, req.user.id) },
    "Fact-check published successfully",
    200
  )
);
export const rejectFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await rejectFactCheck(req.params.id, req.body, req.user.id) },
    "Fact-check status updated",
    200
  )
);
export const archiveFactCheckAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { factCheck: await archiveFactCheck(req.params.id, req.body, req.user.id) },
    "Fact-check archived successfully",
    200
  )
);

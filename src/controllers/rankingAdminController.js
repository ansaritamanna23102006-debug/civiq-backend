import {
  approveMethodology,
  archiveMethodology,
  archiveRankingIndex,
  calculateDerivedRanking,
  createMethodology,
  createRankingCategory,
  createRankingEntry,
  createRankingIndex,
  deleteRankingCategory,
  deleteRankingEntry,
  listAdminMethodologies,
  listAdminRankingCategories,
  listAdminRankingEntries,
  listAdminRankings,
  publishRankingIndex,
  updateMethodology,
  updateRankingCategory,
  updateRankingEntry,
  updateRankingIndex,
  verifyRankingEntry,
  verifyRankingIndex,
} from "../services/rankingAdminService.js";
import { sendSuccess } from "../utils/apiResponse.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res, next);
  } catch (err) {
    return next(err);
  }
};

// Categories
export const listRankingCategoriesAdmin = wrap(async (_req, res) =>
  sendSuccess(
    res,
    await listAdminRankingCategories(),
    "Admin ranking categories fetched successfully",
    200
  )
);

export const createRankingCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { category: await createRankingCategory(req.body, req.user.id) },
    "Ranking category created successfully",
    201
  )
);

export const updateRankingCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { category: await updateRankingCategory(req.params.id, req.body, req.user.id) },
    "Ranking category updated successfully",
    200
  )
);

export const deleteRankingCategoryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await deleteRankingCategory(req.params.id),
    "Ranking category deleted successfully",
    200
  )
);

// Methodologies
export const listMethodologiesAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listAdminMethodologies(req.query),
    "Admin methodologies fetched successfully",
    200
  )
);

export const createMethodologyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { methodology: await createMethodology(req.body, req.user.id) },
    "Ranking methodology created successfully",
    201
  )
);

export const updateMethodologyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { methodology: await updateMethodology(req.params.id, req.body, req.user.id) },
    "Ranking methodology updated successfully",
    200
  )
);

export const approveMethodologyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { methodology: await approveMethodology(req.params.id, req.user.id) },
    "Ranking methodology approved successfully",
    200
  )
);

export const archiveMethodologyAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { methodology: await archiveMethodology(req.params.id, req.user.id) },
    "Ranking methodology archived successfully",
    200
  )
);

// Rankings
export const listRankingsAdmin = wrap(async (req, res) =>
  sendSuccess(res, await listAdminRankings(req.query), "Admin rankings fetched successfully", 200)
);

export const createRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { ranking: await createRankingIndex(req.body, req.user.id) },
    "Ranking index created successfully",
    201
  )
);

export const updateRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { ranking: await updateRankingIndex(req.params.id, req.body, req.user.id) },
    "Ranking index updated successfully",
    200
  )
);

export const verifyRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      ranking: await verifyRankingIndex(
        req.params.id,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Ranking index verification updated successfully",
    200
  )
);

export const publishRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { ranking: await publishRankingIndex(req.params.id, req.user.id) },
    "Ranking index published successfully",
    200
  )
);

export const archiveRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { ranking: await archiveRankingIndex(req.params.id, req.user.id) },
    "Ranking index archived successfully",
    200
  )
);

export const calculateDerivedRankingAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await calculateDerivedRanking(req.params.id, req.body, req.user.id),
    "Derived ranking calculated successfully",
    200
  )
);

// Entries
export const listRankingEntriesAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await listAdminRankingEntries(req.query),
    "Admin ranking entries fetched successfully",
    200
  )
);

export const createRankingEntryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { entry: await createRankingEntry(req.params.id, req.body, req.user.id) },
    "Ranking entry created successfully",
    201
  )
);

export const updateRankingEntryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    { entry: await updateRankingEntry(req.params.entryId, req.body, req.user.id) },
    "Ranking entry updated successfully",
    200
  )
);

export const verifyRankingEntryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    {
      entry: await verifyRankingEntry(
        req.params.entryId,
        req.body.verificationStatus,
        req.user.id
      ),
    },
    "Ranking entry verification updated successfully",
    200
  )
);

export const deleteRankingEntryAdmin = wrap(async (req, res) =>
  sendSuccess(
    res,
    await deleteRankingEntry(req.params.entryId),
    "Ranking entry deleted successfully",
    200
  )
);

import { Router } from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  createDataSource,
  deleteDataSource,
  listDataSources,
  updateDataSource,
} from "../services/dataSourceService.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { validateObjectIdParam } from "../validators/commonValidator.js";
import {
  validateCreateDataSource,
  validateUpdateDataSource,
} from "../validators/indicatorValidator.js";

const router = Router();
router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

router.get("/", async (req, res, next) => {
  try {
    const dataSources = await listDataSources(req.query);
    return sendSuccess(res, { dataSources }, "Data sources fetched successfully", 200);
  } catch (err) {
    return next(err);
  }
});

router.post("/", validateCreateDataSource, async (req, res, next) => {
  try {
    const dataSource = await createDataSource(req.body, req.user._id);
    return sendSuccess(res, { dataSource }, "Data source created successfully", 201);
  } catch (err) {
    return next(err);
  }
});

router.patch("/:id", validateObjectIdParam("id"), validateUpdateDataSource, async (req, res, next) => {
  try {
    const dataSource = await updateDataSource(req.params.id, req.body, req.user._id);
    return sendSuccess(res, { dataSource }, "Data source updated successfully", 200);
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", validateObjectIdParam("id"), async (req, res, next) => {
  try {
    await deleteDataSource(req.params.id);
    return sendSuccess(res, {}, "Data source deleted successfully", 200);
  } catch (err) {
    return next(err);
  }
});

export default router;

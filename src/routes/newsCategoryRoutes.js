import { Router } from "express";
import {
  createNewsCategory,
  deleteNewsCategory,
  getCategoryBySlug,
  listCategories,
  updateNewsCategory,
} from "../controllers/newsCategoryController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateCategory,
  validateObjectIdParam,
  validateSlugParam,
  validateUpdateCategory,
} from "../validators/newsValidator.js";

const router = Router();

router.get("/", listCategories);
router.get("/:slug", validateSlugParam, getCategoryBySlug);
router.post("/", authMiddleware, roleMiddleware(USER_ROLES.ADMIN), validateCreateCategory, createNewsCategory);
router.patch(
  "/:id",
  authMiddleware,
  roleMiddleware(USER_ROLES.ADMIN),
  validateObjectIdParam("id"),
  validateUpdateCategory,
  updateNewsCategory
);
router.delete(
  "/:id",
  authMiddleware,
  roleMiddleware(USER_ROLES.ADMIN),
  validateObjectIdParam("id"),
  deleteNewsCategory
);

export default router;

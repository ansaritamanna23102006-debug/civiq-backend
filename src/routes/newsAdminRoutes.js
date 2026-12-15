import { Router } from "express";
import {
  archiveNews,
  createNews,
  deleteNews,
  listAdminNews,
  publishNews,
  updateNews,
  verifyNews,
} from "../controllers/newsAdminController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import roleMiddleware from "../middlewares/roleMiddleware.js";
import { USER_ROLES } from "../models/User.js";
import {
  validateCreateNews,
  validateObjectIdParam,
  validatePublicNewsQuery,
  validateUpdateNews,
  validateVerifyNews,
} from "../validators/newsValidator.js";

const router = Router();

router.use(authMiddleware, roleMiddleware(USER_ROLES.ADMIN));

router.get("/", validatePublicNewsQuery, listAdminNews);
router.post("/", validateCreateNews, createNews);
router.patch("/:id", validateObjectIdParam("id"), validateUpdateNews, updateNews);
router.patch("/:id/publish", validateObjectIdParam("id"), publishNews);
router.patch("/:id/verify", validateObjectIdParam("id"), validateVerifyNews, verifyNews);
router.patch("/:id/archive", validateObjectIdParam("id"), archiveNews);
router.delete("/:id", validateObjectIdParam("id"), deleteNews);

export default router;

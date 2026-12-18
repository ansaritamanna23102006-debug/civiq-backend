import { Router } from "express";
import rateLimit from "express-rate-limit";
import env from "../config/env.js";
import { changePassword, getMe, saveBookmark, updateMe } from "../controllers/userController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { sendError } from "../utils/apiResponse.js";
import {
  validatePasswordChange,
  validateProfileUpdate,
} from "../validators/authValidator.js";

const router = Router();

export const passwordChangeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === "test" ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    sendError(res, "Too many password change attempts, please try again later.", 429),
});

router.use(authMiddleware);

router.get("/me", getMe);
router.patch("/me", validateProfileUpdate, updateMe);
router.patch("/me/bookmark", saveBookmark);
router.patch("/me/password", passwordChangeRateLimiter, validatePasswordChange, changePassword);

export default router;

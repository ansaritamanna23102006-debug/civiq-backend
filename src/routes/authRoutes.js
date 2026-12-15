import { Router } from "express";
import rateLimit from "express-rate-limit";
import env from "../config/env.js";
import { getMe, login, logout, register } from "../controllers/authController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { sendError } from "../utils/apiResponse.js";
import { validateLogin, validateRegister } from "../validators/authValidator.js";

const router = Router();

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === "test" ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    sendError(res, "Too many authentication attempts, please try again later.", 429),
});

router.post("/register", authRateLimiter, validateRegister, register);
router.post("/login", authRateLimiter, validateLogin, login);
router.get("/me", authMiddleware, getMe);
router.post("/logout", authMiddleware, logout);

export default router;

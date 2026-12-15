import { loginUser, logoutUser, registerUser } from "../services/authService.js";
import { getUserProfile } from "../services/userService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function register(req, res, next) {
  try {
    const result = await registerUser(req.body);
    return sendSuccess(res, result, "User registered successfully", 201);
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser(req.body);
    return sendSuccess(res, result, "Login successful", 200);
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const profile = await getUserProfile(req.user.id);
    return sendSuccess(res, { user: profile }, "Authenticated user fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const result = await logoutUser({
      jti: req.auth?.jti,
      userId: req.user.id,
      exp: req.auth?.exp,
    });
    return sendSuccess(res, result, "Logged out successfully", 200);
  } catch (err) {
    return next(err);
  }
}

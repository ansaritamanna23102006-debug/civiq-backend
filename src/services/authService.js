import env from "../config/env.js";
import User, { USER_ROLES } from "../models/User.js";
import { ApiError } from "../utils/apiResponse.js";
import { revokeToken, signAccessToken } from "../utils/tokenUtils.js";

export async function registerUser({ fullName, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail }).lean();
  if (existingUser) {
    throw new ApiError(409, "Email is already registered");
  }

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    password,
    role: USER_ROLES.USER,
    isEmailVerified: false,
  });

  return {
    user: user.toSafeProfile(),
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select("+password");
  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const passwordMatches = await user.comparePassword(password);
  if (!passwordMatches) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.isActive) {
    throw new ApiError(403, "Account is inactive");
  }

  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = signAccessToken(user);

  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn: env.jwtAccessExpiresIn,
    user: user.toSafeProfile(),
  };
}

export async function logoutUser({ jti, userId, exp }) {
  await revokeToken({ jti, userId, exp });
  return { loggedOut: true };
}

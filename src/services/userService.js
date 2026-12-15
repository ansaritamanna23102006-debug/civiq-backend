import User from "../models/User.js";
import { ApiError } from "../utils/apiResponse.js";
import { revokeToken } from "../utils/tokenUtils.js";

export async function getUserProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return user.toSafeProfile();
}

export async function updateUserProfile(userId, { fullName }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  user.fullName = fullName.trim();
  await user.save();

  return user.toSafeProfile();
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, tokenMeta = {}) {
  const user = await User.findById(userId).select("+password");
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const currentMatches = await user.comparePassword(currentPassword);
  if (!currentMatches) {
    throw new ApiError(401, "Current password is incorrect");
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  await user.save();

  if (tokenMeta?.jti && tokenMeta?.exp) {
    await revokeToken({ jti: tokenMeta.jti, userId: user._id, exp: tokenMeta.exp });
  }

  return { passwordUpdated: true };
}

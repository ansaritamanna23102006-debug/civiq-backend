import {
  changeUserPassword,
  getUserProfile,
  updateConstitutionBookmark,
  updateUserProfile,
} from "../services/userService.js";
import { sendSuccess } from "../utils/apiResponse.js";

export async function getMe(req, res, next) {
  try {
    const user = await getUserProfile(req.user.id);
    return sendSuccess(res, { user }, "User profile fetched", 200);
  } catch (err) {
    return next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const user = await updateUserProfile(req.user.id, req.body);
    return sendSuccess(res, { user }, "User profile updated", 200);
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const result = await changeUserPassword(req.user.id, req.body, req.auth);
    return sendSuccess(res, result, "Password updated successfully", 200);
  } catch (err) {
    return next(err);
  }
}

export async function saveBookmark(req, res, next) {
  try {
    const user = await updateConstitutionBookmark(req.user.id, req.body || {});
    return sendSuccess(res, { user }, "Reading bookmark updated", 200);
  } catch (err) {
    return next(err);
  }
}

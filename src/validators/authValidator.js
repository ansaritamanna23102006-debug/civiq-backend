import { ApiError } from "../utils/apiResponse.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

const PROTECTED_PROFILE_FIELDS = [
  "role",
  "email",
  "password",
  "isActive",
  "isEmailVerified",
  "createdAt",
  "updatedAt",
  "lastLoginAt",
  "passwordChangedAt",
];

function validatePasswordStrength(password, fieldLabel = "Password") {
  if (typeof password !== "string" || password.length === 0) {
    return `${fieldLabel} is required`;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `${fieldLabel} must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return `${fieldLabel} must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`;
  }
  return null;
}

function failValidation(errors, next) {
  return next(new ApiError(400, errors[0], { details: errors }));
}

export function validateRegister(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.fullName !== "string" || body.fullName.trim().length < 2) {
    errors.push("Full name must be at least 2 characters");
  } else if (body.fullName.trim().length > 100) {
    errors.push("Full name must not exceed 100 characters");
  }

  if (typeof body.email !== "string" || !EMAIL_RE.test(body.email.trim())) {
    errors.push("A valid email address is required");
  }

  const passwordErr = validatePasswordStrength(body.password, "Password");
  if (passwordErr) errors.push(passwordErr);

  if (typeof body.confirmPassword !== "string" || body.confirmPassword.length === 0) {
    errors.push("Password confirmation is required");
  } else if (body.password !== body.confirmPassword) {
    errors.push("Password and confirmPassword do not match");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateLogin(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.email !== "string" || !EMAIL_RE.test(body.email.trim())) {
    errors.push("A valid email address is required");
  }
  if (typeof body.password !== "string" || body.password.length === 0) {
    errors.push("Password is required");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validateProfileUpdate(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  const forbidden = PROTECTED_PROFILE_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field)
  );
  if (forbidden.length > 0) {
    errors.push(`Cannot update protected field(s): ${forbidden.join(", ")}`);
  }

  if (typeof body.fullName !== "string" || body.fullName.trim().length < 2) {
    errors.push("Full name must be at least 2 characters");
  } else if (body.fullName.trim().length > 100) {
    errors.push("Full name must not exceed 100 characters");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

export function validatePasswordChange(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  if (typeof body.currentPassword !== "string" || body.currentPassword.length === 0) {
    errors.push("Current password is required");
  }

  const newPassErr = validatePasswordStrength(body.newPassword, "New password");
  if (newPassErr) errors.push(newPassErr);

  if (typeof body.confirmNewPassword !== "string" || body.confirmNewPassword.length === 0) {
    errors.push("New password confirmation is required");
  } else if (body.newPassword !== body.confirmNewPassword) {
    errors.push("New password and confirmNewPassword do not match");
  }

  if (errors.length > 0) return failValidation(errors, next);
  return next();
}

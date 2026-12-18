import mongoose from "mongoose";
import bcrypt from "bcrypt";
import env from "../config/env.js";

export const USER_ROLES = Object.freeze({
  USER: "USER",
  ADMIN: "ADMIN",
});

function sanitizeUserDoc(_doc, ret) {
  delete ret.password;
  delete ret.__v;
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: [2, "Full name must be at least 2 characters"],
      maxlength: [100, "Full name must not exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    preferredLanguage: {
      type: String,
      trim: true,
      maxlength: 16,
      default: "en",
    },
    constitutionBookmark: {
      entryId: { type: String, trim: true, default: "" },
      articleNumber: { type: String, trim: true, default: "" },
      title: { type: String, trim: true, default: "" },
      pageNumber: { type: Number, default: 1 },
      totalPages: { type: Number, default: 0 },
      savedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeUserDoc },
    toObject: { transform: sanitizeUserDoc },
  }
);

userSchema.index({ email: 1 }, { unique: true });

userSchema.pre("save", async function hashPasswordIfModified() {
  if (this.email) {
    this.email = this.email.trim().toLowerCase();
  }
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, env.bcryptSaltRounds);
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeProfile = function toSafeProfile() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email,
    role: this.role,
    isActive: this.isActive,
    isEmailVerified: this.isEmailVerified,
    lastLoginAt: this.lastLoginAt,
    passwordChangedAt: this.passwordChangedAt,
    preferredLanguage: this.preferredLanguage || "en",
    constitutionBookmark:
      this.constitutionBookmark?.entryId
        ? {
            entryId: this.constitutionBookmark.entryId,
            articleNumber: this.constitutionBookmark.articleNumber,
            title: this.constitutionBookmark.title,
            pageNumber: this.constitutionBookmark.pageNumber,
            totalPages: this.constitutionBookmark.totalPages,
            savedAt: this.constitutionBookmark.savedAt,
          }
        : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;

import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import env from "../config/env.js";

const revokedTokenSchema = new mongoose.Schema(
  {
    jti: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RevokedToken =
  mongoose.models.RevokedToken || mongoose.model("RevokedToken", revokedTokenSchema);

export function signAccessToken(user) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: user._id.toString(),
    role: user.role,
    jti,
    issuedAtMs: Date.now(),
  };

  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

export async function revokeToken({ jti, userId, exp }) {
  if (!jti || !userId || !exp) return;
  await RevokedToken.updateOne(
    { jti },
    {
      $setOnInsert: {
        jti,
        userId,
        expiresAt: new Date(exp * 1000),
      },
    },
    { upsert: true }
  );
}

export async function isTokenRevoked(jti) {
  if (!jti) return false;
  const match = await RevokedToken.exists({ jti });
  return Boolean(match);
}

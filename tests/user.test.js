import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_user";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_user_tests_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { RevokedToken } = await import("../src/utils/tokenUtils.js");
const { default: authMiddleware } = await import("../src/middlewares/authMiddleware.js");
const { default: roleMiddleware } = await import("../src/middlewares/roleMiddleware.js");
const { default: errorMiddleware } = await import("../src/middlewares/errorMiddleware.js");

const userPayload = {
  fullName: "Meera Nair",
  email: "meera.nair@example.com",
  password: "InitialPassword123!",
  confirmPassword: "InitialPassword123!",
};

async function registerAndLogin(overrides = {}) {
  const payload = { ...userPayload, ...overrides };
  await request(app).post("/api/v1/auth/register").send(payload);
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: payload.email, password: payload.password });
  return { token: res.body.data.accessToken, user: res.body.data.user };
}

describe("CIVIQ Backend Phase 2 — User Management & RBAC", () => {
  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await User.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), RevokedToken.deleteMany({})]);
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), RevokedToken.deleteMany({})]);
    await disconnectDB();
  });

  describe("Profile routes (/api/v1/users/me)", () => {
    it("gets authenticated profile and rejects unauthenticated requests", async () => {
      const unauth = await request(app).get("/api/v1/users/me");
      assert.equal(unauth.status, 401);

      const { token } = await registerAndLogin();
      const res = await request(app)
        .get("/api/v1/users/me")
        .set("Authorization", `Bearer ${token}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.data.user.fullName, "Meera Nair");
      assert.equal(res.body.data.user.password, undefined);
    });

    it("updates fullName and rejects attempts to change protected fields", async () => {
      const { token } = await registerAndLogin();

      const updated = await request(app)
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ fullName: "Meera K. Nair" });

      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.user.fullName, "Meera K. Nair");

      for (const field of ["role", "email", "password", "isActive", "isEmailVerified", "createdAt"]) {
        const rejected = await request(app)
          .patch("/api/v1/users/me")
          .set("Authorization", `Bearer ${token}`)
          .send({ fullName: "Meera K. Nair", [field]: "ADMIN" });
        assert.equal(rejected.status, 400, `Expected 400 when attempting to update ${field}`);
      }
    });
  });

  describe("Password change (/api/v1/users/me/password)", () => {
    it("hashes password once, rejects old password, and invalidates all prior access tokens", async () => {
      const { token: tokenSession1 } = await registerAndLogin();
      const loginSession2 = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: userPayload.email, password: userPayload.password });
      const tokenSession2 = loginSession2.body.data.accessToken;

      const mismatch = await request(app)
        .patch("/api/v1/users/me/password")
        .set("Authorization", `Bearer ${tokenSession1}`)
        .send({
          currentPassword: userPayload.password,
          newPassword: "NewPassword456!",
          confirmNewPassword: "DifferentPassword!",
        });
      assert.equal(mismatch.status, 400);

      const wrongCurrent = await request(app)
        .patch("/api/v1/users/me/password")
        .set("Authorization", `Bearer ${tokenSession1}`)
        .send({
          currentPassword: "WrongCurrentPassword!",
          newPassword: "NewPassword456!",
          confirmNewPassword: "NewPassword456!",
        });
      assert.equal(wrongCurrent.status, 401);

      const changed = await request(app)
        .patch("/api/v1/users/me/password")
        .set("Authorization", `Bearer ${tokenSession1}`)
        .send({
          currentPassword: userPayload.password,
          newPassword: "NewPassword456!",
          confirmNewPassword: "NewPassword456!",
        });
      assert.equal(changed.status, 200);
      assert.equal(changed.body.data.passwordUpdated, true);

      const stored = await User.findOne({ email: userPayload.email }).select("+password");
      assert.equal(await stored.comparePassword("NewPassword456!"), true);

      const oldToken1Check = await request(app)
        .get("/api/v1/users/me")
        .set("Authorization", `Bearer ${tokenSession1}`);
      assert.equal(oldToken1Check.status, 401);

      const oldToken2Check = await request(app)
        .get("/api/v1/users/me")
        .set("Authorization", `Bearer ${tokenSession2}`);
      assert.equal(oldToken2Check.status, 401);

      const oldLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: userPayload.email, password: userPayload.password });
      assert.equal(oldLogin.status, 401);

      const newLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: userPayload.email, password: "NewPassword456!" });
      assert.equal(newLogin.status, 200);
      assert.ok(newLogin.body.data.user.passwordChangedAt);

      const newSessionCheck = await request(app)
        .get("/api/v1/users/me")
        .set("Authorization", `Bearer ${newLogin.body.data.accessToken}`);
      assert.equal(newSessionCheck.status, 200);
    });

    it("enforces bcrypt 72 UTF-8 byte boundary on password change", async () => {
      const { token } = await registerAndLogin();

      const tooLongEmoji = "🔐".repeat(19);
      const rejectedEmoji = await request(app)
        .patch("/api/v1/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({
          currentPassword: userPayload.password,
          newPassword: tooLongEmoji,
          confirmNewPassword: tooLongEmoji,
        });
      assert.equal(rejectedEmoji.status, 400);

      const maxEmoji72 = "🔐".repeat(18);
      const acceptedEmoji = await request(app)
        .patch("/api/v1/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({
          currentPassword: userPayload.password,
          newPassword: maxEmoji72,
          confirmNewPassword: maxEmoji72,
        });
      assert.equal(acceptedEmoji.status, 200);

      const loginEmoji = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: userPayload.email, password: maxEmoji72 });
      assert.equal(loginEmoji.status, 200);
    });
  });

  describe("Role-based authorization (roleMiddleware)", () => {
    it("denies USER role and allows ADMIN role on ADMIN-only routes", async () => {
      const testApp = express();
      testApp.get("/admin-only", authMiddleware, roleMiddleware(USER_ROLES.ADMIN), (req, res) => {
        res.status(200).json({ success: true, role: req.user.role });
      });
      testApp.use(errorMiddleware);

      const { token: userToken } = await registerAndLogin({ email: "standard@example.com" });
      const denied = await request(testApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${userToken}`);
      assert.equal(denied.status, 403);

      await registerAndLogin({ email: "admin@example.com" });
      await User.updateOne({ email: "admin@example.com" }, { role: USER_ROLES.ADMIN });
      const adminLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "admin@example.com", password: userPayload.password });

      const allowed = await request(testApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${adminLogin.body.data.accessToken}`);
      assert.equal(allowed.status, 200);
      assert.equal(allowed.body.role, "ADMIN");
    });
  });
});

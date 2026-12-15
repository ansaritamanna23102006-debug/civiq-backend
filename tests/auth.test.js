import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_auth";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_auth_tests_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { default: User } = await import("../src/models/User.js");
const { RevokedToken } = await import("../src/utils/tokenUtils.js");

const validPayload = {
  fullName: "Aarav Sharma",
  email: "Aarav.Sharma@Example.com",
  password: "Password123!",
  confirmPassword: "Password123!",
};

describe("CIVIQ Backend Phase 2 — Authentication", () => {
  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await Promise.all([User.syncIndexes(), RevokedToken.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), RevokedToken.deleteMany({})]);
  });

  after(async () => {
    await Promise.all([User.deleteMany({}), RevokedToken.deleteMany({})]);
    await disconnectDB();
  });

  describe("POST /api/v1/auth/register", () => {
    it("registers a new user, hashes password, normalizes email, and hides password", async () => {
      const res = await request(app).post("/api/v1/auth/register").send(validPayload);

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.email, "aarav.sharma@example.com");
      assert.equal(res.body.data.user.role, "USER");
      assert.equal(res.body.data.user.isEmailVerified, false);
      assert.equal(res.body.data.user.password, undefined);

      const stored = await User.findOne({ email: "aarav.sharma@example.com" }).select("+password");
      assert.ok(stored);
      assert.notEqual(stored.password, validPayload.password);
      assert.ok(stored.password.startsWith("$2"));
      assert.equal(await bcrypt.compare(validPayload.password, stored.password), true);
    });

    it("blocks public ADMIN role assignment during registration", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, role: "ADMIN" });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.user.role, "USER");
    });

    it("rejects duplicate email with 409", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "aarav.sharma@example.com" });

      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
    });

    it("rejects invalid email, missing fields, and password mismatch with 400", async () => {
      const invalidEmail = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "not-an-email" });
      assert.equal(invalidEmail.status, 400);

      const missingFields = await request(app).post("/api/v1/auth/register").send({});
      assert.equal(missingFields.status, 400);

      const mismatch = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, confirmPassword: "DifferentPassword1!" });
      assert.equal(mismatch.status, 400);
    });

    it("enforces bcrypt 72 UTF-8 byte boundary for ASCII and multibyte passwords", async () => {
      const ascii72 = "a".repeat(72);
      const okAscii = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "ascii72@example.com", password: ascii72, confirmPassword: ascii72 });
      assert.equal(okAscii.status, 201);

      const ascii73 = "a".repeat(73);
      const badAscii = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "ascii73@example.com", password: ascii73, confirmPassword: ascii73 });
      assert.equal(badAscii.status, 400);

      const euro72 = "€".repeat(24);
      const okEuro = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "euro72@example.com", password: euro72, confirmPassword: euro72 });
      assert.equal(okEuro.status, 201);

      const euro75 = "€".repeat(25);
      const badEuro = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "euro75@example.com", password: euro75, confirmPassword: euro75 });
      assert.equal(badEuro.status, 400);

      const emoji72 = "🔐".repeat(18);
      const okEmoji = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "emoji72@example.com", password: emoji72, confirmPassword: emoji72 });
      assert.equal(okEmoji.status, 201);

      const emoji76 = "🔐".repeat(19);
      const badEmoji = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "emoji76@example.com", password: emoji76, confirmPassword: emoji76 });
      assert.equal(badEmoji.status, 400);
    });
  });

  describe("POST /api/v1/auth/login", () => {
    it("logs in a valid user, returns a signed JWT, and updates lastLoginAt", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);

      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: validPayload.password });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.tokenType, "Bearer");
      assert.equal(typeof res.body.data.accessToken, "string");
      assert.equal(res.body.data.user.password, undefined);
      assert.ok(res.body.data.user.lastLoginAt);

      const decoded = jwt.verify(res.body.data.accessToken, process.env.JWT_ACCESS_SECRET);
      assert.equal(decoded.role, "USER");
      assert.ok(decoded.jti);
    });

    it("rejects incorrect password and unknown email with identical 401 message", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);

      const badPass = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: "WrongPassword123" });
      const unknown = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "nobody@example.com", password: validPayload.password });

      assert.equal(badPass.status, 401);
      assert.equal(unknown.status, 401);
      assert.equal(badPass.body.message, "Invalid email or password");
      assert.equal(unknown.body.message, "Invalid email or password");
    });

    it("rejects missing credentials with 400 and inactive accounts with 403", async () => {
      const missing = await request(app).post("/api/v1/auth/login").send({ email: "" });
      assert.equal(missing.status, 400);

      await request(app).post("/api/v1/auth/register").send(validPayload);
      await User.updateOne({ email: "aarav.sharma@example.com" }, { isActive: false });

      const inactive = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: validPayload.password });
      assert.equal(inactive.status, 403);
    });
  });

  describe("GET /api/v1/auth/me & POST /api/v1/auth/logout", () => {
    it("enforces token validation (missing, malformed, invalid signature, expired, inactive, valid)", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: validPayload.password });
      const token = loginRes.body.data.accessToken;
      const userId = loginRes.body.data.user.id;

      const missingRes = await request(app).get("/api/v1/auth/me");
      assert.equal(missingRes.status, 401);

      const malformedRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", "Bearer not.a.jwt");
      assert.equal(malformedRes.status, 401);

      const wrongSigToken = jwt.sign({ sub: userId, role: "USER", jti: "bad-sig" }, "wrong_secret_123456");
      const wrongSigRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${wrongSigToken}`);
      assert.equal(wrongSigRes.status, 401);

      const expiredToken = jwt.sign(
        { sub: userId, role: "USER", jti: "expired-1" },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: -10 }
      );
      const expiredRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${expiredToken}`);
      assert.equal(expiredRes.status, 401);

      const validRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(validRes.status, 200);
      assert.equal(validRes.body.data.user.email, "aarav.sharma@example.com");
      assert.equal(validRes.body.data.user.password, undefined);

      await User.updateOne({ _id: userId }, { isActive: false });
      const inactiveRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(inactiveRes.status, 403);
    });

    it("revokes the access token on logout and rejects subsequent requests using it", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: validPayload.password });
      const token = loginRes.body.data.accessToken;

      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.body.data.loggedOut, true);

      const afterLogoutRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(afterLogoutRes.status, 401);
      assert.match(afterLogoutRes.body.message, /revoked/i);

      const indexes = await RevokedToken.collection.indexes();
      const jtiIndex = indexes.find((idx) => idx.key?.jti === 1);
      const ttlIndex = indexes.find((idx) => idx.key?.expiresAt === 1);
      assert.equal(jtiIndex?.unique, true);
      assert.equal(ttlIndex?.expireAfterSeconds, 0);

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      const storedRevoked = await RevokedToken.findOne({ jti: decoded.jti }).lean();
      assert.ok(storedRevoked);
      assert.ok(storedRevoked.expiresAt > new Date());
    });

    it("prevents logout from revoking another user's token", async () => {
      await request(app).post("/api/v1/auth/register").send(validPayload);
      await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validPayload, email: "other.user@example.com" });

      const loginA = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validPayload.email, password: validPayload.password });
      const loginB = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "other.user@example.com", password: validPayload.password });

      const tokenA = loginA.body.data.accessToken;
      const tokenB = loginB.body.data.accessToken;
      const decodedB = jwt.verify(tokenB, process.env.JWT_ACCESS_SECRET);

      const logoutA = await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ token: tokenB, jti: decodedB.jti, userId: decodedB.sub });
      assert.equal(logoutA.status, 200);

      const checkA = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${tokenA}`);
      assert.equal(checkA.status, 401);

      const checkB = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${tokenB}`);
      assert.equal(checkB.status, 200);
      assert.equal(checkB.body.data.user.email, "other.user@example.com");
    });
  });
});

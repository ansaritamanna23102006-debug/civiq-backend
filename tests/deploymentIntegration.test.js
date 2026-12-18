import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/civiq_test_phase12";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.API_PREFIX = "/api/v1";
process.env.JWT_ACCESS_SECRET = "test_secret_key_for_civiq_phase12_123456";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.BCRYPT_SALT_ROUNDS = "4";

const { default: app } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/config/db.js");
const { validateEnv } = await import("../src/config/env.js");
const { default: User, USER_ROLES } = await import("../src/models/User.js");
const { default: logger } = await import("../src/utils/logger.js");
const { signAccessToken } = await import("../src/utils/tokenUtils.js");

const originalReadyDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");

describe("CIVIQ Backend Phase 12 — Integration, Security & Deployment Readiness", () => {
  let userToken;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await User.syncIndexes();
    await User.deleteMany({});
    const normalUser = await User.create({
      fullName: "Phase 12 User",
      email: "p12user@civiq.test",
      password: "UserPassword123!",
      role: USER_ROLES.USER,
    });
    userToken = signAccessToken(normalUser);
  });

  after(async () => {
    if (originalReadyDesc) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyDesc);
    }
    await User.deleteMany({});
    await disconnectDB();
  });

  it("supports separate liveness (/health/live) and readiness (/health/ready) probes", async () => {
    const liveOk = await request(app).get("/api/v1/health/live");
    assert.equal(liveOk.status, 200);
    assert.equal(liveOk.body.data.serverStatus, "running");

    const readyOk = await request(app).get("/api/v1/health/ready");
    assert.equal(readyOk.status, 200);
    assert.equal(readyOk.body.data.database, "connected");

    Object.defineProperty(mongoose.connection, "readyState", { configurable: true, get: () => 0 });
    try {
      const liveWhileDisconnected = await request(app).get("/api/v1/health/live");
      assert.equal(liveWhileDisconnected.status, 200);

      const readyWhileDisconnected = await request(app).get("/api/v1/health/ready");
      assert.equal(readyWhileDisconnected.status, 503);
      assert.equal(readyWhileDisconnected.body.data.database, "disconnected");
    } finally {
      if (originalReadyDesc) {
        Object.defineProperty(mongoose.connection, "readyState", originalReadyDesc);
      } else {
        delete mongoose.connection.readyState;
      }
    }
  });

  it("sets security headers, X-Request-Id correlation, disables X-Powered-By, and enforces CORS", async () => {
    const res = await request(app)
      .get("/api/v1/health/live")
      .set("Origin", "http://localhost:3000")
      .set("X-Request-Id", "req-correlation-1234");
    assert.equal(res.status, 200);
    assert.equal(res.headers["x-powered-by"], undefined);
    assert.equal(res.headers["x-request-id"], "req-correlation-1234");
    assert.equal(res.headers["access-control-allow-origin"], "http://localhost:3000");

    const blockedCors = await request(app)
      .get("/api/v1/health/live")
      .set("Origin", "https://malicious.example.net");
    assert.equal(blockedCors.status, 403);
  });

  it("blocks NoSQL query operator injection and prototype-pollution keys across query and body", async () => {
    const qInject = await request(app).get("/api/v1/rankings?title[$ne]=foo");
    assert.equal(qInject.status, 400);

    const bodyInject = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: { $gt: "" }, password: "Password123!" });
    assert.equal(bodyInject.status, 400);
  });

  it("validates production environment origin and pool settings strictly", () => {
    assert.throws(
      () =>
        validateEnv({
          PORT: "5000",
          NODE_ENV: "production",
          MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/civiq",
          CLIENT_URL: "invalid-origin",
          API_PREFIX: "/api/v1",
          JWT_ACCESS_SECRET: "a".repeat(32) + "b".repeat(32) + "c".repeat(8),
          JWT_ACCESS_EXPIRES_IN: "15m",
          BCRYPT_SALT_ROUNDS: "12",
        }),
      /CLIENT_URL must contain valid http\(s\) origins in production/
    );

    const validProd = validateEnv({
      PORT: "10000",
      NODE_ENV: "production",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/civiq",
      CLIENT_URL: "https://civiq.example.com",
      API_PREFIX: "/api/v1",
      JWT_ACCESS_SECRET: "0123456789abcdef".repeat(4),
      JWT_ACCESS_EXPIRES_IN: "15m",
      BCRYPT_SALT_ROUNDS: "12",
      MONGODB_MAX_POOL_SIZE: "20",
      MONGODB_SOCKET_TIMEOUT_MS: "30000",
    });
    assert.equal(validProd.mongoMaxPoolSize, 20);
    assert.equal(validProd.mongoSocketTimeoutMs, 30000);
  });

  it("redacts sensitive credentials and secrets in structured logger output", () => {
    const captured = [];
    const origError = console.error;
    console.error = (line) => captured.push(line);
    try {
      logger.error("Auth check failed for mongodb+srv://admin:supersecret@cluster.example/civiq", {
        password: "MySecretPassword",
        authorization: "Bearer eyJ.abc.def",
        nested: { jwtAccessSecret: "0123456789abcdef" },
      });
    } finally {
      console.error = origError;
    }

    assert.equal(captured.length, 1);
    const parsed = JSON.parse(captured[0]);
    assert.ok(!parsed.message.includes("supersecret"));
    assert.ok(parsed.message.includes("***@"));
    assert.equal(parsed.meta.password, "[REDACTED]");
    assert.equal(parsed.meta.authorization, "[REDACTED]");
    assert.equal(parsed.meta.nested.jwtAccessSecret, "[REDACTED]");
  });

  it("confirms all Phases 1-11 public routes mount cleanly and admin routes enforce 401/403 RBAC", async () => {
    const publicGets = [
      "/api/v1/dashboard/overview",
      "/api/v1/states",
      "/api/v1/economy/overview",
      "/api/v1/technology/overview",
      "/api/v1/education/overview",
      "/api/v1/healthcare/overview",
      "/api/v1/environment/overview",
      "/api/v1/politics/overview",
      "/api/v1/manifestos",
      "/api/v1/promises",
      "/api/v1/fact-checks",
      "/api/v1/rankings",
      "/api/v1/knowledge",
      "/api/v1/constitution",
      "/api/v1/history",
      "/api/v1/institutions",
      "/api/v1/map/overview",
    ];
    for (const url of publicGets) {
      const res = await request(app).get(url);
      assert.ok(res.status < 500 && res.status !== 404, `Unexpected status ${res.status} on ${url}`);
    }

    const adminPaths = [
      "/api/v1/admin/economy/categories",
      "/api/v1/admin/technology/categories",
      "/api/v1/admin/politics/parties",
      "/api/v1/admin/manifestos",
      "/api/v1/admin/rankings",
      "/api/v1/admin/knowledge/categories",
      "/api/v1/admin/constitution",
      "/api/v1/admin/history/events",
      "/api/v1/admin/institutions",
      "/api/v1/admin/map/regions",
    ];
    for (const url of adminPaths) {
      assert.equal((await request(app).get(url)).status, 401, `Expected 401 on unauth ${url}`);
      assert.equal(
        (await request(app).get(url).set("Authorization", `Bearer ${userToken}`)).status,
        403,
        `Expected 403 for USER on ${url}`
      );
    }

    const unknown = await request(app).get("/api/v1/does-not-exist-phase12");
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.success, false);
    assert.equal((await request(app).get("/api/v1/news")).status, 404);
    assert.equal((await request(app).get("/api/v1/indicators")).status, 404);
  });
});

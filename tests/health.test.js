import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.PORT = process.env.PORT || "5000";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/civiq_test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
process.env.API_PREFIX = process.env.API_PREFIX || "/api/v1";

const { default: app } = await import("../src/app.js");
const { validateEnv } = await import("../src/config/env.js");
const { parseAllowedOrigins } = await import("../src/config/cors.js");
const { connectDB } = await import("../src/config/db.js");

const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
  mongoose.connection,
  "readyState"
);

function mockReadyState(state) {
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => state,
  });
}

afterEach(() => {
  if (originalReadyStateDescriptor) {
    Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
  } else {
    delete mongoose.connection.readyState;
  }
});

describe("CIVIQ Backend Phase 1 — Health & Infrastructure", () => {
  it("responds with 200 and consistent success format when database is connected", async () => {
    mockReadyState(1);

    const res = await request(app).get("/api/v1/health");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "API is running");
    assert.equal(typeof res.body.timestamp, "string");
    assert.ok(!Number.isNaN(Date.parse(res.body.timestamp)));
    assert.deepEqual(res.body.data, {
      apiStatus: "ok",
      serverStatus: "running",
      database: "connected",
      environment: "test",
    });
  });

  it("responds with 503 when database is disconnected without requiring live MongoDB", async () => {
    mockReadyState(0);

    const res = await request(app).get("/api/v1/health");

    assert.equal(res.status, 503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Database is unavailable");
    assert.equal(typeof res.body.timestamp, "string");
    assert.equal(res.body.data.apiStatus, "degraded");
    assert.equal(res.body.data.database, "disconnected");
  });

  it("returns 200 service status on root path GET /", async () => {
    const res = await request(app).get("/");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.service, "civiq-backend");
  });

  it("returns 404 with consistent JSON error format for unknown routes", async () => {
    const res = await request(app).get("/api/v1/unknown-endpoint");

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /Route not found/);
    assert.equal(typeof res.body.timestamp, "string");
    assert.equal(res.body.stack, undefined);
  });

  it("detects missing required environment variables and blocks wildcard CORS in production", () => {
    assert.throws(
      () => validateEnv({ PORT: "5000" }),
      /Missing required environment variables: NODE_ENV, MONGODB_URI, CLIENT_URL, API_PREFIX/
    );

    assert.throws(
      () =>
        validateEnv({
          PORT: "5000",
          NODE_ENV: "production",
          MONGODB_URI: "mongodb://127.0.0.1:27017/civiq",
          CLIENT_URL: "*",
          API_PREFIX: "/api/v1",
        }),
      /Wildcard CORS origin '\*' is not allowed in production/
    );

    assert.throws(
      () =>
        validateEnv({
          PORT: "5000",
          NODE_ENV: "production",
          MONGODB_URI: "mongodb://127.0.0.1:27017/civiq",
          CLIENT_URL: "https://civiq.example.com",
          API_PREFIX: "/api/v1",
          JWT_ACCESS_SECRET: "z".repeat(32),
          JWT_ACCESS_EXPIRES_IN: "15m",
          BCRYPT_SALT_ROUNDS: "12",
        }),
      /cryptographically random secret in production/
    );

    assert.throws(
      () =>
        validateEnv({
          PORT: "5000",
          NODE_ENV: "production",
          MONGODB_URI: "mongodb://127.0.0.1:27017/civiq",
          CLIENT_URL: "https://civiq.example.com",
          API_PREFIX: "/api/v1",
          JWT_ACCESS_SECRET: "0123456789abcdef".repeat(2),
          JWT_ACCESS_EXPIRES_IN: "15m",
          BCRYPT_SALT_ROUNDS: "12",
        }),
      /at least 64 hex characters/
    );
  });

  it("handles database connection failure safely without exposing credentials", async () => {
    const originalConnect = mongoose.connect;
    mongoose.connect = async () => {
      throw new Error("Authentication failed for mongodb+srv://admin:supersecret@cluster.example.net/civiq");
    };

    try {
      await assert.rejects(
        () => connectDB("mongodb+srv://admin:supersecret@cluster.example.net/civiq"),
        (err) => {
          assert.match(err.message, /Database connection failed/);
          assert.ok(!err.message.includes("supersecret"));
          assert.ok(err.message.includes("***@"));
          return true;
        }
      );
    } finally {
      mongoose.connect = originalConnect;
    }
  });

  it("normalizes trailing slashes in CLIENT_URL CORS origins", () => {
    const origins = parseAllowedOrigins(
      "https://civiq-frontend-ten.vercel.app/, http://localhost:3000/"
    );
    assert.deepEqual(origins, [
      "https://civiq-frontend-ten.vercel.app",
      "http://localhost:3000",
    ]);
  });
});

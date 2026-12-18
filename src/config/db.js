import mongoose from "mongoose";
import env from "./env.js";
import logger from "../utils/logger.js";

const READY_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersAttached = false;

function sanitizeMessage(msg = "") {
  return String(msg).replace(/(mongodb(?:\+srv)?:\/\/)([^@]+)@/gi, "$1***@");
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on("error", (err) => {
    logger.error("MongoDB connection error", { message: sanitizeMessage(err.message) });
  });

  mongoose.connection.on("disconnected", () => {
    logger.warn("MongoDB disconnected");
  });

  mongoose.connection.on("reconnected", () => {
    logger.info("MongoDB reconnected");
  });
}

export function getDatabaseStatus() {
  return READY_STATES[mongoose.connection.readyState] || "disconnected";
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export async function connectDB(uri = env.mongoUri) {
  if (!uri) {
    throw new Error("MONGODB_URI is required to connect to MongoDB");
  }

  attachConnectionListeners();

  try {
    const conn = await mongoose.connect(uri, {
      maxPoolSize: env.mongoMaxPoolSize || 10,
      minPoolSize: env.nodeEnv === "test" ? 0 : 2,
      serverSelectionTimeoutMS: env.nodeEnv === "test" ? 5000 : 15000,
      socketTimeoutMS: env.mongoSocketTimeoutMs || 45000,
    });
    logger.info("MongoDB connected", { host: conn.connection.host, db: conn.connection.name });
    return conn;
  } catch (err) {
    const safeMsg = sanitizeMessage(err.message);
    err.message = safeMsg;
    logger.error("Failed to connect to MongoDB", { message: safeMsg });
    throw new Error(`Database connection failed: ${safeMsg}`, { cause: err });
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close();
  logger.info("MongoDB connection closed");
}

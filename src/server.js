import app from "./app.js";
import { validateEnv } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import logger from "./utils/logger.js";

let server;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info("Graceful shutdown initiated", { signal });

  const forceTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info("HTTP server closed");
    }
    await disconnectDB();
    clearTimeout(forceTimer);
    process.exit(exitCode);
  } catch (err) {
    logger.error("Error during shutdown", { message: err.message });
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));

process.on("unhandledRejection", (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  logger.error("Unhandled promise rejection", { message });
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught exception", { message: err.message });
  shutdown("uncaughtException", 1);
});

async function connectWithRetry(mongoUri) {
  let attempt = 0;
  while (!isShuttingDown) {
    attempt += 1;
    try {
      await connectDB(mongoUri);
      return;
    } catch (err) {
      logger.error("MongoDB connection attempt failed; retrying", {
        attempt,
        message: err.message,
      });
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function startServer() {
  const validatedEnv = validateEnv(process.env);

  server = app.listen(validatedEnv.port, "0.0.0.0", () => {
    logger.info("Perspective Prism backend server started", {
      port: validatedEnv.port,
      environment: validatedEnv.nodeEnv,
      apiPrefix: validatedEnv.apiPrefix,
    });
  });

  await connectWithRetry(validatedEnv.mongoUri);
}

startServer().catch((err) => {
  logger.error("Server startup aborted", { message: err.message });
  process.exit(1);
});

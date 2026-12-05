import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import { registerRoutes } from "./routes.js";
import { registerImagingRoutes } from "./imaging.js";
import { registerAiRoutes } from "./ai-reporter.js";
import { pool } from "./db.js";

const required = ["DATABASE_URL", "JWT_SECRET"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if (process.env.JWT_SECRET.length < 48) {
  throw new Error("JWT_SECRET must be at least 48 characters");
}

const app = Fastify({
  logger: true,
  requestIdHeader: "x-correlation-id",
  trustProxy: true,
  bodyLimit: 20 * 1024 * 1024
});

await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, {
  origin: (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean),
  credentials: true
});
await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
await app.register(jwt, { secret: process.env.JWT_SECRET });

app.decorate("auth", async (req, reply) => {
  try {
    req.user = await req.jwtVerify();
    // Viewer tokens are read-only DICOMweb credentials for one study; never accepted on /api.
    if (req.user.typ === "viewer") throw new Error("viewer token");
  } catch {
    return reply.code(401).send({ error: "UNAUTHENTICATED" });
  }
});

app.decorate("role", (...roles) => async (req, reply) => {
  if (!req.user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
  if (!roles.includes(req.user.role)) return reply.code(403).send({ error: "FORBIDDEN" });
});

await registerRoutes(app);
await registerImagingRoutes(app);
await registerAiRoutes(app);

app.setErrorHandler((err, req, reply) => {
  req.log.error({ err, correlationId: req.id }, "request failed");
  reply.code(err.statusCode || 500).send({
    error: err.statusCode && err.statusCode < 500 ? "REQUEST_ERROR" : "INTERNAL_ERROR",
    correlationId: req.id
  });
});

const close = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on("SIGTERM", close);
process.on("SIGINT", close);

await app.listen({ port: Number(process.env.PORT || 3110), host: process.env.HOST || "0.0.0.0" });

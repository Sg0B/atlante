import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  authenticate,
  createSession,
  destroySession,
  readSession,
} from "./auth";
import { backupDatabase } from "./backup";
import {
  ImportError,
  importDataset,
  readDataset,
  setAvailability,
} from "./catalog";
import type { Config } from "./config";
import { toCsv } from "../src/data/import";
import {
  createDrink,
  DuplicateError,
  importHistory,
  labCatalog,
  updateDrink,
} from "./lab";
import { revision, schemaVersion, type DB } from "./db";

export const SESSION_COOKIE = "atlante_session";

declare module "fastify" {
  interface FastifyRequest {
    user?: { id: number; username: string };
  }
}

export async function buildApp(db: DB, config: Config) {
  const app = Fastify({
    logger:
      config.LOG_LEVEL === "silent"
        ? false
        : {
            level: config.LOG_LEVEL,
            redact: [
              "req.headers.cookie",
              "req.body.password",
              'res.headers["set-cookie"]',
            ],
          },
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 10 * 1024 * 1024,
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.addHook("onSend", async (request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "same-origin");
    reply.header("X-Frame-Options", "DENY");
    if (request.url.startsWith("/api/admin"))
      reply.header("Cache-Control", "no-store");
  });

  app.setErrorHandler(
    (error: Error & { statusCode?: number }, request, reply) => {
      if (error instanceof DuplicateError)
        return reply
          .code(409)
          .send({ error: error.message, duplicates: error.duplicates });
      if (error instanceof ImportError)
        return reply
          .code(error.status)
          .send({ error: error.message, issues: error.issues });
      if (error instanceof z.ZodError)
        return reply
          .code(400)
          .send({ error: "Richiesta non valida", issues: error.issues });
      const status = error.statusCode ?? 500;
      if (status >= 500) request.log.error(error);
      return reply
        .code(status)
        .send({ error: status >= 500 ? "Errore interno" : error.message });
    },
  );

  // ---- API pubbliche, sola lettura ----
  app.get("/api/health", async (_request, reply) => {
    try {
      db.prepare("SELECT 1").get();
      return {
        status: "ok",
        schema: schemaVersion(db),
        revision: revision(db),
      };
    } catch {
      return reply.code(503).send({ status: "error" });
    }
  });

  app.get("/api/dataset", async (request, reply) => {
    const tag = `"r${revision(db)}"`;
    reply.header("ETag", tag).header("Cache-Control", "no-cache");
    if (request.headers["if-none-match"] === tag) return reply.code(304).send();
    return readDataset(db, config.DATASET_KIND);
  });

  // ---- API amministrative ----
  const cookieOptions = {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: "strict" as const,
    path: "/api/admin",
  };

  /** Difesa CSRF aggiuntiva al cookie SameSite=Strict: Origin coerente e solo JSON. */
  function sameOrigin(request: FastifyRequest, reply: FastifyReply) {
    if (request.method === "GET" || request.method === "HEAD") return true;
    const origin = request.headers.origin;
    const expected =
      config.PUBLIC_ORIGIN ?? `${request.protocol}://${request.host}`;
    if (origin && origin !== new URL(expected).origin) {
      reply.code(403).send({ error: "Origine non consentita" });
      return false;
    }
    const type = request.headers["content-type"] ?? "";
    if (request.body !== undefined && !type.startsWith("application/json")) {
      reply.code(415).send({ error: "Usare application/json" });
      return false;
    }
    return true;
  }

  async function requireUser(request: FastifyRequest, reply: FastifyReply) {
    if (!sameOrigin(request, reply)) return reply;
    request.user = readSession(db, request.cookies[SESSION_COOKIE]);
    if (!request.user)
      return reply.code(401).send({ error: "Autenticazione richiesta" });
  }

  const credentials = z.strictObject({
    username: z.string().min(1).max(40),
    password: z.string().min(1).max(256),
  });
  app.post(
    "/api/admin/login",
    {
      config: {
        rateLimit: { max: config.LOGIN_RATE_LIMIT, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      if (!sameOrigin(request, reply)) return reply;
      const { username, password } = credentials.parse(request.body);
      const user = await authenticate(db, username, password);
      if (!user)
        return reply.code(401).send({ error: "Credenziali non valide" });
      const token = createSession(db, user.id, config.SESSION_TTL_HOURS);
      reply.setCookie(SESSION_COOKIE, token, {
        ...cookieOptions,
        maxAge: config.SESSION_TTL_HOURS * 3600,
      });
      return { username: user.username };
    },
  );

  await app.register(async (admin) => {
    admin.addHook("preHandler", requireUser);
    const limit = {
      config: { rateLimit: { max: 120, timeWindow: "1 minute" } },
    };

    admin.get("/api/admin/session", limit, async (request) => ({
      username: request.user!.username,
    }));

    admin.post("/api/admin/logout", limit, async (request, reply) => {
      destroySession(db, request.cookies[SESSION_COOKIE]);
      reply.clearCookie(SESSION_COOKIE, cookieOptions);
      return { ok: true };
    });

    admin.post("/api/admin/import", limit, async (request) => {
      const { dryRun } = z
        .object({ dryRun: z.enum(["true", "false"]).optional() })
        .parse(request.query);
      const report = importDataset(db, request.body, {
        dryRun: dryRun === "true",
        userId: request.user!.id,
        expectedKind: config.DATASET_KIND,
      });
      request.log.info(
        { user: request.user!.username, report: report.counts },
        "import",
      );
      return report;
    });

    admin.patch("/api/admin/drinks/:id", limit, async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const { availability } = z
        .strictObject({ availability: z.boolean().nullable() })
        .parse(request.body);
      if (!setAvailability(db, id, availability))
        return reply.code(404).send({ error: "Voce inesistente" });
      return { id, availability };
    });

    // ---- Laboratorio Birraio (Sprint 07) ----
    admin.get("/api/admin/catalog", limit, async () =>
      labCatalog(db, config.DATASET_KIND),
    );

    admin.post("/api/admin/drinks", limit, async (request, reply) => {
      const result = createDrink(db, request.body, config.DATASET_KIND);
      request.log.info(
        { user: request.user!.username, id: result.id },
        "drink created",
      );
      return reply.code(201).send(result);
    });

    admin.put("/api/admin/drinks/:id", limit, async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const result = updateDrink(db, id, request.body, config.DATASET_KIND);
      if (!result) return reply.code(404).send({ error: "Voce inesistente" });
      request.log.info({ user: request.user!.username, id }, "drink updated");
      return result;
    });

    admin.get("/api/admin/imports", limit, async () => importHistory(db));

    admin.get("/api/admin/export", limit, async (request, reply) => {
      const { format } = z
        .object({ format: z.enum(["json", "csv"]).default("json") })
        .parse(request.query);
      const file = readDataset(db, config.DATASET_KIND);
      const name = `atlante-${file.kind}-v2-${new Date().toISOString().slice(0, 10)}.${format}`;
      reply.header("Content-Disposition", `attachment; filename="${name}"`);
      return format === "csv"
        ? reply.type("text/csv; charset=utf-8").send(toCsv(file))
        : reply.type("application/json").send(JSON.stringify(file, null, 2));
    });

    admin.post(
      "/api/admin/backup",
      { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
      async () => {
        const file = await backupDatabase(db, config.BACKUP_DIR);
        return { file: file.split("/").pop() };
      },
    );
  });

  app.all("/api/*", async (_request, reply) =>
    reply.code(404).send({ error: "Risorsa inesistente" }),
  );

  // ---- Frontend statico con fallback per /, /admin, /live ----
  if (config.STATIC_DIR && existsSync(config.STATIC_DIR)) {
    await app.register(fastifyStatic, {
      root: resolve(config.STATIC_DIR),
      wildcard: false,
      index: false,
    });
    app.setNotFoundHandler((request, reply) => {
      if (request.method !== "GET" || request.url.startsWith("/api/"))
        return reply.code(404).send({ error: "Risorsa inesistente" });
      return reply.header("Cache-Control", "no-cache").sendFile("index.html");
    });
  }

  return app;
}

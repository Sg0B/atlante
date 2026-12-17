import { z } from "zod";

const flag = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

const env = z.object({
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_PATH: z.string().min(1).default("data/atlante.sqlite"),
  BACKUP_DIR: z.string().min(1).default("data/backups"),
  /** demo o catalog: deve coincidere con VITE_DATASET_KIND usato nella build. */
  DATASET_KIND: z.enum(["demo", "catalog"]).default("demo"),
  STATIC_DIR: z.string().optional(),
  PUBLIC_ORIGIN: z.url().optional(),
  COOKIE_SECURE: flag.default(true),
  SESSION_TTL_HOURS: z.coerce.number().min(1).max(720).default(12),
  TRUST_PROXY: flag.default(false),
  LOGIN_RATE_LIMIT: z.coerce.number().int().min(1).default(5),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

export type Config = z.infer<typeof env>;

export function readConfig(source: NodeJS.ProcessEnv = process.env): Config {
  return env.parse(
    Object.fromEntries(Object.entries(source).filter(([, v]) => v !== "")),
  );
}

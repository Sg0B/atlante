import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import type { DB } from "./db";

const scrypt = (
  password: string,
  salt: Buffer,
  length: number,
  options: ScryptOptions,
) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCallback(password, salt, length, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const MIN_PASSWORD_LENGTH = 12;

/** Formato: scrypt$N$r$p$salt$hash (base64url). */
export async function hashPassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH)
    throw Error(
      `La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`,
    );
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 32, PARAMS);
  return [
    "scrypt",
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, stored: string) {
  const [algo, N, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const key = await scrypt(
    password,
    Buffer.from(salt, "base64url"),
    expected.length,
    {
      N: Number(N),
      r: Number(r),
      p: Number(p),
      maxmem: PARAMS.maxmem,
    },
  );
  return timingSafeEqual(key, expected);
}

// Hash fittizio per uniformare i tempi quando l'utente non esiste.
let dummy: Promise<string> | undefined;

export async function setUser(db: DB, username: string, password: string) {
  const name = username.trim();
  if (!/^[A-Za-z0-9._-]{2,40}$/.test(name))
    throw Error("Nome utente non valido");
  const hash = await hashPassword(password);
  db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (username, password_hash) VALUES (?, ?)
         ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ')
         RETURNING id`,
      )
      .get(name, hash) as { id: number };
    // Un cambio password invalida le sessioni esistenti.
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(info.id);
  })();
}

export function removeUser(db: DB, username: string) {
  return (
    db.prepare("DELETE FROM users WHERE username = ?").run(username).changes > 0
  );
}

export function listUsers(db: DB) {
  return db
    .prepare("SELECT username, created_at AS createdAt FROM users ORDER BY id")
    .all() as {
    username: string;
    createdAt: string;
  }[];
}

export async function authenticate(db: DB, username: string, password: string) {
  const user = db
    .prepare(
      "SELECT id, username, password_hash AS hash FROM users WHERE username = ?",
    )
    .get(username) as
    { id: number; username: string; hash: string } | undefined;
  if (!user) {
    dummy ??= hashPassword("x".repeat(MIN_PASSWORD_LENGTH));
    await verifyPassword(password, await dummy);
    return undefined;
  }
  return (await verifyPassword(password, user.hash))
    ? { id: user.id, username: user.username }
    : undefined;
}

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Il token viaggia solo nel cookie; nel database resta il suo hash. */
export function createSession(
  db: DB,
  userId: number,
  ttlHours: number,
  now = Date.now(),
) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  ).run(digest(token), userId, now, now + ttlHours * 3600_000);
  return token;
}

export function readSession(
  db: DB,
  token: string | undefined,
  now = Date.now(),
) {
  if (!token) return undefined;
  return db
    .prepare(
      `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(digest(token), now) as { id: number; username: string } | undefined;
}

export function destroySession(db: DB, token: string | undefined) {
  if (token)
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
}

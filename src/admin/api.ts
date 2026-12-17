import type { ImportReport } from "../../server/catalog";
import type { ArchiveFile } from "../data/schema";

export type { ImportReport };
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: init.body ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError("Server non raggiungibile", 0);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      body.error ?? "HTTP " + response.status,
      response.status,
      body.issues,
    );
  return body as T;
}

/** Nome dell'utente collegato, null se serve l'accesso. */
export async function currentUser() {
  try {
    return (await call<{ username: string }>("/api/admin/session")).username;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

export const login = (username: string, password: string) =>
  call<{ username: string }>("/api/admin/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

export const logout = () =>
  call("/api/admin/logout", { method: "POST", body: "{}" });

export const importArchive = (file: ArchiveFile, dryRun: boolean) =>
  call<ImportReport>("/api/admin/import" + (dryRun ? "?dryRun=true" : ""), {
    method: "POST",
    body: JSON.stringify(file),
  });

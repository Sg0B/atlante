import type { ImportReport } from "../../server/catalog";
import type { ArchiveFile } from "../data/schema";

export type { ImportReport };
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: { path: string; message: string }[] = [],
    readonly duplicates?: { id: string; name: string }[],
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
      body.duplicates,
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

// ---- Laboratorio Birraio (Sprint 07) ----
export type ClassificationState = "automatica" | "confermata" | "da_rivedere";
export interface LabCatalog {
  archive: ArchiveFile;
  classification: Record<string, ClassificationState>;
}
export interface DrinkPayload {
  beverageType: "beer" | "cider";
  name: string;
  producers: string[];
  declaredStyle: string | null;
  taxonomyId: string | null;
  classification: ClassificationState;
  availability: boolean | null;
  status?: "identificata" | "parziale" | "da identificare";
  force?: boolean;
}
export interface ImportRun {
  id: number;
  createdAt: string;
  username: string | null;
  kind: string;
  upgraded: boolean;
  counts: ImportReport["counts"];
  total: ImportReport["total"];
  possibleDuplicates: number;
}
export class DuplicateApiError extends ApiError {
  constructor(readonly duplicates: { id: string; name: string }[]) {
    super("Possibile duplicato", 409);
  }
}

export const loadCatalog = () => call<LabCatalog>("/api/admin/catalog");
export const loadImports = () => call<ImportRun[]>("/api/admin/imports");

export async function saveDrink(payload: DrinkPayload, id?: string) {
  try {
    return await call<{ id: string }>(
      id ? "/api/admin/drinks/" + encodeURIComponent(id) : "/api/admin/drinks",
      { method: id ? "PUT" : "POST", body: JSON.stringify(payload) },
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && e.duplicates)
      throw new DuplicateApiError(e.duplicates);
    throw e;
  }
}

export const setAvailability = (id: string, availability: boolean | null) =>
  call("/api/admin/drinks/" + encodeURIComponent(id), {
    method: "PATCH",
    body: JSON.stringify({ availability }),
  });

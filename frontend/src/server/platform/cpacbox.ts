import "server-only";
import { z } from "zod";
import { ApiError } from "./errors";

/**
 * repair CR-098: client for CPAC BOX (project `bambam`), the object storage for uploaded files. Server-only: the token
 * never reaches the browser. Contract: the CPAC BOX API handoff (kept outside Git; summary in docs/shared/architecture.md).
 * Store the returned `id`, never `content_url`.
 */
const settingsSchema = z.object({
  CPACBOX_API_URL: z.string().url().default("https://box.cipcloud.net/api/v1"),
  CPACBOX_API_TOKEN: z.string().min(1).optional(),
  // Optional target folder (UUID made in the CPAC BOX web UI); unset = project root.
  CPACBOX_FOLDER_ID: z.string().uuid().optional(),
});
type Fetch = typeof fetch;
export type BoxFile = { id: string; name: string; size_bytes: number; sha256: string; mime_type: string };
/** A CPAC BOX answer other than success. `status` 0 = no answer (network, timeout). Never carries the token. */
export class BoxError extends Error {
  constructor(public status: number, public code: string) { super(`CPAC BOX ${status || "unreachable"} ${code}`); }
}

export function boxSettings(source: Record<string, string | undefined> = process.env) {
  const parsed = settingsSchema.safeParse(source);
  if (!parsed.success) throw new Error(`Invalid CPAC BOX configuration: ${parsed.error.issues.map(i => i.path.join(".")).join(", ")}`);
  return { url: parsed.data.CPACBOX_API_URL.replace(/\/+$/, ""), token: parsed.data.CPACBOX_API_TOKEN, folderId: parsed.data.CPACBOX_FOLDER_ID };
}

async function call(path: string, init: RequestInit & { timeoutMs?: number } = {}, fetcher: Fetch = fetch, source?: Record<string, string | undefined>) {
  const s = boxSettings(source);
  if (!s.token) throw new BoxError(0, "not_configured");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${s.token}`);
  let response: Response;
  try {
    response = await fetcher(`${s.url}${path}`, { ...init, headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(init.timeoutMs ?? 60_000) });
  } catch { throw new BoxError(0, "network"); }
  if (response.ok) return response;
  let code = "error";
  try { code = String((await response.json())?.error?.code ?? "error"); } catch { /* not JSON */ }
  throw new BoxError(response.status, code);
}

/** Uploads bytes as a new file. Always `allow_duplicate=true`: every row owns its own file, so deleting one row's
 * file can never remove another row's photo. */
export async function boxUpload(data: Uint8Array, name: string, contentType: string, fetcher?: Fetch, source?: Record<string, string | undefined>): Promise<BoxFile> {
  const s = boxSettings(source);
  const query = new URLSearchParams({ name, allow_duplicate: "true", ...(s.folderId ? { folder_id: s.folderId } : {}) });
  const response = await call(`/files?${query}`, { method: "POST", headers: { "Content-Type": contentType }, body: new Uint8Array(data), timeoutMs: 120_000 }, fetcher, source);
  const file = await response.json() as BoxFile;
  if (!file?.id || typeof file.id !== "string") throw new BoxError(response.status, "invalid_response");
  return file;
}

/** The file's bytes as CPAC BOX serves them (read `Content-Type` from the response: CPAC BOX may convert images). */
export async function boxContent(id: string, fetcher?: Fetch, source?: Record<string, string | undefined>, headers?: HeadersInit): Promise<Response> {
  return call(`/files/${encodeURIComponent(id)}/content`, { headers, timeoutMs: 60_000 }, fetcher, source);
}

/** Deletes a file. Already gone (404) counts as done. */
export async function boxDelete(id: string, fetcher?: Fetch, source?: Record<string, string | undefined>): Promise<void> {
  try { await call(`/files/${encodeURIComponent(id)}`, { method: "DELETE", timeoutMs: 30_000 }, fetcher, source); }
  catch (error) { if (!(error instanceof BoxError && error.status === 404)) throw error; }
}

/** Every file of the project, all folders (pages of 200). */
export async function* boxList(fetcher?: Fetch, source?: Record<string, string | undefined>): AsyncGenerator<BoxFile> {
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ all: "true", limit: "200", ...(cursor ? { cursor } : {}) });
    const page = await (await call(`/files?${query}`, { timeoutMs: 30_000 }, fetcher, source)).json() as { items: BoxFile[]; next_cursor: string | null };
    for (const item of page.items ?? []) yield item;
    cursor = page.next_cursor ?? null;
  } while (cursor);
}

/** Maps a CPAC BOX failure to the API error the user sees; logs the status and code (never the token). */
export function storageFailure(error: unknown, event: string, code: string, fileId?: string): never {
  if (error instanceof ApiError) throw error;
  const e = error instanceof BoxError ? error : new BoxError(0, "unexpected");
  console.error(JSON.stringify({ event, status: e.status, code: e.code, ...(fileId ? { fileId } : {}) }));
  throw new ApiError("internal", code, code.toLowerCase());
}

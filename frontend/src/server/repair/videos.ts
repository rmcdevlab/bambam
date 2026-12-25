import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { User } from "../platform/service";
import { one, query, fail } from "../platform/query";
import { config } from "../platform/config";
import { boxContent, boxDelete, boxUpload, BoxError, storageFailure } from "../platform/cpacbox";
import { deleteFile, filePath } from "./photo-store";
import { byteRange, clipInfo, sliceStream } from "./video-file";
import { visible } from "./service";
import { video } from "./repository";

// repair CR-099 (owner 2026-12-24, D-253): one video clip per submission — at most 20 s (20.5 s read from the file,
// phones label that 0:20) and 50 MB, kept forever. Stored like photos (CR-098): FILE_STORAGE local → a disk key under
// PHOTO_STORAGE_DIR (`videos/YYYY/MM/<id>.<ext>`), cpacbox → the CPAC BOX file id. Playback serves HTTP Range itself:
// CPAC BOX answers Range with the whole file (200), and iOS Safari only plays a video that answers 206.

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_MS = 20_500;
const FORM_SLACK = 64 * 1024;


export async function upload(request: NextRequest, u: User) {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_VIDEO_BYTES + FORM_SLACK) fail("VIDEO_TOO_LARGE", "invalid");
  const reader = request.body?.getReader();
  if (!reader) fail("VIDEO_TYPE_NOT_ALLOWED", "invalid");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_VIDEO_BYTES + FORM_SLACK) fail("VIDEO_TOO_LARGE", "invalid");
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const form = await new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
  const file = form.get("file");
  if (!(file instanceof File)) fail("VIDEO_TYPE_NOT_ALLOWED", "invalid");
  if (file.size > MAX_VIDEO_BYTES) fail("VIDEO_TOO_LARGE", "invalid");
  const data = new Uint8Array(await file.arrayBuffer());
  const info = clipInfo(data);
  if (!info) fail("VIDEO_TYPE_NOT_ALLOWED", "invalid");
  if (info.durationMs > MAX_VIDEO_MS) fail("VIDEO_TOO_LONG", "invalid");
  const id = randomUUID();
  const row = { id, uploader_id: u.id, content_type: info.contentType, size_bytes: data.length, duration_ms: info.durationMs };
  if (config().FILE_STORAGE === "cpacbox") {
    let boxId: string | null = null;
    try {
      boxId = (await boxUpload(data, `${id}.${info.ext}`, info.contentType)).id;
      await query("repair.InsertVideo", { ...row, storage: "cpacbox", storage_key: null, box_file_id: boxId });
    } catch (error) {
      if (boxId) await boxDelete(boxId).catch(() => console.error(JSON.stringify({ event: "cpacbox_delete_failed", fileId: boxId })));
      if (error instanceof BoxError) storageFailure(error, "cpacbox_upload_failed", "VIDEO_STORAGE_FAILED");
      throw error;
    }
  } else {
    const key = `videos/${new Date().toISOString().slice(0, 7).replace("-", "/")}/${id}.${info.ext}`;
    await mkdir(dirname(filePath(key)), { recursive: true, mode: 0o700 });
    try {
      await writeFile(filePath(key), data, { flag: "wx", mode: 0o600 });
      await query("repair.InsertVideo", { ...row, storage: "local", storage_key: key, box_file_id: null });
    } catch (error) { await deleteFile(key); throw error; }
  }
  return video(row);
}

/** #67: the clip, whole (200) or the asked range (206). Same access as its photos (#4). */
export async function open(id: string, request: NextRequest, u: User) {
  const v = await one("repair.GetVideo", { id }, undefined, "VIDEO_NOT_FOUND");
  if (!v.ticket_id) { if (v.uploader_id !== u.id) fail("FORBIDDEN", "forbidden"); }
  else if (!(v.kind === "report" && v.ticket_status !== "closed")) await visible(v.ticket_id, u);
  const range = request.headers.get("range");
  let size = Number(v.size_bytes);
  if (v.storage === "local") {
    try { size = (await stat(filePath(v.storage_key))).size; } catch { fail("VIDEO_NOT_FOUND", "not_found"); }
  }
  const part = byteRange(range, size);
  const headers = new Headers({
    "Content-Type": v.content_type, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename="${v.id}.${v.content_type === "video/quicktime" ? "mov" : "mp4"}"`,
  });
  if (part === "unsatisfiable") { headers.set("Content-Range", `bytes */${size}`); return new NextResponse(null, { status: 416, headers }); }
  const { start, end } = part ?? { start: 0, end: size - 1 };
  headers.set("Content-Length", String(end - start + 1));
  if (part) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  let body: ReadableStream<Uint8Array>;
  if (v.storage === "local") body = Readable.toWeb(createReadStream(filePath(v.storage_key), { start, end })) as ReadableStream<Uint8Array>;
  else {
    let response: Response;
    try { response = await boxContent(v.box_file_id); }
    catch (error) {
      if (error instanceof BoxError && error.status === 404) fail("VIDEO_NOT_FOUND", "not_found");
      storageFailure(error, "cpacbox_read_failed", "VIDEO_STORAGE_FAILED", v.box_file_id);
    }
    body = sliceStream(response!.body ?? new ReadableStream({ start: (c) => c.close() }), start, end);
  }
  return new NextResponse(body, { status: part ? 206 : 200, headers });
}

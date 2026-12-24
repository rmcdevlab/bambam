/**
 * repair CR-098: move the repair photos from the server's disk to CPAC BOX, and check the result.
 * Runs where the photos and the database are (production: inside the `bambam` container):
 *
 *   node --conditions=react-server --import tsx scripts/cpacbox-photos.mts <command> [options] > report.jsonl
 *
 *   check                      token, network and one round trip (upload a tiny test image, download, delete)
 *   manifest                   read-only: every photo row, its disk files (exists / size / sha256), unreferenced files
 *   migrate                    move every attached disk photo, one at a time: upload → download it back → same
 *                              sha256 + size → only then the row gets the CPAC BOX ids. A failed photo stays on disk
 *                              (row untouched, its upload removed); run migrate again to retry. Safe to re-run.
 *   migrate --dry-run          read-only: what would be moved          (optional: --limit N = only the first N)
 *   verify                     download every CPAC BOX photo through the app's read code, compare with the disk copy,
 *                              reconcile with the CPAC BOX file list; exit code 1 on any problem
 *   revert --id <uuid> | --all point moved photos back to their disk copy (CPAC BOX files are kept)
 *
 * Detail lines (JSON, one per line) go to stdout, the summary to stderr. Nothing here deletes a disk file.
 */
import "./server-env";
import { createHash } from "node:crypto";
import { readdir,readFile,stat } from "node:fs/promises";
import { join,relative,sep } from "node:path";
import { Pool } from "pg";
import sharp from "sharp";
import { isAok } from "../src/lib/aok-mode";
import { boxContent,boxDelete,BoxError,boxList,boxSettings,boxUpload,type BoxFile } from "../src/server/platform/cpacbox";
import { filePath,readStored,storageRoot,StoredFileMissing,type StoredPhoto } from "../src/server/repair/photo-store";

type Row = StoredPhoto & { id: string; size_bytes: number; attached_at: Date | null; created_at: Date };
type DiskFile = { key: string; exists: boolean; size?: number; sha256?: string };

const [command, ...args] = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const out = (line: Record<string, unknown>) => process.stdout.write(JSON.stringify(line) + "\n");
const say = (text: string) => process.stderr.write(text + "\n");
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

if (isAok()) throw new Error("Not available in API mode");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 5000 });

async function photos(where = "TRUE", params: unknown[] = []): Promise<Row[]> {
  return (await db.query<Row>(`SELECT id, storage, storage_key, thumb_key, box_file_id, box_thumb_id, content_type,
      thumb_content_type, size_bytes, attached_at, created_at FROM repair.photos WHERE ${where} ORDER BY created_at, id`, params)).rows;
}
async function disk(key: string): Promise<DiskFile & { data?: Buffer }> {
  try { const data = await readFile(filePath(key)); return { key, exists: true, size: data.length, sha256: sha256(data), data }; }
  catch { return { key, exists: false }; }
}
const keysOf = (r: Row) => [...new Set([r.storage_key, r.thumb_key].filter((k): k is string => !!k))];
const shown = ({ key, exists, size, sha256 }: DiskFile): DiskFile => ({ key, exists, size, sha256 });
async function hashStream(body: ReadableStream<Uint8Array> | Uint8Array) {
  const hash = createHash("sha256"); let size = 0;
  if (body instanceof Uint8Array) { hash.update(body); size = body.length; }
  else for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) { hash.update(chunk); size += chunk.length; }
  return { sha256: hash.digest("hex"), size };
}
async function walk(root: string, dir = root): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await walk(root, path));
    else if (entry.isFile()) found.push(relative(root, path).split(sep).join("/"));
  }
  return found;
}

/** Upload with up to 3 tries on no answer / 5xx; CPAC BOX must report the same sha256 and size, and the file downloaded
 * back must have the same sha256 — otherwise the upload is removed again and the photo stays on disk. */
async function uploadExact(data: Buffer, name: string, contentType: string): Promise<BoxFile> {
  let file: BoxFile | undefined;
  for (let attempt = 1; !file; attempt++) {
    try { file = await boxUpload(data, name, contentType); }
    catch (error) {
      const retry = error instanceof BoxError && (error.status === 0 || error.status >= 500) && attempt < 3;
      if (!retry) throw error;
      await new Promise(r => setTimeout(r, attempt * 2000));
    }
  }
  if (String(file.sha256).toLowerCase() !== sha256(data) || Number(file.size_bytes) !== data.length) {
    await boxDelete(file.id).catch(() => undefined);
    throw new BoxError(201, `sha256_or_size_mismatch(box ${file.size_bytes} bytes ${file.sha256})`);
  }
  let back: { sha256: string; size: number };
  try { back = await hashStream((await boxContent(file.id)).body ?? new Uint8Array()); }
  catch (error) { await boxDelete(file.id).catch(() => undefined); throw error instanceof BoxError ? new BoxError(error.status, `read_back_failed ${error.code}`) : error; }
  if (back.sha256 !== sha256(data) || back.size !== data.length) {
    await boxDelete(file.id).catch(() => undefined);
    throw new BoxError(200, `read_back_mismatch(${back.size} bytes ${back.sha256})`);
  }
  return file;
}

async function check() {
  const s = boxSettings();
  say(`CPAC BOX ${s.url} · token ${s.token ? "set" : "MISSING"} · folder ${s.folderId ?? "root"}`);
  if (!s.token) return 1;
  const data = await sharp({ create: { width: 2, height: 2, channels: 3, background: { r: Date.now() % 256, g: 7, b: 98 } } }).png().toBuffer();
  const file = await uploadExact(data, `bambam-check-${Date.now()}.png`, "image/png");
  say(`upload ok · id ${file.id} · sha256 matches · mime ${file.mime_type}`);
  try {
    const back = await hashStream((await boxContent(file.id)).body!);
    say(`download ${back.sha256 === sha256(data) ? "ok · same sha256" : "MISMATCH"}`);
    const ranged = await boxContent(file.id, undefined, undefined, { Range: "bytes=0-3" });
    const rangeOk = ranged.status === 206;
    await ranged.body?.cancel();
    say(`range request: HTTP ${ranged.status}${rangeOk ? " (supported — needed later for video on iPhone)" : " (not supported)"}`);
    out({ check: "ok", id: file.id, download: back.sha256 === sha256(data), rangeStatus: ranged.status });
    if (back.sha256 !== sha256(data)) return 1;
  } finally {
    await boxDelete(file.id);
    say("test file deleted");
  }
  return 0;
}

async function manifest() {
  const rows = await photos(), referenced = new Set<string>();
  const count: Record<string, number> = {};
  for (const r of rows) {
    const files = await Promise.all(keysOf(r).map(disk));
    files.forEach(f => referenced.add(f.key));
    const state = r.storage === "cpacbox" ? "on_cpacbox" : !r.attached_at ? "unattached" : files.some(f => !f.exists) ? "missing_file" : "ready";
    count[state] = (count[state] ?? 0) + 1;
    out({ type: "photo", id: r.id, state, storage: r.storage, attached: !!r.attached_at, createdAt: r.created_at, files: files.map(shown), box: r.box_file_id ? { file: r.box_file_id, thumb: r.box_thumb_id } : null });
  }
  const unreferenced = (await walk(storageRoot())).filter(k => !referenced.has(k));
  for (const key of unreferenced) out({ type: "unreferenced", key, size: (await stat(filePath(key))).size });
  say(`photo rows: ${rows.length}`);
  for (const [state, n] of Object.entries(count)) say(`  ${state}: ${n}`);
  say(`disk files no row refers to: ${unreferenced.length} (not moved, not deleted)`);
  say(`ready = will be moved by migrate; missing_file = disk file absent already (not moved); unattached = expires within 24 h (not moved)`);
  return 0;
}

async function migrate() {
  const dry = flag("--dry-run"), limit = option("--limit") === undefined ? Infinity : Number(option("--limit"));
  if (!(limit > 0) || (limit !== Infinity && !Number.isInteger(limit))) { say("--limit needs a whole number above 0"); return 2; }
  if (!dry && !boxSettings().token) { say("CPACBOX_API_TOKEN is missing"); return 2; }
  const candidates = await photos("storage = 'local' AND attached_at IS NOT NULL");
  let moved = 0, failed = 0, skipped = 0, inARow = 0, aborted = false;
  for (const r of candidates) {
    if (moved >= limit) break;
    const files = await Promise.all(keysOf(r).map(disk));
    if (files.some(f => !f.exists)) { skipped++; out({ id: r.id, status: "skipped", reason: "missing_file", files: files.map(shown) }); continue; }
    if (dry) { moved++; out({ id: r.id, status: "would_migrate", files: files.map(shown) }); continue; }
    const uploaded: string[] = [];
    try {
      const fullDisk = files.find(f => f.key === r.storage_key)!, thumbDisk = files.find(f => f.key === r.thumb_key)!;
      const full = await uploadExact(fullDisk.data!, r.storage_key!.split("/").pop()!, r.content_type); uploaded.push(full.id);
      const thumb = r.thumb_key === r.storage_key ? full : await uploadExact(thumbDisk.data!, r.thumb_key!.split("/").pop()!, r.thumb_content_type);
      if (thumb !== full) uploaded.push(thumb.id);
      const updated = await db.query(`UPDATE repair.photos SET storage = 'cpacbox', box_file_id = $2, box_thumb_id = $3, updated_at = now()
          WHERE id = $1 AND storage = 'local' AND storage_key = $4 AND thumb_key = $5`, [r.id, full.id, thumb.id, r.storage_key, r.thumb_key]);
      if (updated.rowCount !== 1) throw new BoxError(0, "row_changed_during_migration");
      moved++; inARow = 0;
      out({ id: r.id, status: "migrated", full: { key: r.storage_key, sha256: fullDisk.sha256, boxId: full.id }, thumb: thumb === full ? "same" : { key: r.thumb_key, sha256: thumbDisk.sha256, boxId: thumb.id } });
    } catch (error) {
      for (const id of uploaded) await boxDelete(id).catch(() => undefined);
      failed++; inARow++;
      const e = error instanceof BoxError ? error : new BoxError(0, error instanceof Error ? error.message : "unexpected");
      out({ id: r.id, status: "failed", httpStatus: e.status, reason: e.code });
      if (e.status === 401 || inARow >= 3) { aborted = true; say(e.status === 401 ? "stopped: token refused (401)" : "stopped: 3 failures in a row"); break; }
    }
  }
  say(`${dry ? "would move" : "moved"}: ${moved} · failed: ${failed} · skipped (file missing on disk): ${skipped}${aborted ? " · STOPPED EARLY" : ""}`);
  say(`photos are still on disk; failed rows stay on disk storage and can be retried by running migrate again`);
  return failed || aborted ? 1 : 0;
}

async function verify() {
  const rows = await photos(), problems: string[] = [];
  let ok = 0, noDiskCopy = 0;
  for (const r of rows.filter(r => r.storage === "cpacbox")) {
    const roles = r.box_thumb_id === r.box_file_id ? [false] : [false, true];
    for (const thumb of roles) {
      const boxId = thumb ? r.box_thumb_id : r.box_file_id, key = thumb ? r.thumb_key : r.storage_key;
      let got: { sha256: string; size: number; contentType: string };
      try { const file = await readStored(r, thumb); got = { ...await hashStream(file.body), contentType: file.contentType }; }
      catch (error) {
        const reason = error instanceof StoredFileMissing ? "missing_on_cpacbox" : `read_failed ${error instanceof BoxError ? error.status + " " + error.code : ""}`.trim();
        problems.push(reason); out({ id: r.id, role: thumb ? "thumb" : "full", boxId, status: reason }); continue;
      }
      const local = key ? await disk(key) : undefined;
      if (!local?.exists) { noDiskCopy++; out({ id: r.id, role: thumb ? "thumb" : "full", boxId, status: "ok_no_disk_copy", ...got }); continue; }
      const same = local.sha256 === got.sha256 && local.size === got.size;
      if (same) ok++; else problems.push("mismatch");
      out({ id: r.id, role: thumb ? "thumb" : "full", boxId, status: same ? "ok" : "mismatch", disk: shown(local), box: got });
    }
  }
  const referenced = new Set(rows.flatMap(r => [r.box_file_id, r.box_thumb_id]).filter((id): id is string => !!id));
  const listed = new Set<string>();
  for await (const f of boxList()) listed.add(f.id);
  const notListed = [...referenced].filter(id => !listed.has(id)), extra = [...listed].filter(id => !referenced.has(id));
  for (const id of notListed) { problems.push("not_listed"); out({ boxId: id, status: "referenced_but_not_in_cpacbox_list" }); }
  for (const id of extra) out({ boxId: id, status: "in_cpacbox_but_no_row" });
  const left = rows.filter(r => r.storage === "local" && r.attached_at);
  for (const r of left) out({ id: r.id, status: "still_on_disk" });
  const count = (s: string) => problems.filter(p => p === s || p.startsWith(s)).length;
  const onBox = rows.filter(r => r.storage === "cpacbox").length, unattached = rows.filter(r => r.storage === "local" && !r.attached_at).length;
  say(`photo rows: ${rows.length} = on CPAC BOX ${onBox} + attached still on disk ${left.length} + unattached on disk ${unattached}${onBox + left.length + unattached === rows.length ? "" : " (DOES NOT ADD UP)"}`);
  say(`files checked: ${ok} same as disk · ${noDiskCopy} uploaded straight to CPAC BOX (no disk copy, downloaded fine)`);
  say(`problems: mismatch ${count("mismatch")} · missing on CPAC BOX ${count("missing_on_cpacbox")} · read failed ${count("read_failed")} · not in CPAC BOX list ${count("not_listed")}`);
  say(`CPAC BOX files: ${listed.size} listed · ${referenced.size} referenced by rows · ${extra.length} with no row (leftovers; nothing refers to them)`);
  say(problems.length ? "RESULT: PROBLEMS FOUND — see the JSON lines" : "RESULT: OK");
  return problems.length ? 1 : 0;
}

async function revert() {
  const id = option("--id"), all = flag("--all");
  if (!!id === all) { say("revert needs --id <uuid> or --all"); return 2; }
  const rows = await photos(all ? "storage = 'cpacbox'" : "storage = 'cpacbox' AND id = $1", all ? [] : [id]);
  let reverted = 0, cannot = 0;
  for (const r of rows) {
    const files = r.storage_key && r.thumb_key ? await Promise.all(keysOf(r).map(disk)) : [];
    if (!files.length || files.some(f => !f.exists)) { cannot++; out({ id: r.id, status: "cannot_revert", reason: files.length ? "disk_file_missing" : "no_disk_copy" }); continue; }
    await db.query("UPDATE repair.photos SET storage = 'local', updated_at = now() WHERE id = $1 AND storage = 'cpacbox'", [r.id]);
    reverted++; out({ id: r.id, status: "reverted", keptBoxIds: [r.box_file_id, r.box_thumb_id] });
  }
  say(`reverted to disk: ${reverted} · cannot revert: ${cannot}${!rows.length ? " · no matching CPAC BOX row" : ""}`);
  return cannot ? 1 : 0;
}

const commands: Record<string, () => Promise<number>> = { check, manifest, migrate, verify, revert };
let code = 2;
try {
  if (!commands[command]) say("usage: cpacbox-photos.mts check | manifest | migrate [--dry-run] [--limit N] | verify | revert (--id <uuid> | --all)");
  else code = await commands[command]();
} catch (error) {
  say(`failed: ${error instanceof BoxError ? `CPAC BOX ${error.status} ${error.code}` : error instanceof Error ? error.message : String(error)}`);
  code = 1;
} finally { await db.end(); }
process.exitCode = code;

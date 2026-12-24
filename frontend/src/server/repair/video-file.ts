import "server-only";

// repair CR-099: what a clip is, read from its bytes. Only ISO-BMFF files (MP4 / MOV / M4V: what iPhone and Android
// cameras record) are accepted, because their length is in the file (`moov` → `mvhd`); WebM often carries none.

export type ClipInfo = { contentType: "video/mp4" | "video/quicktime"; ext: "mp4" | "mov"; durationMs: number };

/** The boxes directly inside `data[start, end)`: type and where the payload is. Stops at a malformed size. */
function* boxes(data: Uint8Array, start: number, end: number): Generator<{ type: string; body: number; end: number }> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at), header = 8;
    const type = String.fromCharCode(data[at + 4], data[at + 5], data[at + 6], data[at + 7]);
    if (size === 1) {
      if (at + 16 > end) return;
      const big = view.getBigUint64(at + 8);
      if (big > BigInt(end - at)) return;
      size = Number(big); header = 16;
    } else if (size === 0) size = end - at;
    if (size < header || at + size > end) return;
    yield { type, body: at + header, end: at + size };
    at += size;
  }
}

/** The clip's type and length, or null when it is not an ISO-BMFF video with a readable length. */
export function clipInfo(data: Uint8Array): ClipInfo | null {
  if (data.length < 16 || String.fromCharCode(...data.subarray(4, 8)) !== "ftyp") return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const brand = String.fromCharCode(...data.subarray(8, 12));
  // HEIC photos are ISO-BMFF too: never a clip.
  if (/^(heic|heix|hevc|hevx|mif1|msf1|avif)$/.test(brand)) return null;
  const quicktime = brand === "qt  ";
  for (const top of boxes(data, 0, data.length)) {
    if (top.type !== "moov") continue;
    for (const inner of boxes(data, top.body, top.end)) {
      if (inner.type !== "mvhd" || inner.end - inner.body < 20) continue;
      const version = data[inner.body];
      const timescale = version === 1 ? view.getUint32(inner.body + 20) : view.getUint32(inner.body + 12);
      const duration = version === 1 ? Number(view.getBigUint64(inner.body + 24)) : view.getUint32(inner.body + 16);
      if (!timescale || !duration) return null;
      return { contentType: quicktime ? "video/quicktime" : "video/mp4", ext: quicktime ? "mov" : "mp4", durationMs: Math.round((duration / timescale) * 1000) };
    }
  }
  return null;
}

/** `bytes=a-b` / `bytes=a-` / `bytes=-n` → the inclusive range inside `size`; null = no (usable) Range → whole file. */
export function byteRange(header: string | null, size: number): { start: number; end: number } | "unsatisfiable" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  let start: number, end: number;
  if (!m[1]) { const n = Number(m[2]); if (!n) return "unsatisfiable"; start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

/** The bytes [start, end] of a stream that begins at byte 0 (CPAC BOX has no Range): skips, then stops reading. */
export function sliceStream(source: ReadableStream<Uint8Array>, start: number, end: number): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let at = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (at > end) { controller.close(); await reader.cancel().catch(() => {}); return; }
        const { done, value } = await reader.read();
        if (done) { controller.close(); return; }
        const from = at, to = at + value.byteLength - 1;
        at += value.byteLength;
        if (to < start) continue;
        controller.enqueue(value.subarray(Math.max(0, start - from), Math.min(value.byteLength, end - from + 1)));
        return;
      }
    },
    cancel() { return reader.cancel(); },
  });
}

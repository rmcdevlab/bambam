import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { byteRange, clipInfo, sliceStream } from "./video-file";

// repair CR-099: the clip's type and length from its bytes, and HTTP Range over a stream that starts at byte 0.
const box = (type: string, body: Uint8Array) => {
  const out = new Uint8Array(8 + body.length), view = new DataView(out.buffer);
  view.setUint32(0, out.length); out.set([...type].map((c) => c.charCodeAt(0)), 4); out.set(body, 8);
  return out;
};
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const ftyp = (brand: string) => box("ftyp", new Uint8Array([...brand].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0])));
function mvhd(version: 0 | 1, timescale: number, duration: number) {
  const body = new Uint8Array(version === 1 ? 32 : 20), view = new DataView(body.buffer);
  body[0] = version;
  if (version === 1) { view.setUint32(20, timescale); view.setBigUint64(24, BigInt(duration)); } else { view.setUint32(12, timescale); view.setUint32(16, duration); }
  return box("mvhd", body);
}
const clip = (brand: string, m: Uint8Array, moovLast = false) => {
  const moov = box("moov", m), mdat = box("mdat", new Uint8Array(64));
  return moovLast ? join(ftyp(brand), mdat, moov) : join(ftyp(brand), moov, mdat);
};

test("reads MP4 and MOV length from mvhd (v0 and v1, moov before or after mdat)", () => {
  assert.deepEqual(clipInfo(clip("isom", mvhd(0, 1000, 12_340))), { contentType: "video/mp4", ext: "mp4", durationMs: 12_340 });
  assert.deepEqual(clipInfo(clip("qt  ", mvhd(1, 600, 12_000), true)), { contentType: "video/quicktime", ext: "mov", durationMs: 20_000 });
  assert.equal(clipInfo(clip("mp42", mvhd(0, 90_000, 90_000 * 25)))?.durationMs, 25_000);
});

test("refuses what is not a clip with a length", () => {
  assert.equal(clipInfo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null); // JPEG
  assert.equal(clipInfo(clip("heic", mvhd(0, 1000, 1000))), null); // HEIC photo
  assert.equal(clipInfo(join(ftyp("isom"), box("mdat", new Uint8Array(32)))), null); // no moov
  assert.equal(clipInfo(clip("isom", mvhd(0, 0, 1000))), null); // timescale 0
  const broken = clip("isom", mvhd(0, 1000, 5000)); new DataView(broken.buffer).setUint32(16, 0xffff_fff0); // moov size past the end
  assert.equal(clipInfo(broken), null);
});

test("byteRange follows RFC 9110 for the forms browsers send", () => {
  assert.equal(byteRange(null, 100), null);
  assert.deepEqual(byteRange("bytes=0-1", 100), { start: 0, end: 1 });
  assert.deepEqual(byteRange("bytes=10-", 100), { start: 10, end: 99 });
  assert.deepEqual(byteRange("bytes=-20", 100), { start: 80, end: 99 });
  assert.deepEqual(byteRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.equal(byteRange("bytes=100-", 100), "unsatisfiable");
  assert.equal(byteRange("bytes=5-2", 100), "unsatisfiable");
  assert.equal(byteRange("bytes=0-1,5-6", 100), null); // multiple ranges → whole file
});

test("sliceStream returns exactly [start, end] across chunk borders and stops reading", async () => {
  const data = Uint8Array.from({ length: 100 }, (_, i) => i);
  let pulled = 0;
  const source = new ReadableStream<Uint8Array>({ pull(c) { if (pulled >= 100) { c.close(); return; } c.enqueue(data.subarray(pulled, pulled + 7)); pulled += 7; } });
  const out = new Uint8Array(await new Response(sliceStream(source, 10, 30)).arrayBuffer());
  assert.deepEqual([...out], Array.from({ length: 21 }, (_, i) => i + 10));
  assert.ok(pulled < 100, "stops reading after the range");
});

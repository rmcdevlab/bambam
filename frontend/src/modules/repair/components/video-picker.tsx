"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { AlertCircle, Download, Film, Loader2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS, uploadVideo, VIDEO_ACCEPT } from "../api";
import { errorCode, errorMessage } from "../errors";
import type { Video } from "../types";

// repair CR-099 (owner 2026-12-24): one video clip per submission (report, progress, result, send back, follow, team),
// at most 20 seconds and 50 MB, MP4 / MOV. Like photos (CR-026 A1) the clip stays in the browser until the form is sent:
// the submit uploads it (#66) and sends its id as `videoId`. The browser checks length and size first; the server
// checks again from the file itself.

export type ClipItem = {
  key: string; file: File; preview: string; durationSec: number | null;
  status: "ready" | "uploading" | "done" | "failed"; progress: number; video?: Video; error?: string;
};

/** `0:12` */
export const clipLength = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

const isVideoFile = (file: File) => /^video\/(mp4|quicktime|x-m4v)$/.test(file.type) || /\.(mp4|mov|m4v)$/i.test(file.name);

/** The clip's length from the browser, or null when this browser cannot read it (the server still checks). */
function readDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const done = (value: number | null) => { window.clearTimeout(timer); v.removeAttribute("src"); v.load(); resolve(value); };
    const timer = window.setTimeout(() => done(null), 8000);
    v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

/** Why the form cannot be sent yet because of its clip, or undefined. A network failure does not block (the submit retries). */
export function clipBlocker(clip: ClipItem | null): string | undefined {
  if (clip?.status === "uploading") return "รอให้คลิปอัปโหลดเสร็จก่อน";
  if (clip?.status === "failed" && clip.error) return "คลิปอัปโหลดไม่สำเร็จ ลองใหม่หรือลบคลิปนั้น";
  return undefined;
}

const refusal = (err: unknown) => {
  const code = errorCode(err);
  return code === "VIDEO_TYPE_NOT_ALLOWED" || code === "VIDEO_TOO_LARGE" || code === "VIDEO_TOO_LONG" ? errorMessage(err) : undefined;
};

/**
 * Submit step: uploads the kept clip (#66) unless an earlier attempt did, and returns its id (null = no clip).
 * `onProgress(0–1)` drives the button label. Rethrows a failure (the tile turns `failed`).
 */
export async function uploadKeptClip(clip: ClipItem | null, onChange: Dispatch<SetStateAction<ClipItem | null>>, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string | null> {
  if (!clip) return null;
  if (clip.video) return clip.video.id;
  const set = (patch: Partial<ClipItem>) => onChange((c) => (c && c.key === clip.key ? { ...c, ...patch } : c));
  set({ status: "uploading", progress: 0, error: undefined });
  try {
    const video = await uploadVideo(clip.file, { signal, onProgress: (p) => { set({ progress: p }); onProgress?.(p); } });
    set({ status: "done", progress: 1, video });
    return video.id;
  } catch (err) {
    if (!signal?.aborted) set({ status: "failed", error: refusal(err) });
    throw err;
  }
}

/** A failed submit with VIDEO_NOT_FOUND (expired upload): forget it so the next submit sends the file again. */
export const forgetClip = (clip: ClipItem | null): ClipItem | null => (clip?.video ? { ...clip, video: undefined, status: "ready", progress: 0 } : clip);

/** แนบคลิป: one tile — pick (camera or library), preview, length, remove; upload progress while the form is sent. */
export function VideoPicker({ value, onChange, disabled, id = "videoId", describedBy }: {
  value: ClipItem | null; onChange: Dispatch<SetStateAction<ClipItem | null>>; disabled?: boolean; id?: string; describedBy?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const preview = value?.preview;
  // The preview URL lives as long as its clip.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function choose(file: File | undefined) {
    if (!file || disabled) return;
    setMessage("");
    if (!isVideoFile(file)) { setMessage("รองรับเฉพาะคลิป MP4 หรือ MOV"); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { setMessage(`คลิปนี้ใหญ่เกิน ${MAX_VIDEO_MB} MB`); return; }
    const url = URL.createObjectURL(file);
    setChecking(true);
    const durationSec = await readDuration(url);
    setChecking(false);
    if (durationSec !== null && durationSec > MAX_VIDEO_SECONDS + 0.5) {
      URL.revokeObjectURL(url);
      setMessage(`คลิปยาว ${clipLength(durationSec)} นาที · แนบได้ไม่เกิน ${MAX_VIDEO_SECONDS} วินาที ตัดให้สั้นลงก่อนแนบ`);
      return;
    }
    onChange({ key: crypto.randomUUID(), file, preview: url, durationSec, status: "ready", progress: 0 });
  }
  function retry() {
    if (!value) return;
    uploadKeptClip(value, onChange).catch(() => {});
  }

  return <div>
    <input ref={input} type="file" accept={VIDEO_ACCEPT} className="sr-only" tabIndex={-1} aria-label="แนบคลิป" disabled={disabled}
      onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
    {value ? <div className="relative w-full max-w-72 overflow-hidden rounded-sm border bg-foreground" data-clip-status={value.status}>
      <video src={value.preview} muted playsInline controls={value.status === "ready" || value.status === "done"} preload="metadata"
        aria-label={`คลิปที่แนบ${value.durationSec ? ` ยาว ${clipLength(value.durationSec)} นาที` : ""}`} className="aspect-video w-full object-contain" />
      {value.durationSec !== null && <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-foreground/75 px-1.5 py-0.5 text-xs font-medium text-background tabular-nums">{clipLength(value.durationSec)}</span>}
      {value.status === "uploading" && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-foreground/55 text-background" role="progressbar" aria-label="อัปโหลดคลิป"
        aria-valuenow={Math.round(value.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span className="flex items-center gap-2 text-sm font-medium"><Loader2 className="size-4 animate-spin" aria-hidden />{Math.round(value.progress * 100)}%</span>
      </div>}
      {value.status === "failed" && <button type="button" disabled={disabled} onClick={retry}
        className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-destructive/90 px-3 text-center text-white outline-none focus-visible:outline-2 focus-visible:outline-ring" aria-label="ลองอัปโหลดคลิปใหม่">
        <RotateCcw className="size-5" aria-hidden /><span className="text-sm">ลองใหม่</span>{value.error && <span className="text-xs">{value.error}</span>}
      </button>}
      <Button type="button" variant="secondary" size="icon" disabled={disabled || value.status === "uploading"} onClick={() => { setMessage(""); onChange(null); }} data-guard-change
        aria-label="ลบคลิป" className="absolute top-1 right-1 size-9 rounded-full bg-card/90"><X className="size-4" /></Button>
    </div>
      : <button id={id} type="button" disabled={disabled || checking} onClick={() => input.current?.click()} aria-describedby={describedBy}
        className="flex min-h-14 w-full max-w-72 items-center gap-3 rounded-sm border-2 border-dashed border-input bg-card px-3.5 py-2.5 text-left text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
        {checking ? <Loader2 className="size-6 shrink-0 animate-spin" aria-hidden /> : <Film className="size-6 shrink-0" aria-hidden />}
        <span className="min-w-0"><span className="block text-sm font-medium text-foreground">{checking ? "กำลังตรวจคลิป…" : "แนบคลิป"}</span>
          <span className="block text-xs">ไม่เกิน {MAX_VIDEO_SECONDS} วินาที · {MAX_VIDEO_MB} MB · 1 คลิป</span></span>
      </button>}
    {message && <p role="alert" className="mt-2 flex items-center gap-1 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" aria-hidden />{message}</p>}
  </div>;
}

/**
 * A clip on the ticket (S07): the browser's own player (Range from #67). A clip this browser cannot decode (e.g. an
 * iPhone HEVC clip on a PC without HEVC) offers ดาวน์โหลดคลิป instead.
 */
export function ClipPlayer({ video, label = "คลิปที่แนบ", className }: { video: Video; label?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  return <figure className={cn("w-full max-w-80", className)}>
    {broken ? <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-md border bg-muted px-4 text-center text-sm text-muted-foreground">
      <Film className="size-6" aria-hidden />เปิดคลิปนี้ในเบราว์เซอร์นี้ไม่ได้
      <Button asChild variant="outline" size="sm"><a href={video.url} download><Download aria-hidden />ดาวน์โหลดคลิป</a></Button>
    </div>
      // #t=0.1: iOS Safari shows the first frame instead of a black box before play.
      : <video src={`${video.url}#t=0.1`} controls playsInline preload="metadata" onError={() => setBroken(true)}
        aria-label={`${label} ยาว ${clipLength(video.durationSec)} นาที`} className="aspect-video w-full rounded-md bg-foreground object-contain" />}
    <figcaption className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Film className="size-3.5" aria-hidden />{label} · {clipLength(video.durationSec)}</figcaption>
  </figure>;
}

/**
 * The submit step of a form with a clip: uploads it (button label `กำลังส่งคลิป n%…`) and returns its id (null = none),
 * or the message to show under the clip.
 */
export async function sendClip(clip: ClipItem | null, onChange: Dispatch<SetStateAction<ClipItem | null>>, setSending: (label: string) => void): Promise<{ id: string | null; error?: string }> {
  try { return { id: await uploadKeptClip(clip, onChange, (p) => setSending(`กำลังส่งคลิป ${Math.round(p * 100)}%…`)) }; }
  catch (err) { return { id: null, error: refusal(err) ?? "ส่งคลิปไม่สำเร็จ ลองอีกครั้ง" }; }
  finally { setSending(""); }
}

/** The form field: heading `คลิปวิดีโอ ไม่บังคับ`, the picker and its error. */
/** `note` (CR-100): `""` on S03, where the clip can stand in for the photos (said once, under the photos). */
export function ClipField({ value, onChange, disabled, error, id = "videoId", hint, note = "ไม่บังคับ" }: {
  value: ClipItem | null; onChange: Dispatch<SetStateAction<ClipItem | null>>; disabled?: boolean; error?: string; id?: string; hint?: string; note?: string;
}) {
  return <div className="space-y-2">
    <p className="text-[15px] font-semibold">คลิปวิดีโอ <span className="text-xs font-normal text-muted-foreground">{note && `${note} · `}1 คลิป ไม่เกิน {MAX_VIDEO_SECONDS} วินาที</span></p>
    <VideoPicker value={value} onChange={onChange} disabled={disabled} id={id} describedBy={`${id}-error${hint ? ` ${id}-hint` : ""}`} />
    {hint && <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">{hint}</p>}
    {error && <p id={`${id}-error`} role="alert" className="flex items-center gap-1 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" aria-hidden />{error}</p>}
  </div>;
}

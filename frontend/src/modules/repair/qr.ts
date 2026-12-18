"use client";

import { useSyncExternalStore } from "react";

// Stage 5 QR (F13-B). repair CR-094 (owner 2026-12-18, replaces the CR-036 `{FRONTEND_URL}/q/{code}` label): a label holds
// `BAM1.<asset code>.<signature>` — not a link, so a phone's own camera cannot open it, and the server signs it so no
// one can make a label the app accepts. Only the in-app scanner reads it: shape check here, then GET /repair/qr
// (`resolveAssetQr`) confirms the signature and returns the code → the report form `/repair/new?asset={code}` (#25).

const ASSET_QR = /^BAM1\.[A-Za-z0-9_-]{1,50}\.[A-Za-z0-9_-]{22}$/;

/** The report form prefilled from an asset (S16 after a scan or a found manual code). */
export const assetFormPath = (code: string) => `/repair/new?asset=${encodeURIComponent(code)}`;

/**
 * Whether a scanned text has the shape of a BAMBAM asset label (CR-094). Anything else — a link, the old `/q/{code}`
 * label, another app's QR — is "QR นี้ไม่ใช่ของ BAMBAM" without asking the server. The signature is checked by the server.
 */
export const looksLikeAssetQr = (text: string) => ASSET_QR.test(text.trim());

/**
 * BR-F13B-4: the in-app scan button shows on phones only — a coarse pointer (touch screen) and a camera
 * API. The camera itself also needs a secure context (HTTPS; localhost on dev). Desktop gets the
 * S16 manual-code card instead.
 */
export function canScanInApp(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches && typeof navigator.mediaDevices?.getUserMedia === "function";
}

function subscribePointer(callback: () => void) {
  const media = window.matchMedia("(pointer: coarse)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/** `canScanInApp()` for components (S06 report card, Home repair card). Server render and first paint: `false` (hidden). */
export function useCanScanInApp(): boolean {
  return useSyncExternalStore(subscribePointer, canScanInApp, () => false);
}

// ---- decoder: BarcodeDetector where the browser has it (Android Chrome), jsQR otherwise (iOS Safari) ----

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = {
  new (opts: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
};

/** Reads one frame of a playing `<video>` and returns the QR text in it, or `null` when none is found. */
export type QrDecoder = (video: HTMLVideoElement) => Promise<string | null>;

/**
 * Creates the decoder once per scan session (S16 `QrScanner`): call it about every 200 ms while the
 * camera plays and stop when it returns a value or the page unmounts. Pass the text to `looksLikeAssetQr`.
 */
export async function createQrDecoder(): Promise<QrDecoder> {
  const Detector = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (Detector) {
    try {
      if ((await Detector.getSupportedFormats()).includes("qr_code")) {
        const detector = new Detector({ formats: ["qr_code"] });
        return async (video) => {
          if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
          const found = await detector.detect(video);
          return found[0]?.rawValue ?? null;
        };
      }
    } catch {
      // fall back to jsQR
    }
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!ctx || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return null;
    // decode a scaled frame (long edge ≤ 640 px): fast enough on older phones, sharp enough for a 40 mm label
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

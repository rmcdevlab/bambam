import type { NextRequest } from "next/server";
import { endpoint, ok } from "@/server/platform/http";
import { resolveRequest } from "@/server/platform/service";
import { authConfig } from "@/server/platform/config";
import { ApiError } from "@/server/platform/errors";
import { invalid } from "@/server/platform/query";
import { AOK_HEADER } from "@/server/platform/aok";
import { getContact, saveContactPhone } from "@/server/car_booking/contact";

export const getContactController = endpoint(async request => {
  const { user } = await resolveRequest(request);
  return ok({ ...await getContact(user), canSavePhone: !request.headers.has(AOK_HEADER) });
});

async function contactBody(request: NextRequest) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") invalid({ body: "INVALID" });
  if (Number(request.headers.get("content-length")) > 4096) invalid({ body: "TOO_LARGE" });
  const reader = request.body?.getReader();
  if (!reader) invalid({ body: "REQUIRED" });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) invalid({ body: "TOO_LARGE" });
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  try { return JSON.parse(Buffer.concat(chunks).toString()) as unknown; }
  catch { invalid({ body: "INVALID" }); }
}

export const saveContactController = endpoint(async request => {
  const { user } = await resolveRequest(request);
  const origin = request.headers.get("origin");
  const sameOrigin = origin === new URL(authConfig().SSO_REDIRECT_URI).origin ||
    (process.env.APP_ENV === "development" && origin === new URL(request.url).origin);
  if (!sameOrigin ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError("forbidden", "FORBIDDEN", "Invalid contact write origin");
  }
  return ok(await saveContactPhone(user, await contactBody(request)));
});

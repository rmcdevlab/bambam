import "server-only";
import { authConfig } from "./config";
import { validateIDToken } from "./crypto";

async function providerJSON(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error" });
  if (response.status !== 200) throw new Error("Provider request failed");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty provider response");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 1024 * 1024) throw new Error("Provider response too large");
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString());
  if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("Invalid provider response");
  return value as Record<string, unknown>;
}

type SSOStep = "token_exchange" | "id_token_invalid" | "userinfo" | "sub_mismatch";
export async function verifySSOIdentity(idToken: string, accessToken: string, c = authConfig(), step: (value: SSOStep) => void = () => {}) {
  step("id_token_invalid");
  const { payload, missingIssuer } = await validateIDToken(idToken, c);
  step("userinfo");
  const info = await providerJSON(c.SSO_USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  step("sub_mismatch");
  if (info.sub !== payload.sub) throw new Error("Provider subject mismatch");
  return { payload, info, missingIssuer };
}

// Authorization codes are exchanged only by the callback server, using its own
// private environment. No BAMBAM production auth endpoint participates.
export async function exchangeSSO(code: string, verifier: string, c = authConfig(), step: (value: SSOStep) => void = () => {}) {
  step("token_exchange");
  const tokens = await providerJSON(c.SSO_TOKEN_URL, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: c.SSO_REDIRECT_URI,
      client_id: c.SSO_CLIENT_ID, client_secret: c.SSO_CLIENT_SECRET, code_verifier: verifier }),
  });
  if (typeof tokens.access_token !== "string" || !tokens.access_token || typeof tokens.id_token !== "string" || !tokens.id_token) {
    throw new Error("Missing provider tokens");
  }
  const identity = await verifySSOIdentity(tokens.id_token, tokens.access_token, c, step);
  const providerExpiry = typeof tokens.expires_in === "number" && tokens.expires_in > 0
    ? Date.now() + tokens.expires_in * 1000 : Infinity;
  return { ...identity, idToken: tokens.id_token, accessToken: tokens.access_token,
    expires: new Date(Math.min(identity.payload.exp! * 1000, providerExpiry, Date.now() + c.sessionTTL * 1000)) };
}

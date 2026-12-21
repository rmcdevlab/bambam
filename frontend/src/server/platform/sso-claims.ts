import "server-only";

/** Owner 2026-12-11: the SSO picture (OIDC `picture`) — an https URL or a small inline image; anything else is dropped. */
export function pictureClaim(value: string): string | null {
  if (!value) return null;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)) return value.length <= 200_000 ? value : null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && value.length <= 2048 ? url.toString() : null;
  } catch { return null; }
}

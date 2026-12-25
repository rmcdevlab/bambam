import "server-only";
import { z } from "zod";
import { isAok } from "@/lib/aok-mode";

export function duration(value: string): number {
  // Existing Go duration env values remain valid (including compound values).
  const units: Record<string, number> = { h: 3600, m: 60, s: 1, ms: .001, us: .000001, ns: .000000001 };
  const parts = [...value.matchAll(/(\d+(?:\.\d+)?)(ms|us|ns|h|m|s)/g)];
  if (value === "0") return 0;
  if (!parts.length || parts.map(p => p[0]).join("") !== value) throw new Error("Invalid duration");
  return parts.reduce((sum, p) => sum + Number(p[1]) * units[p[2]], 0);
}
/** Owner 2026-12-11: the sender name of every mail. */
export const MAIL_FROM_NAME = "BAMBAM";

const schema = z.object({
  APP_ENV: z.enum(["development", "uat", "production"]),
  DATABASE_URL: z.string().url(),
  AOK_SECRET_KEY_HASH: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  AOK_EMPLOYEE_CODE: z.string().min(1).optional(),
  APP_SESSION_SECRET: z.string().min(32),
  APP_SESSION_TTL: z.string().default("12h"),
  SSO_CLOCK_SKEW: z.string().default("60s"),
  SSO_ISSUER: z.literal("https://rmc-sso.cipcloud.net"),
  SSO_AUTHORIZE_URL: z.string().url(), SSO_TOKEN_URL: z.string().url(),
  SSO_USERINFO_URL: z.string().url(), SSO_END_SESSION_URL: z.string().url(),
  SSO_CLIENT_ID: z.literal("bam"), SSO_CLIENT_SECRET: z.string().min(1),
  SSO_REDIRECT_URI: z.string().url(), SSO_POST_LOGOUT_REDIRECT_URI: z.string().url(),
  SSO_SCOPE: z.string().default("openid profile email offline_access"),
  ROLE_SWITCHER_ENABLED: z.enum(["true", "false"]).default("false"),
  PHOTO_STORAGE_DIR: z.string().optional(),
  // repair CR-098: where new uploads go. local = PHOTO_STORAGE_DIR; cpacbox = CPAC BOX (needs CPACBOX_API_TOKEN). Photos
  // already stored keep being read from where their row says, whatever this is set to.
  FILE_STORAGE: z.enum(["local", "cpacbox"]).default("local"),
  CPACBOX_API_URL: z.string().url().default("https://box.cipcloud.net/api/v1"),
  CPACBOX_API_TOKEN: z.string().min(1).optional(),
  CPACBOX_FOLDER_ID: z.string().uuid().optional(),
  MAINTENANCE_SCHEDULER: z.enum(["interval", "external"]).default("interval"),
  MAINTENANCE_JOB_SECRET: z.string().min(32).optional(),
  // repair CR-094: key that signs asset QR labels (`BAM1.<code>.<sig>`). Unset → derived from APP_SESSION_SECRET (then
  // changing that secret makes every printed label unreadable). Changing it means reprinting every label.
  QR_SIGNING_SECRET: z.string().min(32).optional(),
  // repair CR-095: Bank of Thailand API token (portal.api.bot.or.th, product "Financial Institutions' Holidays"), sent
  // as the `Authorization` header by the weekly holiday import. Unset → no import (the calendar is edited by hand).
  BOT_TOKEN: z.string().min(1).optional(),
  BOT_HOLIDAYS_URL: z.string().url().default("https://gateway.api.bot.or.th/financial-institutions-holidays/"),
  // How often the in-process scheduler runs maintenance (auto-close, expired sessions, orphan photos). Nothing in it
  // needs minute precision; dev uses `1m` so a shortened auto-close window shows up quickly.
  MAINTENANCE_INTERVAL: z.string().default("10m"),
  // How long a resolved ticket waits for the reporter before maintenance closes it (repair BR, 72 h). Dev / UAT may
  // shorten it to test auto-close (e.g. `5m`); production always uses 72 h.
  REPAIR_AUTO_CLOSE_AFTER: z.string().default("72h"),
  SUPER_ADMIN_EMPLOYEE_CODES: z.string().default(""),
  // CR-063: automatic e-mail through the company SMTP relay. Without SMTP_HOST every message is still queued in
  // platform.email_outbox but nothing is sent; queued messages older than EMAIL_EXPIRE_AFTER are never sent.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().regex(/^\d{1,5}$/).default("587"),
  // "true" = TLS from the first byte (usually port 465); otherwise STARTTLS when the server offers it.
  SMTP_SECURE: z.enum(["true", "false"]).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  // Sender shown to people, e.g. `BAMBAM <bambam@example.co.th>`; required with SMTP_HOST.
  MAIL_FROM: z.string().optional(),
  // The same settings under Laravel-style names (as the shared server .env files use them); SMTP_* win when both are set.
  MAIL_MAILER: z.string().optional(),
  MAIL_HOST: z.string().optional(),
  MAIL_PORT: z.string().regex(/^\d{1,5}$/).optional(),
  MAIL_USERNAME: z.string().optional(),
  MAIL_PASSWORD: z.string().optional(),
  // ssl = TLS from the first byte; tls / starttls / empty = STARTTLS when the server offers it
  MAIL_ENCRYPTION: z.string().optional(),
  MAIL_FROM_ADDRESS: z.string().optional(),
  MAIL_FROM_NAME: z.string().optional(),
  EMAIL_SEND_INTERVAL: z.string().default("30s"),
  EMAIL_EXPIRE_AFTER: z.string().default("24h"),
  // CR-078: sent / failed / expired messages older than this are deleted by maintenance (90 days).
  EMAIL_RETENTION: z.string().default("2160h"),
  // Base URL of links in e-mails, incl. the base path. Owner 2026-12-01: mails always link to the production app.
  APP_PUBLIC_URL: z.string().url().default("https://rmc.cipcloud.net/bambam"),
});
// Local OIDC talks directly to the provider using private SSO configuration,
// independently of database/runtime configuration.
export function authConfig(source: Record<string, string | undefined> = process.env) {
  if (!isAok(source)) return parseConfig(source);
  const parsed = schema.pick({ APP_SESSION_SECRET: true, SSO_ISSUER: true,
    SSO_AUTHORIZE_URL: true, SSO_END_SESSION_URL: true, SSO_CLIENT_ID: true,
    SSO_REDIRECT_URI: true, SSO_POST_LOGOUT_REDIRECT_URI: true, SSO_SCOPE: true,
    SSO_TOKEN_URL: true, SSO_USERINFO_URL: true, SSO_CLIENT_SECRET: true,
    APP_SESSION_TTL: true, SSO_CLOCK_SKEW: true,
  }).safeParse(source);
  if (!parsed.success) throw new Error("Invalid AOK SSO configuration");
  const c = parsed.data;
  const callback = new URL(c.SSO_REDIRECT_URI), signedOut = new URL(c.SSO_POST_LOGOUT_REDIRECT_URI);
  if (![callback, signedOut].every(url => ["http:", "https:"].includes(url.protocol) && url.hostname === "localhost" &&
      !url.username && !url.password && !url.search && !url.hash) ||
      callback.origin !== signedOut.origin || callback.pathname !== "/api/auth/callback/rmc-sso" || signedOut.pathname !== "/signed-out") {
    throw new Error("AOK requires matching configured localhost SSO redirects");
  }
  if (c.APP_SESSION_SECRET === c.SSO_CLIENT_SECRET) throw new Error("Session and SSO secrets must differ");
  const sessionTTL = duration(c.APP_SESSION_TTL), clockSkew = duration(c.SSO_CLOCK_SKEW);
  if (sessionTTL <= 0 || clockSkew > 600) throw new Error("Invalid session TTL or clock skew");
  for (const key of ["SSO_AUTHORIZE_URL", "SSO_END_SESSION_URL", "SSO_TOKEN_URL", "SSO_USERINFO_URL"] as const) {
    if (new URL(c[key]).origin !== c.SSO_ISSUER) throw new Error("Invalid AOK SSO provider origin");
  }
  return { ...c, sessionTTL, clockSkew };
}

export function parseConfig(source: Record<string, string | undefined>) {
  if (isAok(source)) throw new Error("Database configuration is unavailable in API mode");
  const parsed = schema.safeParse(source);
  // Never include input values in configuration errors.
  if (!parsed.success) throw new Error(`Invalid server configuration: ${parsed.error.issues.map(i => i.path.join(".")).join(", ")}`);
  const c = parsed.data;
  if (c.APP_ENV !== "development" && !c.PHOTO_STORAGE_DIR) throw new Error("PHOTO_STORAGE_DIR is required outside development");
  if (c.FILE_STORAGE === "cpacbox" && !c.CPACBOX_API_TOKEN) throw new Error("CPACBOX_API_TOKEN is required with FILE_STORAGE=cpacbox");
  const sessionTTL = duration(c.APP_SESSION_TTL), clockSkew = duration(c.SSO_CLOCK_SKEW);
  const autoClose = duration(c.REPAIR_AUTO_CLOSE_AFTER);
  if (autoClose <= 0) throw new Error("Invalid REPAIR_AUTO_CLOSE_AFTER");
  const maintenanceInterval = duration(c.MAINTENANCE_INTERVAL);
  if (maintenanceInterval < 10 || maintenanceInterval > 24 * 3600) throw new Error("Invalid MAINTENANCE_INTERVAL");
  if (sessionTTL <= 0 || clockSkew > 600) throw new Error("Invalid session TTL or clock skew");
  if (c.APP_SESSION_SECRET === c.SSO_CLIENT_SECRET) throw new Error("Session and SSO secrets must differ");
  for (const key of ["SSO_AUTHORIZE_URL", "SSO_TOKEN_URL", "SSO_USERINFO_URL", "SSO_END_SESSION_URL"] as const) {
    if (new URL(c[key]).origin !== c.SSO_ISSUER) throw new Error(`Invalid provider origin: ${key}`);
  }
  // SMTP_* first, else the MAIL_* aliases (MAIL_MAILER other than smtp switches the aliases off).
  const aliases = !c.MAIL_MAILER || c.MAIL_MAILER.trim().toLowerCase() === "smtp";
  const smtpHost = c.SMTP_HOST?.trim() || (aliases ? c.MAIL_HOST?.trim() : undefined);
  const smtpPort = Number(c.SMTP_HOST?.trim() ? c.SMTP_PORT : c.MAIL_PORT ?? c.SMTP_PORT);
  const smtpUser = c.SMTP_USER || (aliases ? c.MAIL_USERNAME : undefined);
  const smtpPassword = c.SMTP_PASSWORD || (aliases ? c.MAIL_PASSWORD : undefined);
  const encryption = c.MAIL_ENCRYPTION?.trim().toLowerCase();
  const smtpSecure = c.SMTP_SECURE ? c.SMTP_SECURE === "true" : encryption ? encryption === "ssl" : smtpPort === 465;
  // Owner 2026-12-11: every mail is sent as "BAMBAM"; env gives only the address (a display name in MAIL_FROM or
  // MAIL_FROM_NAME is ignored).
  const rawFrom = c.MAIL_FROM?.trim(), fromAddress = (rawFrom ? rawFrom.match(/<([^<>]+)>\s*$/)?.[1] ?? rawFrom : c.MAIL_FROM_ADDRESS)?.trim();
  const mailFrom = fromAddress ? `"${MAIL_FROM_NAME}" <${fromAddress}>` : undefined;
  if (smtpHost && !mailFrom) throw new Error("MAIL_FROM (or MAIL_FROM_ADDRESS) is required with SMTP_HOST / MAIL_HOST");
  if (smtpHost && smtpUser && !smtpPassword) throw new Error("SMTP_PASSWORD is required with SMTP_USER");
  if (!(smtpPort >= 1 && smtpPort <= 65535)) throw new Error("Invalid SMTP_PORT");
  const emailSendInterval = duration(c.EMAIL_SEND_INTERVAL), emailExpire = duration(c.EMAIL_EXPIRE_AFTER), emailRetention = duration(c.EMAIL_RETENTION);
  if (emailSendInterval < 5 || emailSendInterval > 3600 || emailExpire < 60) throw new Error("Invalid EMAIL_SEND_INTERVAL or EMAIL_EXPIRE_AFTER");
  if (emailRetention < 3600) throw new Error("Invalid EMAIL_RETENTION");
  return { ...c, sessionTTL, clockSkew,
    email: smtpHost ? { host: smtpHost, port: smtpPort, secure: smtpSecure, user: smtpUser || undefined, password: smtpPassword || undefined, from: mailFrom! } : null,
    emailSendIntervalMs: Math.round(emailSendInterval * 1000), emailExpireMs: Math.round(emailExpire * 1000),
    emailRetentionMs: Math.round(emailRetention * 1000),
    publicUrl: c.APP_PUBLIC_URL.replace(/\/+$/, ""),
    roleSwitcher: c.APP_ENV !== "production" && c.ROLE_SWITCHER_ENABLED === "true",
    maintenanceIntervalMs: Math.round(maintenanceInterval * 1000),
    repairAutoCloseMs: c.APP_ENV === "production" ? 72 * 3600_000 : Math.round(autoClose * 1000),
    superAdmins: [...new Set(c.SUPER_ADMIN_EMPLOYEE_CODES.split(",").map(s => s.trim()).filter(Boolean))],
    environment: c.APP_ENV === "production" ? null : c.APP_ENV === "uat" ? "UAT" : "DEV",
  };
}
export const config = () => parseConfig(process.env);

import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { config } from "./config";
import { query, rows, type DB } from "./query";

// CR-063: transactional e-mail outbox. Modules queue messages with `queueEmails` inside the transaction of the change
// they report; `flushEmails` delivers them after the commit (`kickEmails`) and on an interval (`startMailer`).
// Logs carry counts and error codes only — never addresses, subjects or bodies (PDPA, PROJECT.md).

/** CR-072: `cc` — copy addresses on this one message (repair: per category, settings อีเมลแจ้งเตือน). */
export type OutgoingEmail = { toUserId: string | null; toEmail: string; recipientRole: string; subject: string; html: string; text: string; cc?: string[] };
export type EmailRef = { type: string; id: string; topic: string };

/**
 * Queues messages in the caller's transaction. A failure here never undoes the caller's change: the insert runs
 * behind a savepoint and is rolled back alone (the change is still saved, only its e-mail is lost and logged).
 */
export async function queueEmails(db: DB, ref: EmailRef, messages: OutgoingEmail[], now = new Date()) {
  if (!messages.length) return;
  await db.query("SAVEPOINT email_outbox");
  try {
    await query("platform.InsertEmails", {
      ref_type: ref.type, ref_id: ref.id, topic: ref.topic, now,
      messages: JSON.stringify(messages.map((m) => ({
        to_user_id: m.toUserId, to_email: m.toEmail, recipient_role: m.recipientRole, subject: m.subject, html_body: m.html, text_body: m.text, cc_emails: m.cc ?? [],
      }))),
    }, db);
    await db.query("RELEASE SAVEPOINT email_outbox");
  } catch {
    await db.query("ROLLBACK TO SAVEPOINT email_outbox");
    console.error(JSON.stringify({ event: "email_queue_failed", ref: ref.type, topic: ref.topic }));
  }
}

type MailState = { transport?: Transporter; key?: string; running?: boolean; again?: boolean; timer?: ReturnType<typeof setInterval> };
const globalMail = globalThis as typeof globalThis & { bambamMail?: MailState };
const state = (): MailState => (globalMail.bambamMail ??= {});

function transport(): Transporter | null {
  const c = config().email;
  if (!c) return null;
  const s = state(), key = JSON.stringify([c.host, c.port, c.secure, c.user, c.password]);
  if (!s.transport || s.key !== key) {
    s.transport = nodemailer.createTransport({
      host: c.host, port: c.port, secure: c.secure, auth: c.user ? { user: c.user, pass: c.password } : undefined,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000,
    });
    s.key = key;
  }
  return s.transport;
}

/** Minutes to wait after the n-th failed attempt; the 5th failure gives up (`failed`). */
const RETRY_MINUTES = [1, 5, 15, 60];
const MAX_ATTEMPTS = 5;
const BATCH = 20;
/** How long a claimed message is leased to this sender before another one may retry it. */
const LEASE_MS = 10 * 60_000;

/** A short, content-free reason for `last_error` (e.g. `EAUTH 535`, `ECONNECTION`). */
function errorCode(error: unknown): string {
  const e = error as { code?: unknown; responseCode?: unknown };
  return [typeof e?.code === "string" ? e.code : "ERROR", typeof e?.responseCode === "number" ? e.responseCode : ""].join(" ").trim().slice(0, 60);
}

/**
 * Inline images: HTML may reference `cid:<file>@bambam` for a PNG / JPEG / GIF in `public/email/` (the mascot, the
 * logo); each referenced file is attached once with that Content-ID, so it shows without loading anything remote.
 */
const IMAGE_DIR = path.join(process.cwd(), "public", "email");
function inlineImages(html: string) {
  const files = new Set([...html.matchAll(/cid:([a-z0-9][a-z0-9._-]*\.(?:png|jpe?g|gif))@bambam/gi)].map((m) => m[1]));
  return [...files].map((file) => ({ file, at: path.join(IMAGE_DIR, file) })).filter((f) => existsSync(f.at))
    .map((f) => ({ filename: f.file, path: f.at, cid: `${f.file}@bambam`, contentDisposition: "inline" as const }));
}

export type FlushResult = { sent: number; failed: number; expired: number } | { skipped: "not_configured" | "busy" };

/** Sends every due message. One run at a time per process; leased rows mean several app instances never double-send. */
export async function flushEmails(): Promise<FlushResult> {
  const c = config(), t = transport();
  if (!t || !c.email) return { skipped: "not_configured" };
  const s = state();
  if (s.running) { s.again = true; return { skipped: "busy" }; }
  s.running = true;
  let sent = 0, failed = 0, expired = 0;
  try {
    do {
      s.again = false;
      const notBefore = new Date(Date.now() - c.emailExpireMs);
      expired += (await query("platform.ExpireStaleEmails", { now: new Date(), not_before: notBefore })).rowCount ?? 0;
      for (;;) {
        const batch = await rows("platform.ClaimDueEmails", { now: new Date(), lease_until: new Date(Date.now() + LEASE_MS), not_before: notBefore, max_rows: BATCH });
        for (const m of batch) {
          try {
            const cc = Array.isArray(m.cc_emails) && m.cc_emails.length ? m.cc_emails : undefined; // CR-072
            await t.sendMail({ from: c.email.from, to: m.to_email, cc, subject: m.subject, html: m.html_body, text: m.text_body, attachments: inlineImages(m.html_body) });
            await query("platform.MarkEmailSent", { id: m.id, now: new Date() });
            sent++;
          } catch (error) {
            const attempts = Number(m.attempts), gaveUp = attempts >= MAX_ATTEMPTS;
            const wait = RETRY_MINUTES[Math.min(attempts, RETRY_MINUTES.length) - 1] * 60_000;
            await query("platform.MarkEmailRetry", { id: m.id, now: new Date(), status: gaveUp ? "failed" : "pending", next_attempt_at: new Date(Date.now() + wait), last_error: errorCode(error) });
            failed++;
          }
        }
        if (batch.length < BATCH) break;
      }
    } while (s.again);
  } finally { s.running = false; }
  if (sent || failed || expired) console.info(JSON.stringify({ event: "email_flush", sent, failed, expired }));
  return { sent, failed, expired };
}

/** Fire-and-forget delivery right after a commit, so people get the mail within seconds. */
export function kickEmails() {
  if (!config().email) return;
  void flushEmails().catch(() => console.error(JSON.stringify({ event: "email_flush_failed" })));
}

/** Retries and anything a kick missed (e.g. another instance committed) — every EMAIL_SEND_INTERVAL. */
export function startMailer() {
  const s = state();
  if (s.timer || !config().email) return;
  s.timer = setInterval(kickEmails, config().emailSendIntervalMs);
  s.timer.unref();
  kickEmails();
}

/** Maintenance: queued messages nobody could send in time (e.g. SMTP not configured yet) are never sent later. */
/** CR-078: deletes finished messages older than EMAIL_RETENTION (90 days); returns how many. */
export async function deleteOldEmails(db?: DB) {
  return (await query("platform.DeleteOldEmails", { before: new Date(Date.now() - config().emailRetentionMs) }, db)).rowCount ?? 0;
}
export async function expireStaleEmails(db?: DB) {
  return (await query("platform.ExpireStaleEmails", { now: new Date(), not_before: new Date(Date.now() - config().emailExpireMs) }, db)).rowCount ?? 0;
}

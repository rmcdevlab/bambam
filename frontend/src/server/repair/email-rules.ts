import "server-only";
import { transaction } from "../platform/db";
import { rows, query, invalid, type DB, type Row } from "../platform/query";
import { audit, actor, version } from "../platform/audit";
import type { User } from "../platform/service";
import {
  EMAIL_GROUP_SPEC, EMAIL_GROUPS, EMAIL_RELATIONSHIPS, OPTION_CELLS, RELATIONSHIP_TEXT, defaultEmailRules,
  type EmailGroup, type EmailRelationship, type EmailRulesState, type NoOwnerFallback,
} from "@/lib/repair-email-rules";
import { sendBackEnabled } from "./options";
import { sampleEmail } from "./email-samples";

// repair CR-067: the e-mail rules (settings ตั้งค่างานซ่อม → อีเมลแจ้งเตือน), stored in platform.app_settings under
// `repair.email_rules` as `{ cells: { "<group>.<relationship>": bool }, noOwnerFallback }`. No row = today's behaviour.
// Only `option` cells are stored; locked / not-allowed cells live in code (`lib/repair-email-rules.ts`), so a bad
// value in the database can never switch off a mail someone has to act on. Read in the transaction of each action
// (`notify.ts`); changed through the settings controller (`settings.repair_options.manage` checked there), audited as
// `update` on `repair_option`.

const KEY = "repair.email_rules";
const FALLBACKS: NoOwnerFallback[] = ["all_admins", "none"];

function parse(value: unknown): EmailRulesState {
  const out = defaultEmailRules(), v = (value ?? {}) as { cells?: Record<string, unknown>; noOwnerFallback?: unknown };
  for (const k of OPTION_CELLS) if (typeof v.cells?.[k] === "boolean") out.cells[k] = v.cells[k] as boolean;
  if (FALLBACKS.includes(v.noOwnerFallback as NoOwnerFallback)) out.noOwnerFallback = v.noOwnerFallback as NoOwnerFallback;
  return out;
}

/** The rules every e-mail is filtered by. */
export async function emailRules(db?: DB): Promise<EmailRulesState> {
  return parse((await rows("platform.GetAppSetting", { key: KEY }, db))[0]?.value);
}

/** settings #62 GET /settings/email-rules */
export async function get(db?: DB) {
  const r = (await rows("platform.GetAppSetting", { key: KEY }, db))[0];
  return { ...parse(r?.value), sendBackEnabled: await sendBackEnabled(db), updatedAt: r?.updated_at ?? null, updatedBy: r ? actor(r) : null };
}

const cellLabel = (k: string) => {
  const [g, r] = k.split(".") as [EmailGroup, EmailRelationship];
  return `${EMAIL_GROUP_SPEC[g].label} · ${RELATIONSHIP_TEXT[r].label}`;
};
const fallbackLabel = (f: NoOwnerFallback) => (f === "all_admins" ? "ส่งถึง Admin ทุกคน" : "ไม่ต้องส่ง");

/** settings #63 PUT /settings/email-rules `{ cells, noOwnerFallback, updatedAt }` — cells may be partial; only option cells. */
export async function save(u: User, b: Row) {
  const cells = b.cells, errors: Record<string, string> = {};
  if (cells == null || typeof cells !== "object" || Array.isArray(cells)) errors.cells = cells == null ? "REQUIRED" : "INVALID";
  else for (const [k, v] of Object.entries(cells)) {
    if (!OPTION_CELLS.includes(k)) errors[`cells.${k}`] = "NOT_CONFIGURABLE";
    else if (typeof v !== "boolean") errors[`cells.${k}`] = "INVALID";
  }
  if (!FALLBACKS.includes(b.noOwnerFallback)) errors.noOwnerFallback = b.noOwnerFallback == null ? "REQUIRED" : "INVALID";
  if (Object.keys(errors).length) invalid(errors);
  await transaction(async (db) => {
    const old = (await rows("platform.LockAppSetting", { key: KEY }, db))[0];
    if (old) version(old, b);
    const before = parse(old?.value), after: EmailRulesState = { cells: { ...before.cells, ...(cells as Record<string, boolean>) }, noOwnerFallback: b.noOwnerFallback };
    const changes = OPTION_CELLS.filter((k) => before.cells[k] !== after.cells[k])
      .map((k) => ({ field: cellLabel(k), before: before.cells[k] ? "ส่ง" : "ไม่ส่ง", after: after.cells[k] ? "ส่ง" : "ไม่ส่ง" }));
    if (before.noOwnerFallback !== after.noOwnerFallback)
      changes.push({ field: "หมวดที่ไม่มี Admin ผู้ดูแล", before: fallbackLabel(before.noOwnerFallback), after: fallbackLabel(after.noOwnerFallback) });
    if (!changes.length) return;
    await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify(after), actor_id: u.id }, db);
    await audit(db, u, "update", "repair_option", KEY, "อีเมลแจ้งเตือน", changes);
  });
  return get();
}

/** settings #64 GET /settings/email-rules/preview?group=&relationship= — a sample of that mail, rendered like the real one. */
export async function preview(url: URL) {
  const group = url.searchParams.get("group") as EmailGroup, relationship = url.searchParams.get("relationship") as EmailRelationship;
  const errors: Record<string, string> = {};
  if (!EMAIL_GROUPS.includes(group)) errors.group = group ? "INVALID" : "REQUIRED";
  if (!EMAIL_RELATIONSHIPS.includes(relationship)) errors.relationship = relationship ? "INVALID" : "REQUIRED";
  else if (!errors.group && EMAIL_GROUP_SPEC[group].cells[relationship].kind === "na") errors.relationship = "NOT_SENT";
  if (Object.keys(errors).length) invalid(errors);
  const rules = await emailRules();
  const m = sampleEmail(group, relationship, rules.noOwnerFallback);
  return { subject: m.subject, html: m.html };
}

import "server-only";
import { transaction } from "../platform/db";
import { rows, query, invalid, type DB, type Row } from "../platform/query";
import { audit, actor, version } from "../platform/audit";
import type { User } from "../platform/service";

// repair CR-072 (3): copy (CC) addresses per category — settings อีเมลแจ้งเตือน → สำเนาอีเมล (CC) ตามหมวดงาน. Stored in
// platform.app_settings under `repair.email_cc` as `{ byCategory: { "<category id>": ["a@x", …] }, slaByCategory: … }`;
// no row = no CC. Any address may be added (people outside BAMBAM too). Each ticket action that sends mail puts the
// `byCategory` list on one of its messages (notify.ts); transfer mails (Admin to Admin) never carry them.
// CR-084 (owner 2026-12-10): the SLA reminder from T + 1 (sla.ts) uses its own list, `slaByCategory` (migration
// 20261210000001 started it as a copy of `byCategory`). Changed through the settings controller
// (`settings.repair_options.manage` checked there), audited as `update` on `repair_option`.

const KEY = "repair.email_cc";
/** Per category, per list. */
export const MAX_CC = 10;
const EMAIL = /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@,;<>()"']+$/;

/** `ticket` = every ticket mail of the category (CR-072) · `sla` = the SLA reminder from T + 1 (CR-084). */
export type CcList = "ticket" | "sla";
type Lists = Record<string, string[]>;
type Stored = Record<CcList, Lists>;
const FIELD: Record<CcList, "byCategory" | "slaByCategory"> = { ticket: "byCategory", sla: "slaByCategory" };
const LABEL: Record<CcList, string> = { ticket: "CC", sla: "CC เกินกำหนด SLA" };

function lists(value: unknown): Lists {
  const out: Lists = {};
  for (const [id, list] of Object.entries((value ?? {}) as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const emails = list.filter((e): e is string => typeof e === "string" && EMAIL.test(e));
    if (emails.length) out[id] = emails;
  }
  return out;
}
function parse(value: unknown): Stored {
  const v = (value ?? {}) as Record<string, unknown>;
  return { ticket: lists(v.byCategory), sla: lists(v.slaByCategory) };
}

/** The CC addresses of a category for one kind of mail (empty when none). */
export async function ccFor(db: DB, categoryId: string, list: CcList = "ticket"): Promise<string[]> {
  return parse((await rows("platform.GetAppSetting", { key: KEY }, db))[0]?.value)[list][categoryId] ?? [];
}

/** settings #65 GET /settings/email-cc — the active categories (by order) with both CC lists; closed ones are not shown (owner 2026-12-08). */
export async function get(db?: DB) {
  const [r] = await rows("platform.GetAppSetting", { key: KEY }, db), stored = parse(r?.value);
  const categories = await rows("repair.AdminListCategories", {}, db);
  return {
    categories: categories.filter((c) => c.is_active)
      .map((c) => ({ id: c.id as string, name: c.name as string, icon: c.icon as string, isActive: true,
        emails: stored.ticket[c.id] ?? [], slaEmails: stored.sla[c.id] ?? [] })),
    updatedAt: r?.updated_at ?? null, updatedBy: r ? actor(r) : null,
  };
}

/**
 * settings #66 PUT /settings/email-cc `{ byCategory?: { id: string[] }, slaByCategory?: { id: string[] }, updatedAt }` —
 * at least one map; the categories sent are replaced in that list, everything else is kept.
 */
export async function save(u: User, b: Row) {
  const errors: Record<string, string> = {}, clean: Stored = { ticket: {}, sla: {} };
  const names = new Map((await rows("repair.AdminListCategories", {})).map((c) => [c.id as string, c.name as string]));
  if (b.byCategory == null && b.slaByCategory == null) errors.byCategory = "REQUIRED";
  for (const list of ["ticket", "sla"] as const) {
    const field = FIELD[list], by = b[field];
    if (by == null) continue;
    if (typeof by !== "object" || Array.isArray(by)) { errors[field] = "INVALID"; continue; }
    for (const [id, raw] of Object.entries(by as Record<string, unknown>)) {
      const key = `${field}.${id}`;
      if (!names.has(id)) { errors[key] = "CATEGORY_NOT_FOUND"; continue; }
      if (!Array.isArray(raw)) { errors[key] = "INVALID"; continue; }
      const seen = new Set<string>(), emails: string[] = [];
      for (const item of raw) {
        const e = typeof item === "string" ? item.trim() : "";
        if (!EMAIL.test(e) || e.length > 320) { errors[key] = "INVALID_EMAIL"; break; }
        if (!seen.has(e.toLowerCase())) { seen.add(e.toLowerCase()); emails.push(e); }
      }
      if (emails.length > MAX_CC) errors[key] = "MAX_ITEMS";
      clean[list][id] = emails;
    }
  }
  if (Object.keys(errors).length) invalid(errors);
  await transaction(async (db) => {
    const old = (await rows("platform.LockAppSetting", { key: KEY }, db))[0];
    if (old) version(old, b);
    const before = parse(old?.value), after: Stored = { ticket: { ...before.ticket, ...clean.ticket }, sla: { ...before.sla, ...clean.sla } };
    const changes: { field: string; before: string; after: string }[] = [];
    for (const list of ["ticket", "sla"] as const) {
      for (const id of Object.keys(after[list])) if (!after[list][id].length) delete after[list][id];
      for (const id of names.keys()) {
        const was = (before[list][id] ?? []).join(", "), now = (after[list][id] ?? []).join(", ");
        if (was !== now) changes.push({ field: `${LABEL[list]} · ${names.get(id)}`, before: was || "—", after: now || "—" });
      }
    }
    if (!changes.length) return;
    await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify({ byCategory: after.ticket, slaByCategory: after.sla }), actor_id: u.id }, db);
    await audit(db, u, "update", "repair_option", KEY, "สำเนาอีเมล (CC) ตามหมวดงาน", changes);
  });
  return get();
}

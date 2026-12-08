import "server-only";
import { transaction } from "../platform/db";
import { rows, query, invalid, type DB, type Row } from "../platform/query";
import { audit, actor, version } from "../platform/audit";
import type { User } from "../platform/service";

// repair CR-072 (3): copy (CC) addresses per category — settings อีเมลแจ้งเตือน → สำเนาอีเมล (CC) ตามหมวดงาน. Stored in
// platform.app_settings under `repair.email_cc` as `{ byCategory: { "<category id>": ["a@x", …] } }`; no row = no CC.
// Any address may be added (people outside BAMBAM too). Each ticket action that sends mail puts them on one of its
// messages (notify.ts); transfer mails (Admin to Admin) never carry them. Changed through the settings controller
// (`settings.repair_options.manage` checked there), audited as `update` on `repair_option`.

const KEY = "repair.email_cc";
/** Per category. */
export const MAX_CC = 10;
const EMAIL = /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@,;<>()"']+$/;

type Stored = Record<string, string[]>;

function parse(value: unknown): Stored {
  const out: Stored = {}, by = ((value ?? {}) as { byCategory?: Record<string, unknown> }).byCategory ?? {};
  for (const [id, list] of Object.entries(by)) {
    if (!Array.isArray(list)) continue;
    const emails = list.filter((e): e is string => typeof e === "string" && EMAIL.test(e));
    if (emails.length) out[id] = emails;
  }
  return out;
}

/** The CC addresses of a category (empty when none). */
export async function ccFor(db: DB, categoryId: string): Promise<string[]> {
  return parse((await rows("platform.GetAppSetting", { key: KEY }, db))[0]?.value)[categoryId] ?? [];
}

/** settings #65 GET /settings/email-cc — the active categories (by order) with their CC lists; closed ones are not shown (owner 2026-12-08). */
export async function get(db?: DB) {
  const [r] = await rows("platform.GetAppSetting", { key: KEY }, db), stored = parse(r?.value);
  const categories = await rows("repair.AdminListCategories", {}, db);
  return {
    categories: categories.filter((c) => c.is_active)
      .map((c) => ({ id: c.id as string, name: c.name as string, icon: c.icon as string, isActive: true, emails: stored[c.id] ?? [] })),
    updatedAt: r?.updated_at ?? null, updatedBy: r ? actor(r) : null,
  };
}

/** settings #66 PUT /settings/email-cc `{ byCategory: { id: string[] }, updatedAt }` — the categories sent are replaced, others kept. */
export async function save(u: User, b: Row) {
  const by = b.byCategory, errors: Record<string, string> = {}, clean: Stored = {};
  if (by == null || typeof by !== "object" || Array.isArray(by)) errors.byCategory = by == null ? "REQUIRED" : "INVALID";
  const names = new Map((await rows("repair.AdminListCategories", {})).map((c) => [c.id as string, c.name as string]));
  if (!errors.byCategory) for (const [id, list] of Object.entries(by as Record<string, unknown>)) {
    if (!names.has(id)) { errors[`byCategory.${id}`] = "CATEGORY_NOT_FOUND"; continue; }
    if (!Array.isArray(list)) { errors[`byCategory.${id}`] = "INVALID"; continue; }
    const seen = new Set<string>(), emails: string[] = [];
    for (const raw of list) {
      const e = typeof raw === "string" ? raw.trim() : "";
      if (!EMAIL.test(e) || e.length > 320) { errors[`byCategory.${id}`] = "INVALID_EMAIL"; break; }
      if (!seen.has(e.toLowerCase())) { seen.add(e.toLowerCase()); emails.push(e); }
    }
    if (emails.length > MAX_CC) errors[`byCategory.${id}`] = "MAX_ITEMS";
    clean[id] = emails;
  }
  if (Object.keys(errors).length) invalid(errors);
  await transaction(async (db) => {
    const old = (await rows("platform.LockAppSetting", { key: KEY }, db))[0];
    if (old) version(old, b);
    const before = parse(old?.value), after: Stored = { ...before, ...clean };
    for (const id of Object.keys(after)) if (!after[id].length) delete after[id];
    const changes = [...names.keys()].filter((id) => (before[id] ?? []).join(",") !== (after[id] ?? []).join(","))
      .map((id) => ({ field: `CC · ${names.get(id)}`, before: (before[id] ?? []).join(", ") || "—", after: (after[id] ?? []).join(", ") || "—" }));
    if (!changes.length) return;
    await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify({ byCategory: after }), actor_id: u.id }, db);
    await audit(db, u, "update", "repair_option", KEY, "สำเนาอีเมล (CC) ตามหมวดงาน", changes);
  });
  return get();
}

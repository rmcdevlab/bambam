import "server-only";
import { transaction } from "../platform/db";
import { config } from "../platform/config";
import { one, rows, query, ids, fail, type DB, type Row } from "../platform/query";
import { audit } from "../platform/audit";
import { queueEmails, kickEmails, type OutgoingEmail } from "../platform/mailer";
import type { User } from "../platform/service";
import { renderCategoryAdminEmail } from "./email-template";
import { emailRules } from "./email-rules";

// CR-065 (settings BR-F27-3 / BR-F27-4): the Admins who look after a category (settings S22, #58 / #59). Saving mails
// every Admin who was added or removed (not the person who saved, not people without an address), audited as
// `category_admins_change` (BR-F30-4). Called by the settings controller (`settings.categories.manage` checked there).

const person = (r: Row) => ({ id: r.id as string, name: r.name as string, department: (r.department ?? null) as string | null });

/** Admins per category for `Category` (#32): `{ [categoryId]: PersonRef[] }`. */
export async function adminsByCategory(db?: DB) {
  const links = await rows("repair.ListCategoryAdminLinks", {}, db), out: Record<string, ReturnType<typeof person>[]> = {};
  for (const l of links) (out[l.category_id] ??= []).push(person({ id: l.user_id, name: l.name, department: l.department }));
  return out;
}

/** #58 */
export async function get(categoryId: string, db?: DB) {
  await one("repair.AdminLockCategory", { id: categoryId }, db, "CATEGORY_NOT_FOUND");
  const [people, links] = await Promise.all([rows("repair.ListAdmins", {}, db), rows("repair.ListCategoryAdminLinks", {}, db)]);
  return {
    admins: links.filter((l) => l.category_id === categoryId).map((l) => person({ id: l.user_id, name: l.name, department: l.department })),
    candidates: people.map((p) => ({ ...person(p), categoryCount: links.filter((l) => l.user_id === p.id).length })),
  };
}

const thaiDay = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const thaiTime = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** #59: replace the category's Admins. */
export async function save(u: User, categoryId: string, b: Row) {
  const wanted = ids(b.userIds, "userIds", 0, 50);
  await transaction(async (db) => {
    const cat = await one("repair.AdminLockCategory", { id: categoryId }, db, "CATEGORY_NOT_FOUND");
    const admins = await rows("repair.ListAdmins", {}, db), isAdmin = (id: string) => admins.some((a) => a.id === id);
    if (wanted.some((id) => !isAdmin(id))) fail("ADMIN_INVALID");
    const stored = (await rows("repair.LockCategoryAdmins", { category_id: categoryId }, db)).map((r) => r.user_id as string);
    // Rows of people who are no longer Admins are invisible on S22; dropping them is not a change anyone hears about.
    const before = stored.filter(isAdmin), added = wanted.filter((id) => !before.includes(id)), removed = before.filter((id) => !wanted.includes(id));
    await query("repair.DeleteCategoryAdmins", { category_id: categoryId, keep_ids: wanted }, db);
    await query("repair.InsertCategoryAdmins", { category_id: categoryId, user_ids: wanted }, db);
    if (!added.length && !removed.length) return;
    const name = (id: string) => admins.find((a) => a.id === id)?.name as string;
    await audit(db, u, "category_admins_change", "category", categoryId, cat.name, [{ field: "admins", added: added.map(name), removed: removed.map(name) }]);
    await mailChange(db, u, categoryId, cat.name, added, removed, wanted.map(name));
  });
  kickEmails();
  return get(categoryId);
}

async function mailChange(db: DB, u: User, categoryId: string, category: string, added: string[], removed: string[], now: string[]) {
  const targets = [...added.map((id) => ({ id, change: "added" as const })), ...removed.map((id) => ({ id, change: "removed" as const }))].filter((t) => t.id !== u.id);
  if (!targets.length) return;
  const people = await rows("repair.PeopleEmails", { ids: targets.map((t) => t.id) }, db);
  const by = (await one("repair.UserEmail", { id: u.id }, db)).name as string, at = new Date();
  const link = `${config().publicUrl}/repair/admin/queue?category=${categoryId}`, { noOwnerFallback } = await emailRules(db);
  const messages: OutgoingEmail[] = targets.flatMap((t) => {
    const p = people.find((x) => x.id === t.id), email = String(p?.email ?? "").trim();
    if (!p || !email) return [];
    const m = renderCategoryAdminEmail({ change: t.change, category, by, at: `${thaiDay.format(at)} ${thaiTime.format(at)} น.`, admins: now, link, noOwnerFallback });
    return [{ toUserId: t.id, toEmail: email, recipientRole: "category_admin", subject: m.subject, html: m.html, text: m.text }];
  });
  await queueEmails(db, { type: "repair.category", id: categoryId, topic: "category_admins_changed" }, messages);
}

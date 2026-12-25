import "server-only";
import { randomUUID } from "node:crypto";
import { transaction } from "../platform/db";
import { one, rows, query, uuid, text, fail, type DB, type Row } from "../platform/query";
import { requirePermission as permit } from "../platform/permissions";
import type { User } from "../platform/service";
import { kickEmails } from "../platform/mailer";
import { event, mail, getTicket, can } from "./service";

// CR-065 (F32): โยกงาน. An Admin moves an open ticket to another Admin with a reason; it waits until the receiver
// accepts (→ owner Admin) or declines with a reason; the sender may cancel while it waits; closing cancels it.
// Transfers are staff-only and mail only the two Admins involved (notify.ts). Every Admin still sees and acts on
// every ticket (BR-F32-5). CR-068: "Admin" = whoever holds `repair.ticket.transfer` (repair.admins view).

export const TRANSFER = "repair.ticket.transfer";
const personRef = async (id: string, db: DB) => {
  const p = await one("repair.UserEmail", { id }, db);
  return { id, name: p.name as string, department: (p.department ?? null) as string | null };
};

/** #39: Admins a ticket can be moved to (not the caller, not the ticket's owner Admin), with the categories they look after. */
export async function admins(u: User, url: URL) {
  // CR-099: `scope=all` = every Admin (S11 filter ผู้รับผิดชอบ, from the แดชบอร์ด), for whoever sees every ticket.
  if (url.searchParams.get("scope") === "all") {
    permit(u.permissions, "repair.ticket.view_all");
    return (await rows("repair.ListAdmins")).map((p) => ({ id: p.id, name: p.name, department: p.department ?? null, categories: [] }));
  }
  permit(u.permissions, TRANSFER);
  const ticketId = url.searchParams.get("ticketId") ? uuid(url.searchParams.get("ticketId"), "ticketId") : null;
  const [people, links] = await Promise.all([rows("repair.ListAdmins"), rows("repair.ListCategoryAdminLinks")]);
  const owner = ticketId ? (await rows("repair.TicketAdminOwners", { ticket_id: ticketId })).find((r) => r.kind === "owner")?.id : null;
  return people.filter((p) => p.id !== u.id && p.id !== owner).map((p) => ({
    id: p.id, name: p.name, department: p.department ?? null,
    categories: links.filter((l) => l.user_id === p.id).map((l) => ({ id: l.category_id, name: l.category_name })),
  }));
}

/**
 * CR-084: the Admin ผู้ดูแล of a ticket as the mail sees it — the owner Admin, else the category's Admins (the
 * every-Admin fallback is left out: nobody in particular looked after it).
 */
export async function responsibleAdmins(id: string, db: DB) {
  const owners = await rows("repair.TicketAdminOwners", { ticket_id: id }, db);
  const owner = owners.find((r) => r.kind === "owner");
  return owner ? [owner] : owners.filter((r) => r.kind === "category");
}

/** #40–#43, #43a. `op` = request (no 4th segment) · accept · decline · cancel · take (CR-084). */
export async function act(id: string, op: string, u: User, b: Row) {
  if (!["request", "accept", "decline", "cancel", "take"].includes(op)) fail("NOT_FOUND", "not_found");
  if (op === "request" || op === "take") permit(u.permissions, TRANSFER);
  await transaction(async (db) => {
    const t = await one("repair.LockTicket", { id }, db, "TICKET_NOT_FOUND"), now = new Date();
    if (t.status === "closed") fail("TICKET_CLOSED", "conflict");
    // CR-079: an open team job is not moved (no technician / Admin owner works it yet).
    if ((op === "request" || op === "take") && t.status === "team_working") fail("INVALID_STATE", "conflict");
    const pending = (await rows("repair.LockPendingTransfer", { ticket_id: id }, db))[0];
    if (op === "take") {
      // CR-084: โยกงานมาที่ตัวเอง — no one has to accept; the caller is the Admin ผู้ดูแล at once. A waiting move must be
      // settled first (accept it, or the sender cancels it), so nobody is left answering a move that no longer applies.
      const note = text(b?.reason, "reason", 500);
      if (pending) fail("TRANSFER_PENDING", "conflict");
      if (!(await one("repair.IsAdmin", { id: u.id }, db)).is_admin) fail("TRANSFER_TARGET_INVALID");
      const before = await responsibleAdmins(id, db);
      if (before.length === 1 && before[0].id === u.id) fail("ALREADY_ADMIN_OWNER", "conflict");
      await query("repair.SetTicketOwnerAdmin", { id, owner_admin_id: u.id }, db);
      const from = before.filter((p) => p.id !== u.id).map((p) => ({ id: p.id as string, name: p.name as string, department: (p.department ?? null) as string | null }));
      await event(db, id, u, "transfer_taken", note || null, { from, to: await personRef(u.id, db) }, [], null, now);
    } else if (op === "request") {
      const toId = uuid(b.toUserId, "toUserId"), reason = text(b.reason, "reason", 500, true);
      if (pending) fail("TRANSFER_PENDING", "conflict");
      const owner = (await rows("repair.TicketAdminOwners", { ticket_id: id }, db)).find((r) => r.kind === "owner")?.id;
      if (toId === u.id || toId === owner || !(await one("repair.IsAdmin", { id: toId }, db)).is_admin) fail("TRANSFER_TARGET_INVALID");
      const transferId = randomUUID();
      await query("repair.InsertTransfer", { id: transferId, ticket_id: id, from_id: u.id, to_id: toId, reason, now }, db);
      await event(db, id, u, "transfer_requested", reason, { transferId, from: await personRef(u.id, db), to: await personRef(toId, db) }, [], null, now);
    } else {
      if (!pending) fail("TRANSFER_NOT_PENDING", "conflict");
      if (op === "cancel") {
        if (pending.from_id !== u.id) fail("NOT_TRANSFER_SENDER", "forbidden");
        await query("repair.DecideTransfer", { id: pending.id, status: "cancelled", decided_note: null, now }, db);
        await event(db, id, u, "transfer_cancelled", null, { transferId: pending.id, to: await personRef(pending.to_id, db) }, [], null, now);
      } else {
        if (pending.to_id !== u.id) fail("NOT_TRANSFER_TARGET", "forbidden");
        if (op === "accept") {
          if (!can(u, TRANSFER) || !(await one("repair.IsAdmin", { id: u.id }, db)).is_admin) fail("TRANSFER_TARGET_INVALID");
          await query("repair.DecideTransfer", { id: pending.id, status: "accepted", decided_note: null, now }, db);
          await query("repair.SetTicketOwnerAdmin", { id, owner_admin_id: u.id }, db);
          await event(db, id, u, "transfer_accepted", null, { transferId: pending.id, from: await personRef(pending.from_id, db), to: await personRef(u.id, db) }, [], null, now);
        } else {
          const reason = text(b.reason, "reason", 500, true);
          await query("repair.DecideTransfer", { id: pending.id, status: "declined", decided_note: reason, now }, db);
          await event(db, id, u, "transfer_declined", reason, { transferId: pending.id, from: await personRef(pending.from_id, db), to: await personRef(u.id, db) }, [], null, now);
        }
      }
    }
    await mail(db, id, u);
  });
  kickEmails();
  return getTicket(id, u);
}

/**
 * BR-F08B-2: a ticket closed in any way (Admin close, rating, auto-close) cancels its pending move — a timeline line
 * without an actor and no e-mail. Call inside the closing transaction.
 */
export async function cancelOnClose(db: DB, ticketIds: string[], now = new Date()) {
  if (!ticketIds.length) return;
  const cancelled = await rows("repair.CancelPendingTransfers", { ticket_ids: ticketIds, now }, db);
  for (const c of cancelled) {
    await query("repair.InsertTicketEvent", { id: randomUUID(), ticket_id: c.ticket_id, type: "transfer_cancelled", actor_id: null, note: null,
      data: JSON.stringify({ transferId: c.id, to: await personRef(c.to_id, db), auto: true }), created_at: new Date(now.getTime() + 1) }, db);
  }
}

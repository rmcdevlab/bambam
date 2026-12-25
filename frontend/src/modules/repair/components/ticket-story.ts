import { can, PERM } from "@/lib/platform/permissions";
import type { Me } from "@/lib/platform/types";
import type { PersonRef, Photo, Video, Priority, RepairerSnapshot, TicketDetail, TimelineEvent, WorkBy } from "../types";
import { CLOSED_LABELS, dateTime, dayLabel, PRIORITY_LABELS, RATING_LABELS } from "./ticket-presentation";

// S07 (CR-009 / D-060) reads the ticket as stages — แจ้งงาน · รับเรื่อง · กำลังดำเนินการ · (ส่งกลับให้แก้) · เสร็จ ·
// ประเมินความพึงพอใจ — with the smaller events (follower added, date moved with its reason, send backs, an earlier
// resolve) nested under the stage they belong to. `history` lists every event (dialog + print report).
// CR-059: progress updates (technician / Admin, message + photos) nest under the work stage they were posted in —
// กำลังดำเนินการ, or ส่งกลับให้แก้ during a rework — as `kind: "progress"` items (CR-065: no longer repeated in the band).
// CR-064: `repairer_changed` (เปลี่ยนผู้ซ่อม, incl. naming the repairer of a จัดหาผ่าน CPO job) nests the same way; names
// show to staff only. A date change saved together with a new repairer shows as the date change alone, or not at all.
// CR-065: โยกงาน events (staff only — the API leaves them out for everyone else) nest under the stage they happened in.

/** CR-072 (4): started (repairer chosen) without an expected date — "ยังไม่สามารถระบุวันที่ได้". */
export function isUndated(ticket: Pick<TicketDetail, "status" | "workBy" | "expectedDoneOn">): boolean {
  return ticket.status === "in_progress" && !!ticket.workBy && !ticket.expectedDoneOn;
}

/** CR-072 (4): the reason given when the job was started without a date (latest such assessment). */
export function undatedReason(ticket: Pick<TicketDetail, "timeline">): string {
  return ticket.timeline.find((e) => (e.type === "assessed" || e.type === "assessment_changed") && !e.data.expectedDoneOn && e.data.undatedReason)?.data.undatedReason ?? "";
}

/** Who is looking: drives the wording ("คุณ" vs "ผู้แจ้ง") and the next-action card. */
export type StoryViewer = "reporter" | "follower" | "technician" | "staff";

export function storyViewer(ticket: Pick<TicketDetail, "viewerRelation">, me: Pick<Me, "permissions">): StoryViewer {
  if (ticket.viewerRelation === "reporter") return "reporter";
  if (ticket.viewerRelation === "subscriber") return "follower";
  if (can(me, PERM.ticketWork)) return "technician";
  return "staff";
}

export type StoryItem = {
  id: string; at: string; title: string; detail: string; warn?: boolean; photos?: Photo[];
  /** CR-099: the clip sent with this step. */
  video?: Video | null;
  /** CR-059: a progress update — `detail` is the message, `by` who posted it ("คุณ" for the viewer). */
  kind?: "progress"; by?: string;
};
export type Stage = { key: string; state: "done" | "now" | "later"; title: string; time?: string; desc: string; sub: StoryItem[]; photos?: Photo[]; video?: Video | null };

export type Story = {
  stages: Stage[];
  /** Every event, oldest first. */
  history: StoryItem[];
  /** Sent back and the technician has not set a new date since. */
  awaitingReaccept: boolean;
  /** Latest send-back reason. */
  sendBackReason: string | null;
  /** The last date change while the work is still going on. */
  dateChange: { from: string; to: string; reason?: string } | null;
};

const workByLabel = (w?: WorkBy | null) => (w === "contractor" ? "ช่างภายนอก" : w === "in_house" ? "ช่างของบริษัท" : w === "cpo" ? "จัดหาผ่าน CPO" : "");

/** CR-064: "ช่างภายนอก (ร้าน…)" for staff, "ช่างภายนอก" for the reporter / followers. */
function repairerLabel(r: RepairerSnapshot | undefined, names: boolean) {
  if (!r) return "—";
  const name = names ? r.contractor?.name ?? r.assignee?.name : undefined;
  return name ? `${workByLabel(r.workBy)} (${name})` : workByLabel(r.workBy) || "—";
}

const TRANSFERS: TimelineEvent["type"][] = ["transfer_requested", "transfer_accepted", "transfer_declined", "transfer_cancelled", "transfer_taken"];
const admin = (p: unknown) => (p && typeof p === "object" && "name" in p ? (p as PersonRef).name : undefined);

export function ticketStory(ticket: TicketDetail, viewer: StoryViewer, meId: string): Story {
  // Priority is staff-side (CR-011): its events never reach the reporter or a follower, on screen or in print.
  const general = viewer === "reporter" || viewer === "follower";
  // CR-066: transfers are Admin-only — the server already leaves them out for everyone else; never show them to a reporter / follower.
  const events = ticket.timeline.filter((e) => !(general && (e.type === "priority_changed" || TRANSFERS.includes(e.type)))).sort((a, b) => a.at.localeCompare(b.at));
  const you = viewer === "reporter" ? "คุณ" : "ผู้แจ้ง";
  const reporterName = viewer === "reporter" ? "คุณ" : ticket.reporter.name;

  // Walk the events once: label each, remember the dates and the last send back.
  let lastDate: string | undefined;
  let afterSendBack = false;
  let dateChange: Story["dateChange"] = null;
  let sendBackReason: string | null = null;
  const items = new Map<string, StoryItem>();
  const reaccepts = new Set<string>();
  for (const e of events) {
    const actor = e.actor?.name ?? "";
    let title = "";
    let detail = "";
    let warn = false;
    switch (e.type) {
      case "created":
        title = "แจ้งงาน"; detail = `${ticket.reporter.name} · แนบรูป ${ticket.photos.length} รูป${ticket.video ? " · แนบคลิป" : ""}`; break;
      case "subscribed":
        title = e.actor?.id === meId ? "คุณติดตามงานนี้" : `${actor} ติดตามงานนี้`;
        detail = [e.note, e.photos.length ? `แนบรูปเพิ่ม ${e.photos.length} รูป` : "", e.video ? "แนบคลิป" : ""].filter(Boolean).join(" · ") || "แจ้งเรื่องเดียวกัน";
        break;
      case "assessed":
        title = "เริ่มดำเนินการ";
        detail = [actor, e.data.expectedDoneOn ? `คาดว่าจะเสร็จ ${dayLabel(e.data.expectedDoneOn)}` : `ยังไม่สามารถระบุวันที่เสร็จได้${e.data.undatedReason ? ` (${e.data.undatedReason})` : ""}`,
          workByLabel(e.data.workBy)].filter(Boolean).join(" · ");
        lastDate = e.data.expectedDoneOn ?? lastDate;
        break;
      case "assessment_changed": {
        const to = e.data.expectedDoneOn;
        const reason = e.data.reason;
        if (to && !lastDate && !afterSendBack) {
          // CR-072: the date of a job started without one.
          title = "ระบุวันที่คาดว่าจะเสร็จ";
          detail = [`คาดว่าจะเสร็จ ${dayLabel(to)}`, reason].filter(Boolean).join(" · ");
        } else if (afterSendBack) {
          title = "ช่างรับแก้ไข"; reaccepts.add(e.id);
          detail = [to && `กำหนดวันเสร็จใหม่เป็น ${dayLabel(to)}`, reason].filter(Boolean).join(" · ");
        } else if (to && lastDate && to !== lastDate) {
          title = "เลื่อนวันเสร็จ"; warn = true;
          detail = [`จาก ${dayLabel(lastDate)} เป็น ${dayLabel(to)}`, reason].filter(Boolean).join(" · ");
          dateChange = { from: lastDate, to, reason };
        } else if (e.data.repairerChanged) {
          // CR-064: the repairer_changed event right after it tells the story.
          lastDate = to ?? lastDate;
          continue;
        } else {
          title = "เปลี่ยนผู้ซ่อม";
          detail = [workByLabel(e.data.workBy), reason].filter(Boolean).join(" · ");
        }
        afterSendBack = false;
        lastDate = to ?? lastDate;
        break;
      }
      case "resolved":
        title = "ช่างแจ้งว่าซ่อมเสร็จ";
        detail = [e.note, e.photos.length ? `แนบรูป ${e.photos.length} รูป` : "", e.video ? "แนบคลิป" : ""].filter(Boolean).join(" · ");
        dateChange = null;
        break;
      case "sent_back":
        title = `${you}ส่งกลับให้แก้`; warn = true; detail = e.note ? `“${e.note}”` : "";
        afterSendBack = true; sendBackReason = e.note; dateChange = null;
        break;
      case "confirmed":
        title = `${you}ประเมินความพึงพอใจและปิดงาน`;
        detail = [e.data.rating && `${e.data.rating}/5 · ${RATING_LABELS[e.data.rating]}`, ticket.ratingComment].filter(Boolean).join(" · ");
        break;
      case "auto_closed":
        title = "ระบบปิดงานอัตโนมัติ"; detail = "ไม่ได้ประเมินความพึงพอใจภายใน 3 วัน"; break;
      case "team_handled":
        title = "ทีมดำเนินการเอง"; detail = e.note ?? ""; break;
      case "handed_over":
        title = "ส่งต่อให้ช่าง"; detail = e.note ?? ""; break;
      case "admin_closed":
        title = "Admin ปิดงาน"; detail = e.note ?? ""; break;
      case "priority_changed":
        title = "ปรับความเร่งด่วน";
        detail = e.data.from && e.data.to ? `จาก ${PRIORITY_LABELS[e.data.from as Priority]} เป็น ${PRIORITY_LABELS[e.data.to as Priority]}` : "";
        break;
      case "repairer_changed": {
        const from = e.data.fromRepairer, to = e.data.toRepairer;
        title = from?.workBy === "cpo" ? "ระบุผู้ซ่อม" : "เปลี่ยนผู้ซ่อม";
        detail = !general || from?.workBy !== to?.workBy
          ? [`จาก ${repairerLabel(from, !general)} เป็น ${repairerLabel(to, !general)}`, actor, e.note].filter(Boolean).join(" · ")
          : [to?.workBy === "contractor" ? "เปลี่ยนร้านช่างภายนอก" : "เปลี่ยนช่างผู้รับผิดชอบ", actor, e.note].filter(Boolean).join(" · ");
        break;
      }
      // CR-065 (F32)
      case "transfer_requested":
        title = "โยกงาน"; detail = [`จาก ${admin(e.data.from) ?? actor} ให้ ${admin(e.data.to) ?? "—"}`, e.note && `เหตุผล: ${e.note}`].filter(Boolean).join(" · "); break;
      case "transfer_accepted":
        title = "รับงาน"; detail = `${admin(e.data.to) ?? actor} เป็น Admin ผู้ดูแลงาน`; break;
      case "transfer_declined":
        title = "ไม่รับงาน"; detail = [actor, e.note && `เหตุผล: ${e.note}`].filter(Boolean).join(" · "); break;
      case "transfer_cancelled":
        title = "ยกเลิกการโยกงาน"; detail = e.data.auto ? "ยกเลิกเพราะปิดงานแล้ว" : [actor, admin(e.data.to) && `ที่โยกให้ ${admin(e.data.to)}`].filter(Boolean).join(" · "); break;
      case "transfer_taken": { // CR-084
        const from = (Array.isArray(e.data.from) ? e.data.from : []).map(admin).filter(Boolean).join(", ");
        title = "รับงานมาดูแลเอง"; detail = [`${admin(e.data.to) ?? actor} เป็น Admin ผู้ดูแลงาน`, from && `แทน ${from}`, e.note && `หมายเหตุ: ${e.note}`].filter(Boolean).join(" · "); break;
      }
      case "progress_updated":
        items.set(e.id, { id: e.id, at: e.at, title: "อัปเดตความคืบหน้า", detail: e.note ?? "", photos: e.photos, video: e.video, kind: "progress", by: e.actor?.id === meId ? "คุณ" : actor || "ช่าง" });
        continue;
    }
    items.set(e.id, { id: e.id, at: e.at, title, detail, warn, photos: e.photos, video: e.video });
  }
  /** Events that have an item (CR-064: a date save folded into a repairer change has none). */
  const list = (es: TimelineEvent[]) => es.flatMap((e) => items.get(e.id) ?? []);
  const of = (...types: TimelineEvent["type"][]) => events.filter((e) => types.includes(e.type));

  const resolves = of("resolved");
  const finalResolve = ticket.status === "resolved" || ticket.status === "closed" ? resolves.at(-1) : undefined;
  const firstAssess = of("assessed")[0];
  const sentBacks = of("sent_back");
  const awaitingReaccept = ticket.step === "reworking" && afterSendBack;
  const technician = ticket.technician?.name ?? "ช่าง";
  const expected = ticket.expectedDoneOn ? dayLabel(ticket.expectedDoneOn, true) : "ยังไม่ระบุวัน"; // CR-072: started without a date
  const closedNoRepair = ticket.status === "closed" && !finalResolve;
  const teamOrAdmin = of("admin_closed", "team_handled").at(-1);

  // CR-066: each transfer line sits under the main stage that was current when it happened — รับเรื่อง (before work
  // starts) · กำลังดำเนินการ · ส่งกลับให้แก้ · ประเมินความพึงพอใจ (after a repair was reported) — and the automatic cancel
  // at closing sits with the closing stage.
  type Phase = "received" | "work" | "rework" | "review" | "closing";
  const firstSentBack = sentBacks[0];
  const phaseOf = (e: TimelineEvent): Phase => {
    if (e.type === "transfer_cancelled" && e.data.auto) return "closing";
    if (!firstAssess || e.at < firstAssess.at) return "received";
    if (finalResolve && e.at >= finalResolve.at) return "review";
    if (firstSentBack && e.at >= firstSentBack.at) return "rework";
    return resolves.some((r) => r.at <= e.at) ? "review" : "work";
  };
  const transfersIn = (...phases: Phase[]) => list(of(...TRANSFERS).filter((e) => phases.includes(phaseOf(e))));
  const byTime = (a: StoryItem, b: StoryItem) => a.at.localeCompare(b.at);

  const stages: Stage[] = [{
    key: "created", state: "done", title: "แจ้งงาน", time: dateTime(ticket.createdAt),
    desc: `${reporterName} ส่งรายละเอียดและรูป ${ticket.photos.length} รูป`, sub: list(of("subscribed")),
  }];

  // CR-079: a team job opened to close later — the team works on it, then the lead closes it (what was done + after photos).
  if (ticket.step === "team_working") {
    stages.push({ key: "work", state: "now", title: "ทีมกำลังแก้ไข", time: dateTime(ticket.createdAt), desc: "หัวหน้าทีมเปิดเคสไว้ แก้เสร็จแล้วบันทึกสิ่งที่ทีมทำและแนบรูปหลังทำเพื่อปิดงาน", sub: transfersIn("received") });
    stages.push({ key: "review", state: "later", title: "ปิดงาน", desc: "สิ่งที่ทีมทำและรูปหลังทำ · งานนับเป็นผลงานของทีม", sub: [] });
    return { stages, history: list(events), awaitingReaccept: false, sendBackReason, dateChange: null };
  }

  // รับเรื่อง happens on send (D-060); the technician then sets the date (เริ่มดำเนินการ).
  stages.push(ticket.step === "awaiting_assessment"
    ? { key: "received", state: "now", title: "รับเคส", time: dateTime(ticket.createdAt), desc: viewer === "technician" ? ticket.blockedActions?.assess === "NOT_ADMIN_OWNER" ? "รอ Admin ผู้ดูแลกำหนดวันเสร็จและกดเริ่มดำเนินการ" /* CR-083 */ : "รอคุณกำหนดวันเสร็จและกดเริ่มดำเนินการ" : "รอช่างกำหนดวันที่คาดว่าจะเสร็จ", sub: [...list(of("team_handled", "handed_over")), ...transfersIn("received")].sort(byTime) }
    : { key: "received", state: "done", title: "รับเคส", time: dateTime(ticket.createdAt), desc: "", sub: transfersIn("received") }); // owner 2026-12-23: no caption once received

  // CR-096 (owner 2026-12-24): the date above the work stage = when the job was started (เริ่มดำเนินการ), also while it is
  // the current stage (รอประเมินงาน / รับเรื่อง/กำลังดำเนินการ) — before, only the finished stage showed it.
  const startedAt = firstAssess || ticket.assessedAt ? dateTime(firstAssess?.at ?? ticket.assessedAt!) : undefined;
  const workSub = [...list(of("assessment_changed", "priority_changed", "handed_over", "progress_updated", "repairer_changed").filter((e) => !reaccepts.has(e.id) && (!sentBacks.length || e.at < sentBacks[0].at))), ...transfersIn("work")].sort(byTime);
  if (ticket.step === "awaiting_assessment") {
    stages.push({ key: "work", state: "later", title: "รับเรื่อง/กำลังดำเนินการ", desc: "ช่างกำหนดวันเสร็จและผู้ดำเนินการซ่อม แล้วเริ่มซ่อม", sub: [] });
  } else if (ticket.step === "awaiting_date") {
    // CR-081: started without a date — รอประเมินงาน until the technician sets one, then กำลังดำเนินการ.
    const why = undatedReason(ticket);
    stages.push({ key: "work", state: "now", title: "รอประเมินงาน", time: startedAt, desc: ["ยังไม่ระบุวันที่คาดว่าจะเสร็จ", why && `เหตุผล: ${why}`, ticket.technician?.name].filter(Boolean).join(" · "), sub: workSub });
  } else if (ticket.step === "in_repair") {
    stages.push({ key: "work", state: "now", title: "รับเรื่อง/กำลังดำเนินการ", time: startedAt, desc: [`คาดว่าจะเสร็จ ${expected}`, ticket.technician?.name].filter(Boolean).join(" · "), sub: workSub });
  } else if (firstAssess || ticket.assessedAt) {
    stages.push({
      key: "work", state: "done", title: "รับเรื่อง/กำลังดำเนินการ", time: dateTime(firstAssess?.at ?? ticket.assessedAt!),
      desc: [firstAssess?.actor?.name ?? technician, firstAssess?.data.expectedDoneOn ? `คาดว่าจะเสร็จ ${dayLabel(firstAssess.data.expectedDoneOn)}` : firstAssess && "เริ่มโดยยังไม่ระบุวันเสร็จ", workByLabel(firstAssess?.data.workBy ?? ticket.workBy)].filter(Boolean).join(" · "),
      sub: workSub,
    });
  } else if (closedNoRepair) {
    stages.push({ key: "work", state: "done", title: ticket.closedReason ? CLOSED_LABELS[ticket.closedReason] : "ปิดงานแล้ว", time: teamOrAdmin ? dateTime(teamOrAdmin.at) : undefined, desc: teamOrAdmin?.note ?? "", sub: transfersIn("closing"), photos: teamOrAdmin?.photos, video: teamOrAdmin?.video });
  }

  // ส่งกลับให้แก้ appears only after a send back (CR-009).
  if (sentBacks.length) {
    const sub = list(events.filter((e) => e.at >= sentBacks[0].at && (e.type === "sent_back" || reaccepts.has(e.id) || (e.type === "resolved" && e !== finalResolve) || e.type === "assessment_changed" || e.type === "progress_updated" || e.type === "repairer_changed"))).concat(transfersIn("rework")).sort(byTime);
    stages.push(ticket.step === "reworking"
      ? { key: "rework", state: "now", title: "ส่งกลับให้แก้", time: dateTime(sentBacks.at(-1)!.at), desc: awaitingReaccept ? "รอช่างกำหนดวันเสร็จใหม่" : `ช่างกำลังแก้ไข คาดว่าจะเสร็จ ${expected}`, sub }
      : { key: "rework", state: "done", title: "ส่งกลับให้แก้", time: dateTime(sentBacks.at(-1)!.at), desc: `${you}ส่งกลับ ${sentBacks.length} ครั้ง · ช่างแก้ไขแล้ว`, sub });
  }

  if (finalResolve) {
    stages.push({ key: "done", state: "done", title: "เสร็จ", time: dateTime(finalResolve.at), desc: `${finalResolve.actor?.name ?? technician} แนบรูปหลังซ่อม`, sub: [] });
  } else if (!closedNoRepair) {
    stages.push({ key: "done", state: "later", title: "เสร็จ", desc: `ช่างแนบรูปหลังซ่อมให้${you}ดู`, sub: [] });
  }

  if (ticket.status === "closed") {
    const closing = of("confirmed", "auto_closed", "admin_closed", "team_handled").at(-1);
    const desc = ticket.closedReason === "confirmed" && ticket.rating
      ? `${you}ให้ ${ticket.rating} ดาว · ${RATING_LABELS[ticket.rating]}`
      : ticket.closedReason === "auto_closed" ? "ไม่ได้ประเมินภายใน 3 วัน ระบบจึงปิดงานให้" : ticket.closedReason ? CLOSED_LABELS[ticket.closedReason] : "";
    stages.push({ key: "review", state: "done", title: ticket.closedReason === "team_handled" ? "ปิดงานแล้ว" : ticket.closedReason === "auto_closed" ? "ปิดงานอัตโนมัติ" : "ประเมินความพึงพอใจ", time: closing ? dateTime(closing.at) : ticket.closedAt ? dateTime(ticket.closedAt) : undefined, desc, sub: closedNoRepair ? [] : transfersIn("review", "closing") });
  } else if (ticket.step === "awaiting_rating") {
    stages.push({
      key: "review", state: "now", title: viewer === "reporter" ? "รอคุณประเมินความพึงพอใจ" : "รอผู้แจ้งประเมินความพึงพอใจ",
      desc: ticket.autoCloseAt ? `ปิดเองอัตโนมัติ ${dateTime(ticket.autoCloseAt)} ถ้าไม่ได้ตอบ` : "ดูผลซ่อม แล้วประเมินหรือส่งกลับให้แก้", sub: transfersIn("review"),
    });
  } else {
    stages.push({ key: "review", state: "later", title: "ประเมินความพึงพอใจ", desc: `${you}ดูผลแล้วให้ 1–5 ดาว งานจึงปิด`, sub: [] });
  }

  return {
    stages,
    history: list(events),
    awaitingReaccept,
    sendBackReason,
    dateChange: ticket.step === "in_repair" || ticket.step === "reworking" ? dateChange : null,
  };
}

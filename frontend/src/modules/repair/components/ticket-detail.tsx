"use client";

/* eslint-disable @next/next/no-img-element -- Authenticated API paths and mock data URLs require plain images (HANDOFF). */
import { BackButton } from "@/components/shared/back-button";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Tabs } from "radix-ui";
import {
  ArrowLeftRight, CalendarClock, Camera, Check, CheckCheck, ChevronDown, ChevronRight, CircleCheck, CircleX, ClipboardList, Clock, Copy, FileDown, FileText, FolderCheck, Hourglass,
  Image as ImageIcon, List, MapPin, Megaphone, MessageSquarePlus, PackageSearch, Plus, Receipt, RotateCcw, Star, UserCog, UserRound, UsersRound, Wrench, X, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PriorityBadge } from "@/components/shared/priority-indicator";
import { useCurrentUser } from "@/components/shared/me-provider";
import { can, PERM, seesRepairQueue } from "@/lib/platform/permissions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Mascot } from "@/components/shared/mascot";
import { cn } from "@/lib/utils";
import { GENERIC_ERROR } from "../errors";
import type { OwnerAdmin, Photo, TicketDetail, TicketStep, Video } from "../types";
import { ClipPlayer } from "./video-picker";
import { CategoryTile } from "./category-icon";
import { PhotoLightbox } from "./photo-gallery";
import { HandoverButton, useTicketActions } from "./ticket-actions";
import { TransferMenu, TransferStrip, useTransferActions } from "./ticket-transfer";
import { getTicket } from "../api";
import { ticketReturnHref } from "./ticket-navigation";
import { categoryName, costText, dateTime, dayLabel, ownerAdminText, placeLine, PRIORITY_LABELS, RATING_LABELS, shortDate, STEP, stepLabel, ticketTitle, timeOf, workByText } from "./ticket-presentation";
import { isUndated, storyViewer, ticketStory, undatedReason, type Stage, type Story, type StoryItem, type StoryViewer } from "./ticket-story";
import { TicketReport } from "./ticket-report";
import { TicketRoomPlan } from "./ticket-room-plan";
import { TicketFailure, TicketSkeleton } from "./ticket-ui";
import { usePriorityReason } from "./use-priority-reason";
import { useTicket } from "./use-ticket";

// S07 ติดตามงานซ่อม (CR-011, CR-012): breadcrumb + back / print, the heading (number, status, what, when it was
// reported), then what happens now (the reporter's rating card, or the next-action card with the actions from
// `allowedActions`), the job facts (where, category, symptoms, date, reporter / fixer), the repair evidence (what
// the technician did, before / after photos, the report) and the blue vertical timeline on the right. Priority,
// contractor and other staff-side facts show for technician / staff only; ticket-story drops staff-only events.
// CR-059: technician / Admin post progress updates (band button + dashed button at the current stage); every viewer
// reads them as cards in the timeline (CR-065: no longer repeated in the band).
// CR-065 (F32, Admin only): `โยกงาน` beside `ปิดงาน`; a waiting move shows as a strip above the band (receiver:
// รับงาน / ไม่รับ, sender: ยกเลิกการโยก); staff see `Admin ผู้ดูแล` in the info tab and the moves in the timeline.

const STEP_ICON: Record<TicketStep, LucideIcon> = {
  team_working: UsersRound, awaiting_assessment: Clock, awaiting_date: CalendarClock, in_repair: Wrench, reworking: RotateCcw, awaiting_rating: Star, closed: FolderCheck,
};

export function TicketDetailScreen({ id }: { id: string }) {
  const me = useCurrentUser();
  const staff = seesRepairQueue(me);
  // CR-066: whoever works tickets goes back to งานทั้งหมด (S09 งานซ่อม is gone)
  const [backHref] = useState(() => ticketReturnHref(id, staff ? "/repair/admin/queue" : "/repair/my"));
  const { ticket, loading, error, reload, replace } = useTicket(id);
  const listLabel = backHref.startsWith("/repair/admin/queue") ? "งานทั้งหมด" : "ติดตามงานซ่อม";
  // CR-019: one container as wide as the navbar (the shell is max-w-7xl); CR-039: prints the report, not this card.
  return <div className="w-full px-4 pt-4 pb-8 lg:px-0 lg:pt-1 print:p-0">
    {loading ? <TicketSkeleton /> : error ? <TicketFailure error={error} onRetry={reload} />
      : ticket && <TicketBody ticket={ticket} onChanged={replace} back={{ href: backHref, label: listLabel }} />}
  </div>;
}

type Tab = "info" | "result";

function TicketBody({ ticket, onChanged, back }: { ticket: TicketDetail; onChanged: (t: TicketDetail) => void; back: { href: string; label: string } }) {
  const me = useCurrentUser();
  const viewer = storyViewer(ticket, me);
  const story = ticketStory(ticket, viewer, me.id);
  const actions = useTicketActions(ticket, onChanged, { awaitingReaccept: story.awaitingReaccept });
  const transfer = useTransferActions(ticket, onChanged, () => { getTicket(ticket.id).then(onChanged, () => undefined); }, me.id);
  // The reporter rates from the band (CR-012); everyone else reads what happens now.
  const review = viewer === "reporter" && ticket.step === "awaiting_rating" && actions.allowed.has("confirm");
  // Once there is a result to check, the result tab opens first (CR-019).
  const [tab, setTab] = useState<Tab>(() => ticket.step === "awaiting_rating" || (ticket.status === "closed" && ticket.result) ? "result" : "info");
  return <>
    <article aria-labelledby="ticket-title" className="overflow-hidden rounded-xl border bg-card shadow-card print:hidden">
      <Heading ticket={ticket} back={back} meId={me.id} />
      <div className="border-t">
        <TransferStrip ticket={ticket} actions={transfer} />
        {review ? <ReviewBand ticket={ticket} actions={actions} />
          : <NextAction ticket={ticket} viewer={viewer} story={story} meId={me.id} actions={actions} onTransfer={() => transfer.send()} onTake={() => transfer.take()} />}
      </div>
      <div className="grid border-t lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Tabs.Root value={tab} onValueChange={(v) => setTab(v as Tab)} className="min-w-0">
          <Tabs.List aria-label="รายละเอียดงาน" className="flex gap-1 border-b px-4 sm:px-7">
            {([["info", "ข้อมูลแจ้งซ่อม", FileText], ["result", "ผลการซ่อม", Wrench]] as const).map(([value, label, Icon]) => <Tabs.Trigger key={value} value={value}
              className="-mb-px flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary sm:px-3">
              <Icon className="size-4" aria-hidden />{label}
            </Tabs.Trigger>)}
          </Tabs.List>
          {/* Both panels stay mounted (CR-019) so photo selection survives a tab switch. */}
          <Tabs.Content value="info" forceMount className="outline-none data-[state=inactive]:hidden">
            <InfoTab ticket={ticket} viewer={viewer} story={story} />
          </Tabs.Content>
          <Tabs.Content value="result" forceMount className="outline-none data-[state=inactive]:hidden">
            <ResultTab ticket={ticket} viewer={viewer} story={story} />
          </Tabs.Content>
        </Tabs.Root>
        <Progress ticket={ticket} story={story} onUpdate={actions.allowed.has("update_progress") ? actions.updateProgress : undefined} />
      </div>
    </article>
    {/* CR-039: print / Save as PDF = the report template, not the screen. */}
    <TicketReport ticket={ticket} viewer={viewer} story={story} />
    {actions.dialogs}
    {transfer.dialogs}
  </>;
}

// ---- heading: back / print · number · status · what · when and by whom ----

function Heading({ ticket, back, meId }: { ticket: TicketDetail; back: { href: string; label: string }; meId: string }) {
  async function copy() {
    try { await navigator.clipboard.writeText(ticket.ticketNo); toast.success("คัดลอกเลขงานแล้ว"); }
    catch { toast.error(GENERIC_ERROR); }
  }
  return <header className="px-4 pt-3 pb-5 sm:px-7 sm:pb-6">
    <div className="flex items-center gap-2">
      <BackButton href={back.href} className="-ml-2.5 mr-auto" />
      <Button type="button" variant="outline" className="h-10 px-3" onClick={() => savePdf(ticket.ticketNo)}><FileDown aria-hidden />บันทึก PDF</Button>
    </div>
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="flex items-center text-[13.5px] font-medium tracking-wide text-muted-foreground">{ticket.ticketNo}
        <button type="button" onClick={copy} aria-label="คัดลอกเลขงาน" className="grid size-10 place-items-center rounded-sm outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><Copy className="size-4" aria-hidden /></button>
      </span>
      <StatusBadge ticket={ticket} />
      {/* CR-083: staff see who looks after the job right under the number (the info tab keeps the full fact). */}
      {ticket.ownerAdmin && <OwnerAdminChip owner={ticket.ownerAdmin} meId={meId} />}
    </div>
    <div className="mt-1 flex items-start gap-3.5">
      <CategoryTile icon={ticket.category?.icon} className="mt-1 size-12 rounded-xl" iconClassName="size-6" />
      <div className="min-w-0">
        <p className="text-[13px] leading-5 text-muted-foreground">{categoryName(ticket)}</p>
        <h1 id="ticket-title" className="text-2xl leading-9 font-semibold text-balance wrap-break-word sm:text-[28px] sm:leading-10">{ticketTitle(ticket)}</h1>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">แจ้งเมื่อ {shortDate(ticket.createdAt, true)} เวลา {timeOf(ticket.createdAt)} น. · โดย {ticket.reporter.name}</p>
      </div>
    </div>
  </header>;
}

/** CR-039: the browser's print dialog ("Save as PDF"); the document title becomes the suggested file name. */
function savePdf(ticketNo: string) {
  const title = document.title;
  document.title = `รายงานการดำเนินงาน ${ticketNo}`;
  window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}

function OwnerAdminChip({ owner, meId }: { owner: OwnerAdmin; meId: string }) {
  const { names } = ownerAdminText(owner, meId);
  return <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-[5px] bg-muted px-2 py-px text-[13px] leading-5">
    <UserCog className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="text-muted-foreground">Admin ผู้ดูแล</span>
    <span className={cn("truncate", owner.kind === "all" ? "text-muted-foreground" : "font-semibold")} title={names}>{names}</span>
  </span>;
}

function StatusBadge({ ticket }: { ticket: TicketDetail }) {
  const Icon = STEP_ICON[ticket.step];
  return <span className={cn("inline-flex items-center gap-1.5 rounded-[5px] px-2 py-px text-[13px] leading-5 font-semibold", STEP[ticket.step].color)}>
    <Icon className="size-3.5" aria-hidden />{stepLabel(ticket)}
  </span>;
}

function Sub({ children, inline }: { children: ReactNode; inline?: boolean }) {
  return <small className={cn("text-[13px] leading-5 font-normal text-muted-foreground", inline ? "ml-2" : "block")}>{children}</small>;
}

// ---- the reporter's review band (CR-012, CR-019; CR-035 primary mascot panel): a tapped star opens S08 with that draft score; nothing submits here ----

type Actions = ReturnType<typeof useTicketActions>;

function ReviewBand({ ticket, actions }: { ticket: TicketDetail; actions: Actions }) {
  const autoClose = ticket.autoCloseAt ? `${shortDate(ticket.autoCloseAt, true)} เวลา ${timeOf(ticket.autoCloseAt)} น.` : "";
  // Hovering / focusing star n fills stars 1…n, like the score it opens (owner, 2026-11-17).
  const [lit, setLit] = useState(0);
  return <section aria-labelledby="review-title" className="mascot-panel bg-primary px-4 pt-4 text-primary-foreground sm:px-7 sm:pt-5">
    <div className="grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="flex items-center gap-4">
        <Mascot pose="review" size={104} className="hidden shrink-0 sm:block" />
        <Mascot pose="review" size={76} className="shrink-0 sm:hidden" />
        <div className="min-w-0">
          <h2 id="review-title" className="text-lg leading-7 font-semibold">ซ่อมเสร็จแล้ว งานซ่อมเป็นอย่างไรบ้าง?</h2>
          <p className="text-[13px] leading-5 text-primary-foreground/88">ตรวจผลซ่อมด้านล่าง แล้วให้คะแนนความพึงพอใจ</p>
        </div>
      </div>
      <div className="flex flex-col items-center">
        <div role="group" aria-label="เลือกคะแนนเพื่อเปิดแบบประเมิน" className="flex gap-2 md:gap-1" onMouseLeave={() => setLit(0)}>
          {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => actions.confirm(n)} aria-label={`ประเมิน ${n} ดาว · ${RATING_LABELS[n]}`}
            onMouseEnter={() => setLit(n)} onFocus={() => setLit(n)} onBlur={() => setLit(0)}
            className={cn("grid size-12 place-items-center rounded-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary-foreground motion-reduce:transition-none md:size-11",
              n <= lit ? "text-primary-foreground" : "text-primary-foreground/75", n === lit && "bg-primary-foreground/12")}>
            <Star className={cn("size-7", n <= lit && "fill-primary-foreground")} strokeWidth={1.5} aria-hidden />
          </button>)}
        </div>
        <button type="button" onClick={() => actions.confirm(0)} className="inline-flex min-h-11 items-center gap-0.5 rounded-sm px-2 text-[13px] font-medium text-primary-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-foreground">
          ประเมินพร้อมความคิดเห็น<ChevronRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
    <div className="mt-2 flex flex-col gap-1 border-t border-primary-foreground/20 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="flex items-start gap-1.5 py-1.5 text-xs leading-5 text-primary-foreground/88"><Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {autoClose ? `ประเมินภายใน ${autoClose} ก่อนระบบปิดงานอัตโนมัติ` : actions.allowed.has("send_back") ? "ตรวจรูปหลังซ่อม แล้วประเมินหรือส่งกลับให้แก้" : "ตรวจรูปหลังซ่อม แล้วประเมินความพึงพอใจ"}</span>
      {/* CR-045: framed, so it reads as the second choice and not as a footnote. */}
      {actions.allowed.has("send_back") && <button type="button" onClick={actions.sendBack}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 self-start rounded-md border border-primary-foreground/70 px-3.5 text-[13px] font-semibold outline-none transition-colors hover:bg-primary-foreground/12 focus-visible:ring-2 focus-visible:ring-primary-foreground motion-reduce:transition-none max-sm:my-1 sm:self-auto">
        <RotateCcw className="size-3.5" aria-hidden />ยังไม่เรียบร้อย · ส่งกลับให้แก้</button>}
    </div>
  </section>;
}

// ---- next action (per viewer, actions from allowedActions) ----

function NextAction({ ticket, viewer: storyViewer, story, meId, actions, onTransfer, onTake }: { ticket: TicketDetail; viewer: StoryViewer; story: Story; meId: string; actions: Actions; onTransfer: () => void; onTake: () => void }) {
  // CR-072 (1): a reporter / follower who may also work on the job (Admin, Superadmin) gets the technician band while
  // the job is open (`assess` allowed) — otherwise เริ่มดำเนินการ never shows on a ticket they reported themselves.
  // From awaiting_rating on, `assess` is gone and the reporter band (ประเมินความพึงพอใจ) comes back.
  const viewer: StoryViewer = (storyViewer === "reporter" || storyViewer === "follower") && actions.allowed.has("assess") ? "technician" : storyViewer;
  const expected = ticket.expectedDoneOn ? dayLabel(ticket.expectedDoneOn, true) : "ยังไม่ระบุวัน";
  // CR-072 (4): started with "ยังไม่สามารถระบุวันที่ได้" — the reason the reporter sees.
  const undated = isUndated(ticket), noDate = undated ? undatedReason(ticket) : "";
  const autoClose = ticket.autoCloseAt ? `${shortDate(ticket.autoCloseAt, true)} เวลา ${timeOf(ticket.autoCloseAt)} น.` : "";
  const primary = (label: string, Icon: LucideIcon, onClick: () => void) => <Button key={label} type="button" onClick={onClick} className="h-11 max-sm:w-full"><Icon aria-hidden />{label}</Button>;
  const outline = (label: string, Icon: LucideIcon | null, onClick: () => void) => <Button key={label} type="button" variant="outline" onClick={onClick} className="h-11 max-sm:w-full">{Icon && <Icon aria-hidden />}{label}</Button>;
  const closedText = ticket.closedReason === "confirmed" && ticket.rating ? `${ticket.rating}/5 · ${RATING_LABELS[ticket.rating]}` : "";
  const moved = story.dateChange ? `เลื่อนจาก ${dayLabel(story.dateChange.from)} เป็น ${dayLabel(story.dateChange.to)}${story.dateChange.reason ? ` · เหตุผล: ${story.dateChange.reason}` : ""}` : "";

  let icon: LucideIcon = STEP_ICON[ticket.step];
  let title = "";
  let desc = "";
  let note = "";
  /** CR-045: the reporter's expected date, shown as a pill in the hero band. */
  let promise = "";
  const buttons: ReactNode[] = [];
  if (viewer === "technician") {
    // CR-034: an in-house job is owned by its assignee; older tickets fall back to the technician who holds it.
    const owner = ticket.workBy === "in_house" && ticket.assignee ? ticket.assignee : ticket.technician;
    const mine = owner?.id === meId;
    // CR-064: a CPO job has nobody named yet — ระบุผู้ซ่อม is the next step; otherwise เปลี่ยนผู้ซ่อม sits beside the date.
    const cpo = ticket.workBy === "cpo";
    // CR-083: another Admin looks after this job — the technician steps are theirs; say whose instead of "รอคุณ".
    const notMine = ticket.blockedActions.assess === "NOT_ADMIN_OWNER";
    const repairer = () => { if (actions.allowed.has("change_repairer")) buttons.push(cpo ? primary("ระบุผู้ซ่อม", UserCog, actions.changeRepairer) : outline("เปลี่ยนผู้ซ่อม", UserCog, actions.changeRepairer)); };
    switch (ticket.step) {
      case "team_working":
        title = "ทีมกำลังแก้ไขงานนี้เอง"; desc = "หัวหน้าทีมเปิดเคสไว้และจะปิดงานเอง งานนี้ไม่ต้องให้ช่างดำเนินการ เว้นแต่ทีมส่งต่อให้ช่าง";
        break;
      case "awaiting_assessment":
        icon = ClipboardList; title = notMine ? "งานใหม่ รอ Admin ผู้ดูแลเริ่มดำเนินการ" : "งานใหม่ รอคุณเริ่มดำเนินการ";
        desc = notMine ? `ความเร่งด่วน${PRIORITY_LABELS[ticket.priority]} · Admin ผู้ดูแลงานนี้จะกำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม`
          : `ความเร่งด่วน${PRIORITY_LABELS[ticket.priority]} · กำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม ผู้แจ้งจะเห็นวันที่ในหน้างานทันที`;
        if (actions.allowed.has("assess")) buttons.push(primary("เริ่มดำเนินการ", Check, actions.assess));
        break;
      case "awaiting_date": // CR-081 (the CR-072 undated start)
      case "in_repair":
        if (undated) {
          // CR-072 (4): started without a date — the next update must set one; nothing else until then.
          icon = CalendarClock; title = `รอประเมินงาน · ${mine ? "คุณยังไม่ได้ระบุวันที่คาดว่าจะเสร็จ" : `${owner?.name ?? "ช่าง"} ยังไม่ได้ระบุวันที่คาดว่าจะเสร็จ`}`;
          desc = `${noDate ? `เหตุผล: ${noDate} · ` : ""}ระบุวันที่คาดว่าจะเสร็จก่อน จึงอัปเดตความคืบหน้า เปลี่ยนผู้ซ่อม หรือบันทึกผลซ่อมได้`;
          if (actions.allowed.has("assess")) buttons.push(primary("ระบุวันที่คาดว่าจะเสร็จ", CalendarClock, actions.assess));
          break;
        }
        if (cpo) { icon = PackageSearch; title = `รอจัดหาผู้ซ่อมผ่าน CPO · คาดว่าจะเสร็จ ${expected}`; desc = "เมื่อ CPO ได้ผู้ซ่อมแล้ว กด ระบุผู้ซ่อม จึงบันทึกผลซ่อมได้"; }
        else {
          title = `${mine ? "คุณกำลังซ่อมงานนี้" : `${owner?.name ?? "ช่าง"} กำลังซ่อมงานนี้`} · คาดว่าจะเสร็จ ${expected}`;
          desc = "ซ่อมเสร็จแล้วถ่ายรูปหลังซ่อมและบันทึกผล แล้วงานจะรอผู้แจ้งตรวจรับ";
        }
        if (actions.allowed.has("assess")) buttons.push(outline("เลื่อนวันเสร็จ", CalendarClock, actions.assess));
        repairer();
        if (actions.allowed.has("resolve")) buttons.push(primary("บันทึกผลซ่อม", Camera, actions.resolve));
        break;
      case "reworking":
        title = "ผู้แจ้งส่งกลับให้แก้";
        desc = `${story.sendBackReason ? `“${story.sendBackReason}” · ` : ""}${story.awaitingReaccept ? "กำหนดวันเสร็จใหม่ แล้วกลับไปแก้" : `คาดว่าจะเสร็จ ${expected}`}`;
        if (story.awaitingReaccept) {
          if (actions.allowed.has("resolve")) buttons.push(outline("บันทึกผลอีกครั้ง", Camera, actions.resolve));
          if (actions.allowed.has("assess")) buttons.push(primary("กำหนดวันใหม่", CalendarClock, actions.assess));
        } else {
          if (actions.allowed.has("assess")) buttons.push(outline("เลื่อนวันเสร็จ", CalendarClock, actions.assess));
          repairer();
          if (actions.allowed.has("resolve")) buttons.push(primary("บันทึกผลอีกครั้ง", Camera, actions.resolve));
        }
        break;
      case "awaiting_rating":
        icon = Hourglass; title = "ส่งผลแล้ว รอผู้แจ้งประเมินความพึงพอใจ";
        desc = autoClose ? `ถ้าผู้แจ้งไม่ได้ตอบ ระบบจะปิดงานให้เองวันที่ ${autoClose}` : "ผู้แจ้งจะตรวจรูปหลังซ่อม แล้วประเมินหรือส่งกลับให้แก้";
        break;
      case "closed":
        title = "ปิดงานแล้ว"; desc = closedText ? `ผู้แจ้งประเมิน ${closedText}` : closedLine(ticket);
        break;
    }
    if (notMine && ticket.ownerAdmin) note = `งานนี้อยู่ในความดูแลของ ${ownerAdminText(ticket.ownerAdmin, meId).names} · เฉพาะ Admin ผู้ดูแลเท่านั้นที่เริ่มดำเนินการ เลื่อนวันเสร็จ เปลี่ยนผู้ซ่อม และบันทึกผลซ่อมได้`;
  } else if (viewer === "reporter") {
    switch (ticket.step) {
      case "team_working":
        // CR-079: the lead opened the team job to close later.
        title = "ทีมกำลังแก้ไขงานนี้";
        desc = actions.allowed.has("team_close") ? "แก้เสร็จแล้ว กด ปิดงานทีม บันทึกสิ่งที่ทีมทำและแนบรูปหลังทำ · ถ้าทีมแก้เองไม่ได้ ส่งต่อให้ช่างได้" : "หัวหน้าทีมจะปิดงานเมื่อแก้เสร็จ";
        break;
      case "awaiting_assessment":
        title = "รับเคสแล้ว รอช่างกำหนดวันเสร็จ"; desc = "ตอนนี้คุณยังไม่ต้องทำอะไร เมื่อช่างกำหนดวันที่คาดว่าจะเสร็จ วันที่จะแสดงที่หน้านี้"; break;
      case "awaiting_date": // CR-081
        title = "ช่างรับงานแล้ว · รอประเมินงาน"; desc = "ช่างกำลังประเมินงานก่อนกำหนดวันที่คาดว่าจะเสร็จ เมื่อกำหนดแล้ว วันที่จะแสดงที่หน้านี้";
        note = `ช่างยังไม่สามารถระบุวันที่เสร็จได้${noDate ? ` · เหตุผล: ${noDate}` : ""}`; break;
      case "in_repair":
        title = ticket.workBy === "cpo" ? "กำลังจัดหาผู้ซ่อมผ่าน CPO" : "ช่างรับเรื่อง/กำลังดำเนินการ"; promise = expected; desc = 'เมื่อซ่อมเสร็จ งานจะขึ้นใน "ติดตามงาน" ให้คุณประเมินความพึงพอใจ';
        note = undated ? `ช่างยังไม่สามารถระบุวันที่เสร็จได้${noDate ? ` · เหตุผล: ${noDate}` : ""}` : moved; break;
      case "reworking":
        title = story.awaitingReaccept ? "ส่งกลับให้แก้แล้ว" : "ช่างกำลังแก้ไขตามที่คุณส่งกลับ";
        desc = story.awaitingReaccept
          ? `${story.sendBackReason ? `เหตุผล: ${story.sendBackReason} · ` : ""}รอช่างกำหนดวันเสร็จใหม่ คุณยังไม่ต้องประเมินซ้ำ`
          : "ติดตามความคืบหน้าได้ที่หน้านี้";
        promise = story.awaitingReaccept ? "" : expected;
        note = story.awaitingReaccept ? "" : moved;
        break;
      case "awaiting_rating":
        title = "ซ่อมเสร็จแล้ว รอคุณตรวจงาน";
        desc = actions.allowed.has("send_back") ? "อ่านผลการซ่อมด้านล่าง แล้วประเมินความพึงพอใจ หากยังพบปัญหา ส่งกลับให้แก้ได้" : "อ่านผลการซ่อมด้านล่าง แล้วประเมินความพึงพอใจ"; // CR-066
        note = autoClose ? `ถ้าไม่ได้ตอบ ระบบจะปิดงานให้เองวันที่ ${autoClose}` : "";
        if (actions.allowed.has("confirm")) buttons.push(primary("ประเมินความพึงพอใจ", Star, () => actions.confirm(0)));
        if (actions.allowed.has("send_back")) buttons.push(outline("ส่งกลับให้แก้", RotateCcw, actions.sendBack));
        break;
      case "closed":
        title = "งานนี้ปิดเรียบร้อยแล้ว"; desc = closedText ? `คุณประเมิน ${closedText} · ขอบคุณที่ช่วยดูแลที่ทำงานให้น่าอยู่` : closedLine(ticket);
        break;
    }
  } else {
    // Follower, staff: what is happening; `close_any` closes from here (F08-B, below).
    const line: Record<TicketStep, string> = {
      team_working: "หัวหน้าทีมเปิดเคสไว้ ทีมกำลังแก้ไขเอง",
      awaiting_assessment: "รับเคสแล้ว รอช่างกำหนดวันเสร็จ",
      awaiting_date: "ช่างรับงานแล้ว รอประเมินงานก่อนกำหนดวันที่คาดว่าจะเสร็จ",
      in_repair: `${ticket.workBy === "cpo" ? "กำลังจัดหาผู้ซ่อมผ่าน CPO" : "ช่างรับเรื่อง/กำลังดำเนินการ"} คาดว่าจะเสร็จ ${expected}`,
      reworking: "ผู้แจ้งส่งกลับให้ช่างแก้ไข",
      awaiting_rating: "ซ่อมเสร็จแล้ว รอผู้แจ้งตรวจงาน",
      closed: closedText ? `ปิดงานแล้ว · ผู้แจ้งประเมิน ${closedText}` : `ปิดงานแล้ว · ${closedLine(ticket)}`,
    };
    if (viewer === "follower") {
      title = line[ticket.step]; desc = 'คุณติดตามงานนี้ ดูความคืบหน้าได้ที่หน้านี้และใน "ติดตามงาน" · ผู้แจ้งเป็นผู้ประเมินความพึงพอใจหรือส่งกลับให้แก้';
      note = ticket.step === "in_repair" || ticket.step === "awaiting_date" ? (undated ? `ช่างยังไม่สามารถระบุวันที่เสร็จได้${noDate ? ` · เหตุผล: ${noDate}` : ""}` : moved) : "";
    } else { title = stepLabel(ticket); desc = line[ticket.step]; }
  }

  // CR-059: post a progress update (technician / Admin, in repair or reworking) — before the step's own buttons.
  if (actions.allowed.has("update_progress")) buttons.unshift(outline("อัปเดตความคืบหน้า", MessageSquarePlus, actions.updateProgress));

  // CR-079: close an open team job (the lead who opened it, or Admin) — the step's main button.
  if (actions.allowed.has("team_close")) buttons.unshift(primary("ปิดงานทีม", CheckCheck, actions.teamClose));
  // F08-B: admin can close any open ticket, whatever their relation to it (BR-F08B-1).
  if (actions.allowed.has("handover")) buttons.push(<HandoverButton key="handover" onClick={actions.handover} className="min-h-11 max-sm:w-full" />);
  // CR-065: move the job to another Admin (nothing waiting). CR-084: the button opens a menu — to me / to another Admin.
  // Owner 2026-12-14: keep data-slot="button" (the trigger would set its own) so the blue reporter band styles it like
  // its other buttons — otherwise a white card with white text, the label invisible.
  if (actions.allowed.has("transfer")) buttons.push(<TransferMenu key="transfer" canTake={actions.allowed.has("take_transfer")} onTake={onTake} onSend={onTransfer} align="start">
    <Button type="button" variant="outline" data-slot="button" className="h-11 max-sm:w-full"><ArrowLeftRight aria-hidden />โยกงาน<ChevronDown className="opacity-60" aria-hidden /></Button>
  </TransferMenu>);
  if (actions.allowed.has("close")) buttons.push(<Button key="close" type="button" variant="outline" onClick={actions.close}
    className="h-11 border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive max-sm:w-full"><CircleX aria-hidden />ปิดงาน</Button>);

  // CR-045: while the reporter's job is open, what happens now is a blue hero band with the tracking mascot.
  if (viewer === "reporter" && ticket.step !== "closed") return <section aria-live="polite" aria-labelledby="now-title"
    className="mascot-panel bg-primary px-4 py-4 text-primary-foreground sm:px-7 sm:py-5">
    <div className="flex items-center gap-4 sm:gap-6">
      <Mascot pose="tracking" size={104} className="hidden shrink-0 sm:block" />
      <Mascot pose="tracking" size={76} className="shrink-0 sm:hidden" />
      <div className="min-w-0 flex-1">
        <h2 id="now-title" className="text-lg leading-7 font-semibold text-balance">{title}</h2>
        {promise && <p className="mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 rounded-md bg-primary-foreground/14 px-2.5 py-1 text-sm leading-5.5">
          <CalendarClock className="size-4 shrink-0" aria-hidden />คาดว่าจะเสร็จ <b className="font-semibold">{promise}</b></p>}
        <p className="mt-1.5 max-w-160 text-[13px] leading-5 text-pretty text-primary-foreground/88">{desc}</p>
        {note && <p className="mt-1.5 text-[13px] leading-5 font-medium">{note}</p>}
        {buttons.length > 0 && <div className="mt-3.5 flex flex-wrap items-center gap-2">{buttons}</div>}
      </div>
    </div>
  </section>;

  const tone = ticket.step === "closed" ? "closed" : ticket.step === "reworking" ? "rework" : "open";
  const Icon = icon;
  return <div aria-live="polite" role="region" aria-label="สิ่งที่เกิดขึ้นตอนนี้"
    className="flex gap-3.5 bg-muted/40 px-4 py-4 sm:px-7 sm:py-5">
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-lg",
      tone === "closed" ? "bg-success/10 text-success" : tone === "rework" ? "bg-status-rework/10 text-status-rework" : "bg-secondary text-primary")}><Icon className="size-5" /></span>
    <div className="min-w-0 flex-1">
      <h2 className="text-base leading-6 font-semibold">{title}</h2>
      <p className="mt-0.5 max-w-160 text-sm leading-5.5 text-muted-foreground">{desc}</p>
      {note && <p className={cn("mt-1.5 text-[13px] leading-5", note === moved ? "font-medium text-status-rework" : "text-muted-foreground")}>{note}</p>}
      {buttons.length > 0 && <div className="mt-3.5 flex flex-wrap items-center gap-2">{buttons}</div>}
    </div>
  </div>;
}

function closedLine(ticket: TicketDetail) {
  switch (ticket.closedReason) {
    case "auto_closed": return "ระบบปิดงานให้อัตโนมัติ เพราะไม่ได้ประเมินความพึงพอใจภายใน 3 วัน · ไม่มีคะแนน";
    case "admin_closed": return "Admin ปิดงานนี้";
    case "team_handled": return "ทีมดำเนินการเองแล้ว";
    default: return "ขอบคุณที่ช่วยดูแลที่ทำงานให้น่าอยู่";
  }
}

// ---- ข้อมูลแจ้งซ่อม tab (CR-012, CR-019): where · facts on two columns · reporter / fixer on the same columns · photos ----

function Section({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("border-b px-4 py-4 last:border-0 sm:px-7 sm:py-5", className)}>{children}</div>;
}

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <div className={cn("min-w-0", wide && "sm:col-span-2")}>
    <dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 min-w-0 text-[15px] leading-6 font-medium wrap-break-word">{children}</dd>
  </div>;
}

/** Shared by the facts and the people, so both line up vertically (CR-019). */
const TWO_COLUMNS = "grid gap-x-8 gap-y-4 sm:grid-cols-2";

function InfoTab({ ticket, viewer, story }: { ticket: TicketDetail; viewer: StoryViewer; story: Story }) {
  const staff = viewer === "technician" || viewer === "staff";
  const reason = usePriorityReason(ticket);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const muted = (t: string) => <span className="font-normal text-muted-foreground">{t}</span>;
  // A replaced date never reads as the current promise: after a send back it waits for the new one.
  const when: [string, ReactNode] = ticket.status === "in_progress"
    ? ["คาดว่าจะเสร็จ", ticket.step === "awaiting_assessment" ? muted("รอช่างกำหนด") : story.awaitingReaccept ? muted("รอช่างกำหนดวันใหม่") : ticket.expectedDoneOn ? dayLabel(ticket.expectedDoneOn, true)
      : isUndated(ticket) ? <>{muted("ยังไม่สามารถระบุวันที่ได้")}{undatedReason(ticket) && <Sub inline>{undatedReason(ticket)}</Sub>}</> : muted("—")]
    : ticket.status === "closed" && !ticket.resolvedAt ? ["ปิดงานเมื่อ", ticket.closedAt ? <>{shortDate(ticket.closedAt, true)}<Sub inline>เวลา {timeOf(ticket.closedAt)} น.</Sub></> : muted("—")]
      : ["ซ่อมเสร็จเมื่อ", ticket.resolvedAt ? <>{shortDate(ticket.resolvedAt, true)}<Sub inline>เวลา {timeOf(ticket.resolvedAt)} น.</Sub></> : muted("—")];
  const symptoms = [...ticket.symptoms.map((s) => s.name), ...(ticket.symptomOther ? [ticket.symptomOther] : [])];
  const others = ticket.subscriberCount > 0 ? `ผู้ติดตาม ${ticket.subscriberCount} คน` : "";
  const fixer = ticket.technician && ticket.workBy ? ticket.technician : null;
  return <div>
    <Section>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><MapPin className="size-5" /></span>
        <div className="min-w-0">
          <h2 className="text-xl leading-7 font-medium wrap-break-word">{ticket.building.name}</h2>
          <p className="text-sm leading-5.5 text-muted-foreground wrap-break-word">{placeLine(ticket)}</p>
        </div>
      </div>
      {/* CR-045: the floor plan with a pin on the reported room. */}
      <TicketRoomPlan ticket={ticket} />
    </Section>
    <Section>
      {/* Priority stays staff-only; everyone sees the symptoms instead (owner, 2026-10-19, CR-012). */}
      <dl className={TWO_COLUMNS}>
        <Fact label="หมวดงาน">{categoryName(ticket)}</Fact>
        <Fact label={when[0]}>{when[1]}</Fact>
        <Fact label="อาการ">{symptoms.length ? <span className="flex flex-wrap gap-1.5">{symptoms.map((s) => <span key={s} className="rounded-[5px] bg-muted px-2 text-sm leading-6 font-medium wrap-break-word">{s}</span>)}</span> : muted("—")}</Fact>
        {staff ? <Fact label="ความเร่งด่วน"><PriorityBadge priority={ticket.priority} className="align-middle" /><Sub inline>{reason}</Sub></Fact>
          : ticket.asset ? <Fact label="อุปกรณ์">{ticket.asset.code}<Sub inline>{ticket.asset.name}</Sub></Fact> : null}
        {staff && ticket.asset && <Fact label="อุปกรณ์">{ticket.asset.code}<Sub inline>{ticket.asset.name}</Sub></Fact>}
        {/* CR-065: who looks after the job on the Admin side */}
        {staff && ticket.ownerAdmin && <Fact label="Admin ผู้ดูแล">{ticket.ownerAdmin.kind === "all" ? "Admin ทุกคน"
          : ticket.ownerAdmin.admins.map((a) => a.name).join(", ")}{ticket.ownerAdmin.kind === "category" && <Sub inline>ตามหมวดงาน</Sub>}
          {ticket.ownerAdmin.kind === "all" && <Sub inline>หมวดนี้ยังไม่มี Admin ผู้ดูแล</Sub>}</Fact>}
        {staff && ticket.result?.contractorRating && <Fact label="คะแนนช่างภายนอก">{ticket.result.contractorRating}/5 · {RATING_LABELS[ticket.result.contractorRating]}{ticket.result.contractorRatingComment && <Sub inline>{ticket.result.contractorRatingComment}</Sub>}</Fact>}
        <Fact label="รายละเอียดที่แจ้ง" wide><span className="block font-normal whitespace-pre-wrap">{ticket.details || muted("ไม่มีรายละเอียดเพิ่มเติม")}</span></Fact>
      </dl>
    </Section>
    <Section className={TWO_COLUMNS}>
      <Person label="ผู้แจ้ง" name={viewer === "reporter" ? `${ticket.reporter.name} (คุณ)` : ticket.reporter.name} initialsOf={ticket.reporter.name}
        sub={[ticket.reporter.department, others].filter(Boolean).join(" · ")} />
      {/* CR-034: staff see the responsible in-house technician; the reporter's view is unchanged. */}
      {staff && ticket.workBy === "in_house" ? <Person label="ช่างผู้รับผิดชอบ" name={ticket.assignee?.name ?? "ยังไม่ระบุช่าง"} initialsOf={ticket.assignee?.name}
          sub={["ช่างของบริษัท", ticket.assignee?.roleName].filter(Boolean).join(" · ")} />
        : ticket.workBy === "cpo" ? <Person label="ผู้ซ่อม" name="ยังไม่ระบุผู้ซ่อม" sub="จัดหาผ่าน CPO" />
        : fixer ? <Person label="ผู้ซ่อม" name={fixer.name} initialsOf={fixer.name} sub={workByText(ticket)} />
        : <Person label="ผู้ซ่อม" name={ticket.status === "in_progress" ? "รอช่างรับงาน" : "—"} sub={ticket.status === "in_progress" ? "จะแสดงเมื่อช่างเริ่มดำเนินการ" : ""} />}
    </Section>
    <Section className="flex items-start gap-3">
      <ImageIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <h3 className="text-sm leading-6 font-semibold">รูปภาพประกอบการแจ้ง</h3>
        {ticket.photos.length === 0 ? <p className="text-[13px] text-muted-foreground">{ticket.video ? "แนบคลิปแทนรูป" : "ไม่มีรูปแนบ"}</p> /* CR-100 */
          : <div className="mt-2 flex flex-wrap gap-2">{ticket.photos.map((p, k) => <button key={p.id} type="button" onClick={() => setLightbox(k)} aria-label={`ขยายรูปที่แจ้ง ${k + 1} จาก ${ticket.photos.length}`}
            className="size-20 cursor-zoom-in overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-24">
            <img src={p.thumbUrl} alt="" className="size-full object-cover" />
          </button>)}</div>}
        {ticket.video && <ClipPlayer video={ticket.video} className="mt-3" />}
      </div>
      <PhotoLightbox photos={ticket.photos} index={lightbox} onIndexChange={setLightbox} />
    </Section>
  </div>;
}

/** First letters of the first two words, skipping Thai leading vowels ("วรรณา สุขประเสริฐ" → "วส"). */
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => [...w].find((c) => !/[เแโใไ]/.test(c)) ?? "").join("");
}

function Person({ label, name, sub, initialsOf }: { label: string; name: string; sub: string; initialsOf?: string }) {
  return <div className="flex min-w-0 items-center gap-2.5">
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold", initialsOf ? "bg-secondary text-primary" : "border border-dashed bg-card text-muted-foreground")}>
      {initialsOf ? initials(initialsOf) : <UserRound className="size-4" />}
    </span>
    <div className="min-w-0">
      <span className="block text-xs leading-4.5 text-muted-foreground">{label}</span>
      <strong className={cn("block truncate text-sm leading-5.5 font-medium", !initialsOf && "text-muted-foreground")}>{name}</strong>
      {sub && <small className="block truncate text-xs leading-4.5 text-muted-foreground">{sub}</small>}
    </div>
  </div>;
}

// ---- ผลการซ่อม tab (CR-012, CR-019): what the technician did → before / after photos → the rating ----

function ResultTab({ ticket, viewer, story }: { ticket: TicketDetail; viewer: StoryViewer; story: Story }) {
  const you = viewer === "reporter" ? "คุณ" : "ผู้แจ้ง";
  // The previous result stays readable during a rework.
  const result = ticket.result && (ticket.status !== "in_progress" || ticket.step === "reworking") ? ticket.result : null;
  const rework = ticket.step === "reworking";
  const closed = ticket.status === "closed";
  // Owner 2026-12-11: a job the team closed itself (CR-079 team-close, or reported already done) has no technician
  // result — its note and after photos live on the team_handled event, so show those as the result instead.
  const team = !result && closed && ticket.closedReason === "team_handled"
    ? ticket.timeline.filter((e) => e.type === "team_handled").at(-1) : undefined;
  const [StatusIcon, statusText, statusTone] = rework ? [RotateCcw, "อยู่ระหว่างแก้ไข", "text-status-rework"]
    : result || team ? [CircleCheck, "บันทึกผลแล้ว", "text-success"]
      : closed ? [FolderCheck, "ไม่มีบันทึกผลซ่อม", "text-muted-foreground"] : [Clock, "รอผลการซ่อม", "text-muted-foreground"];
  const waiting = viewer === "technician" ? "ผู้แจ้ง" : you;
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-4 sm:px-7 sm:pt-5">
      <h2 id="evidence-title" className="text-lg leading-7 font-semibold">{rework && result ? "ผลซ่อมครั้งก่อน" : "รายละเอียดการซ่อม"}</h2>
      <span className="inline-flex items-center gap-1.5 text-xs leading-5 text-muted-foreground"><StatusIcon className={cn("size-4", statusTone)} aria-hidden />{statusText}</span>
    </div>
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-lg bg-muted/60 p-4 sm:mx-7">
      <Wrench className="mt-0.5 size-4.5 shrink-0 text-muted-foreground max-sm:hidden" aria-hidden />
      <div className="min-w-0">
        {result ? <>
          <h3 className="text-[13px] leading-5 font-medium text-muted-foreground">สิ่งที่ช่างดำเนินการ</h3>
          <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap wrap-break-word">{result.note}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{[result.by?.name ?? "ช่าง", result.at && `${shortDate(result.at, true)} เวลา ${timeOf(result.at)} น.`].filter(Boolean).join(" · ")}</p>
          {/* CR-062: staff only — the server sends `cost` to technicians / Admin only. */}
          {result.cost && <p className="mt-2 inline-flex items-start gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm leading-5">
            <Receipt className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /><span><span className="text-muted-foreground">ค่าใช้จ่าย </span><b className="font-medium">{costText(result.cost)}</b></span></p>}
        </> : team ? <>
          <h3 className="text-[13px] leading-5 font-medium text-muted-foreground">สิ่งที่ทีมดำเนินการ</h3>
          <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap wrap-break-word">{team.note || "ทีมดำเนินการเองแล้ว"}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{[team.actor?.name ?? "ทีม", `${shortDate(team.at, true)} เวลา ${timeOf(team.at)} น.`].join(" · ")}</p>
        </> : closed ? <>
          <h3 className="text-[13px] leading-5 font-medium text-muted-foreground">งานนี้ปิดโดยไม่มีบันทึกผลซ่อม</h3>
          <p className="mt-1 text-[15px] leading-relaxed">{closedLine(ticket)}</p>
        </> : <>
          <h3 className="text-[13px] leading-5 font-medium text-muted-foreground">{ticket.step === "awaiting_assessment" ? "รอช่างรับเคส" : "ช่างกำลังดูแลงานนี้"}</h3>
          <p className="mt-1 text-[15px] leading-relaxed">เมื่อซ่อมเสร็จ ช่างจะบันทึกรายละเอียดและแนบรูปให้{waiting}ตรวจงานได้ที่นี่</p>
        </>}
      </div>
    </div>
    {rework && story.sendBackReason && <div className="mx-4 mt-3 rounded-lg border border-status-rework/20 bg-status-rework/6 px-4 py-3 text-sm sm:mx-7">
      <b className="font-semibold text-status-rework">เหตุผลที่ส่งกลับให้แก้</b><p className="mt-1 wrap-break-word">{story.sendBackReason}</p>
    </div>}
    <div className="grid gap-5 px-4 py-5 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-4 sm:px-7">
      <PhotoSet title="ก่อนซ่อม" from={`จาก${you}`} photos={ticket.photos} empty={ticket.video ? "แนบคลิปแทนรูป" : "ไม่มีรูปแนบ"} />
      <PhotoSet title={rework ? "หลังซ่อมครั้งก่อน" : "หลังซ่อม"} from={team ? "จากทีม" : "จากช่าง"} photos={result?.photos ?? team?.photos ?? []}
        empty={(result?.video ?? team?.video) ? "แนบคลิปแทนรูป" : result || closed ? "ไม่มีรูปหลังซ่อม" : "รอช่างบันทึกผลการซ่อม"} pending={!result && !closed} />
      {/* CR-099: the clips of the report and of the result, under their photos */}
      {ticket.video && <ClipPlayer video={ticket.video} label="คลิปจากผู้แจ้ง" className="sm:col-start-1" />}
      {(result?.video ?? team?.video) && <ClipPlayer video={(result?.video ?? team?.video)!} label={team ? "คลิปจากทีม" : "คลิปจากช่าง"} className="sm:col-start-2" />}
    </div>
    {closed && ticket.closedReason === "confirmed" && ticket.rating && <div className="mx-4 mb-5 rounded-lg bg-muted/60 px-4 py-3 text-sm sm:mx-7">
      <p className="font-semibold">คะแนนจาก{you} <span className="tabular-nums">{ticket.rating}/5</span> · {RATING_LABELS[ticket.rating]}</p>
      <p className="mt-0.5 text-muted-foreground wrap-break-word">{ticket.ratingComment || "ไม่มีความคิดเห็นเพิ่มเติม"}</p>
    </div>}
  </div>;
}

/** One large photo, a thumbnail strip to switch it, and the full-screen lightbox. */
function PhotoSet({ title, from, photos, empty, pending }: { title: string; from: string; photos: Photo[]; empty: string; pending?: boolean }) {
  const [selected, setSelected] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const i = Math.min(selected, Math.max(photos.length - 1, 0));
  const EmptyIcon = pending ? Wrench : ImageIcon;
  return <article className="min-w-0">
    <header className="mb-2 flex items-baseline justify-between gap-2">
      <h3 className="text-sm leading-6 font-semibold">{title}</h3>
      <span className="text-xs text-muted-foreground">{from}</span>
    </header>
    {photos.length === 0
      ? <p className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 p-4 text-center text-[13px] text-muted-foreground">
        <EmptyIcon className="size-5" aria-hidden />{empty}</p>
      : <>
        <button type="button" onClick={() => setLightbox(i)} aria-label={`ขยายรูป${title} ${i + 1} จาก ${photos.length}`}
          className="group relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img src={photos[i].thumbUrl} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
          <span className="absolute right-2 bottom-2 rounded-[5px] border bg-card/95 px-1.5 text-xs leading-5 tabular-nums">{photos.length > 1 ? `${i + 1} / ${photos.length} · ขยายรูป` : "ขยายรูป"}</span>
        </button>
        {photos.length > 1 && <div role="group" aria-label={`รูป${title}`} className="mt-2 flex flex-wrap gap-1.5">
          {photos.map((p, k) => <button key={p.id} type="button" onClick={() => setSelected(k)} aria-pressed={k === i} aria-label={`เลือกรูป${title} ${k + 1}`}
            className={cn("size-11 overflow-hidden rounded-md border bg-card p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring", k === i ? "border-primary ring-1 ring-primary" : "hover:border-primary/40")}>
            <img src={p.thumbUrl} alt="" className="size-full rounded-[4px] object-cover" />
          </button>)}
        </div>}
      </>}
    <PhotoLightbox photos={photos} index={lightbox} onIndexChange={(n) => { setLightbox(n); if (n !== null) setSelected(n); }} />
  </article>;
}

// ---- ความคืบหน้างาน (vertical timeline) ----

function Progress({ ticket, story, onUpdate }: { ticket: TicketDetail; story: Story; onUpdate?: () => void }) {
  const [history, setHistory] = useState(false);
  // CR-052: only stages that happened or are happening now — future ("later") stages are not listed.
  const stages = story.stages.filter((s) => s.state !== "later");
  // CR-059: the add button sits at the end of the stage the work is in now, where the new update will appear.
  const working = (s: Stage) => s.state === "now" && (s.key === "work" || s.key === "rework");
  // Owner 2026-12-01: a long timeline scrolls inside a fixed height instead of growing the page; it opens at the bottom,
  // where the newest events are (the list runs oldest → newest).
  const list = useRef<HTMLDivElement>(null);
  const newest = story.history.at(-1)?.id;
  useLayoutEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [newest, stages.length]);
  return <section id="ticket-progress" aria-labelledby="progress-title" className="min-w-0 scroll-mt-20 border-t px-4 py-5 sm:px-7 lg:border-t-0 lg:border-l lg:px-6">
    <h2 id="progress-title" className="text-lg leading-7 font-semibold">ความคืบหน้าของงาน</h2>
    <p className="text-[13px] text-muted-foreground">ตั้งแต่แจ้งเรื่อง จนถึงปิดงาน</p>
    <div ref={list} tabIndex={0} aria-label="รายการความคืบหน้า เลื่อนดูได้"
      className="mt-4 max-h-104 overflow-y-auto overscroll-contain rounded-md pt-1 pr-2 pb-1 pl-1 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:max-h-128">
      <ol>{stages.map((s, i) => <StageItem key={s.key} stage={s} next={stages[i + 1]} onUpdate={onUpdate && working(s) ? onUpdate : undefined} />)}</ol>
    </div>
    <Button type="button" variant="outline" className="mt-4 h-11 w-full" onClick={() => setHistory(true)}><List aria-hidden />ดูประวัติทั้งหมด</Button>
    <Dialog open={history} onOpenChange={setHistory}>
      <DialogContent showCloseButton={false} className="max-h-[88dvh] overflow-y-auto sm:max-w-140">
        <DialogHeader className="flex-row items-center justify-between"><DialogTitle>ประวัติทั้งหมด</DialogTitle>
          <DialogClose asChild><Button variant="ghost" size="icon" aria-label="ปิดประวัติ"><X /></Button></DialogClose></DialogHeader>
        <DialogDescription className="sr-only">ทุกเหตุการณ์ของงาน {ticket.ticketNo} เรียงจากเก่าไปใหม่</DialogDescription>
        <HistoryTable story={story} ticketNo={ticket.ticketNo} />
      </DialogContent>
    </Dialog>
  </section>;
}

function StageItem({ stage: s, next, onUpdate }: { stage: Stage; next?: Stage; onUpdate?: () => void }) {
  const rework = s.key === "rework";
  const time = s.time;
  return <li aria-current={s.state === "now" ? "step" : undefined} className={cn("relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3.5", next && "pb-6")}>
    {/* The line is blue up to the current stage, grey after it. */}
    {next && <span aria-hidden className={cn("absolute top-8 bottom-1 left-[13px] w-0.5 rounded-full", s.state === "done" ? "bg-primary" : "bg-border")} />}
    {/* One SVG per marker: circle, halo and icon share one coordinate system, so they stay concentric at any
        display scaling (separate boxes snapped to device pixels apart at 125% / 150%). */}
    <svg aria-hidden viewBox="0 0 28 28" className={cn("relative size-7 overflow-visible", s.state === "later" ? "text-muted-foreground/70" : "text-primary")}>
      {/* "now": the blue ring sits on the edge of the soft halo, not inset inside it (owner, 2026-10-24). */}
      {s.state === "done" ? <circle cx={14} cy={14} r={14} className="fill-primary" />
        : s.state === "now" ? <circle cx={14} cy={14} r={17} strokeWidth={2} className="fill-secondary stroke-primary" />
          : <circle cx={14} cy={14} r={13} strokeWidth={2} className="fill-card stroke-border" />}
      {s.state === "done" ? <Check x={6} y={6} size={16} strokeWidth={3} className="text-white" />
        : rework ? <RotateCcw x={7} y={7} size={14} strokeWidth={2.5} /> : <Clock x={7} y={7} size={14} strokeWidth={2.5} />}
    </svg>
    <div className="min-w-0 pt-0.5">
      {time && <time className="block text-[13px] leading-5 text-muted-foreground">{time}</time>}
      <h3 className={cn("flex flex-wrap items-center gap-x-2 text-base leading-6", s.state === "later" ? "font-medium text-muted-foreground" : "font-semibold")}>
        {s.title}
        {s.state === "now" && <span className="rounded-[5px] bg-secondary px-2 text-xs leading-5 font-semibold text-secondary-foreground">ตอนนี้</span>}
        <span className="sr-only">{s.state === "done" ? " (เสร็จแล้ว)" : s.state === "later" ? " (ยังไม่ถึง)" : ""}</span>
      </h3>
      {s.desc && <p className={cn("mt-0.5 text-sm leading-5.5 wrap-break-word", s.state === "later" ? "text-muted-foreground/90" : "text-muted-foreground")}>{s.desc}</p>}
      {(s.photos || s.video) && <EventPhotos photos={s.photos ?? []} video={s.video} />}
      {s.sub.length > 0 && <ul className="mt-2 grid gap-2 border-l border-border pl-3">{s.sub.map((e) => e.kind === "progress" ? <ProgressCard key={e.id} item={e} />
        : <li key={e.id} data-sub-activity className={cn("flex gap-2 text-[13px] leading-5", e.warn ? "text-status-rework" : "text-muted-foreground")}>
          {/* CR-066: a bullet in front of every sub-activity so the lines read as a list */}
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-70" />
          <div className="min-w-0">
            <b className="font-semibold">{e.title}</b>{e.detail && ` · ${e.detail}`}<time className="block text-xs opacity-80">{dateTime(e.at)}</time>
            {(e.photos || e.video) && <EventPhotos photos={e.photos ?? []} video={e.video} />}
          </div>
        </li>)}</ul>}
      {onUpdate && <button type="button" onClick={onUpdate}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-primary/45 bg-secondary/30 px-3 text-sm font-semibold text-primary outline-none transition-colors hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
        <Plus className="size-4" aria-hidden />เพิ่มอัปเดตความคืบหน้า</button>}
    </div>
  </li>;
}

/** CR-059: one progress update — tag + time, the message as body text, photos, who posted it. */
function ProgressCard({ item }: { item: StoryItem }) {
  return <li className="rounded-lg border bg-card px-3 py-2.5">
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5">
      <span className="inline-flex items-center gap-1 rounded-[5px] bg-secondary px-1.5 font-semibold text-secondary-foreground"><Megaphone className="size-3.5" aria-hidden />{item.title}</span>
      <time className="text-muted-foreground">{dateTime(item.at)}</time>
    </p>
    <p className="mt-1.5 text-sm leading-5.5 whitespace-pre-wrap wrap-break-word">{item.detail}</p>
    {(item.photos || item.video) && <EventPhotos photos={item.photos ?? []} video={item.video} />}
    <p className="mt-1.5 text-xs leading-5 text-muted-foreground">โดย {item.by}</p>
  </li>;
}

function EventPhotos({ photos, video }: { photos: Photo[]; video?: Video | null }) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!photos.length && !video) return null;
  return <div className="mt-2 flex flex-wrap gap-2">
    {video && <ClipPlayer video={video} className="basis-full" />}
    {photos.map((photo, index) => <button key={photo.id} type="button" className="size-14 overflow-hidden rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`ขยายรูปกิจกรรม ${index + 1}`} onClick={() => setSelected(index)}>
      <img src={photo.thumbUrl} alt="" className="size-full object-cover" />
    </button>)}
    <PhotoLightbox photos={photos} index={selected} onIndexChange={setSelected} />
  </div>;
}

function HistoryTable({ story, ticketNo }: { story: Story; ticketNo: string }) {
  return <table className="w-full border-collapse text-sm"><caption className="sr-only">ประวัติงาน {ticketNo}</caption><tbody>{story.history.map((e) => <tr key={e.id} className="border-b align-top last:border-0">
    <td className="w-32 py-2.5 pr-3 text-xs text-muted-foreground tabular-nums">{dateTime(e.at, true)}</td>
    <td className="py-2.5"><b className="font-semibold">{e.title}</b>{e.detail && <small className="block text-[13px] whitespace-pre-wrap text-muted-foreground">{e.detail}</small>}
      {e.by && <small className="block text-xs text-muted-foreground">โดย {e.by}</small>}{(e.photos || e.video) && <EventPhotos photos={e.photos ?? []} video={e.video} />}</td>
  </tr>)}</tbody></table>;
}

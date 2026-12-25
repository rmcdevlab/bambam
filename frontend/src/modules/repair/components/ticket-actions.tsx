"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, CalendarOff, CalendarX2, CheckCheck, Eye, HardHat, Info, Loader2, PackageSearch, Phone, Plus, Send, Star, Tags, UserRound, Wrench } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/shared/confirm-action";
import { useCurrentUser } from "@/components/shared/me-provider";
import { Picker } from "@/components/shared/picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormDialog } from "@/components/shared/form-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { isWeekend } from "@/lib/working-calendar";
import { assessTicket, changeRepairer, closeTicket, confirmTicket, getAllContractors, getHolidays, getTechnicians, getTicket, handoverTicket, sendBackTicket, teamCloseTicket, updateProgress } from "../api";
import { assessFieldMessages, errorCode, errorMessage, fieldErrors, handoverFieldMessages, progressFieldMessages, repairerFieldMessages, reviewFieldMessages, teamCloseFieldMessages } from "../errors";
import type { Contractor, StaffRef, TicketDetail, WorkBy } from "../types";
import { ContractorFormDialog } from "./contractors";
import { forgetUploads, photoBlocker, PhotoPicker, uploadKeptPhotos, type PhotoItem } from "./photo-picker";
import { clipBlocker, ClipField, forgetClip, sendClip, type ClipItem } from "./video-picker";
import { RESOLVED_TOAST, ResolveFields } from "./resolve-form";
import { addDays, dayLabel, RATING_LABELS, shortDate, ticketLocation, ticketTitle, todayBangkok } from "./ticket-presentation";

// S07 dialogs (CR-005, CR-008, wording CR-009). The server decides the actions (`allowedActions`); the S07
// next-action card opens these: technician → เริ่มดำเนินการ / เลื่อนวันเสร็จ (S17), บันทึกผลซ่อม (S10 sheet)
//                               reporter   → ประเมินความพึงพอใจ (S08, empty stars or the star tapped) / ส่งกลับให้แก้
//                               admin      → ปิดงาน (F08-B, Stage 3; also on S11)
// CR-059: technician / Admin → อัปเดตความคืบหน้า (message + photos) while the job is in repair or reworking.
// CR-064: technician → เปลี่ยนผู้ซ่อม / ระบุผู้ซ่อม (from จัดหาผ่าน CPO) on an assessed open job.
// CR-079: the lead who opened a team job (or Admin) → ปิดงานทีม (what the team did + after photos).

type Open = { kind: "assess" } | { kind: "confirm"; score: number } | { kind: "send_back" } | { kind: "resolve" } | { kind: "close" } | { kind: "handover" } | { kind: "progress" } | { kind: "repairer" } | { kind: "team_close" } | null;

export function useTicketActions(ticket: TicketDetail, onChanged: (t: TicketDetail) => void, opts: { awaitingReaccept: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const search = useSearchParams();
  const allowed = new Set(ticket.allowedActions);
  // Deep links from S06: ?action=confirm | sendback opens the dialog once.
  useEffect(() => {
    const action = search.get("action");
    if (!action) return;
    const url = new URL(window.location.href); url.searchParams.delete("action");
    window.history.replaceState(null, "", url.pathname + url.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot: open the dialog the link asked for
    if (action === "confirm" && ticket.allowedActions.includes("confirm")) setOpen({ kind: "confirm", score: 0 });
    else if (action === "sendback" && ticket.allowedActions.includes("send_back")) setOpen({ kind: "send_back" });
  }, [search, ticket.allowedActions]);

  const done = (t: TicketDetail, message: string) => { setOpen(null); onChanged(t); toast.success(message); };
  const close = (o: boolean) => { if (!o) setOpen(null); };
  // CR-072: "first" = nobody has started the job (no repairer yet); a job started without a date only needs the date.
  const firstAssess = !ticket.workBy;
  const dialogs = <>
    {allowed.has("assess") && <AssessDialog ticket={ticket} open={open?.kind === "assess"} onOpenChange={close} reaccept={opts.awaitingReaccept}
      onDone={(t) => done(t, !t.expectedDoneOn ? "เริ่มดำเนินการแล้ว ยังไม่ระบุวันเสร็จ · อัปเดตครั้งถัดไปต้องระบุวันที่คาดว่าจะเสร็จ"
        : firstAssess ? "เริ่มดำเนินการแล้ว ผู้แจ้งจะเห็นวันที่คาดว่าจะเสร็จในหน้างาน"
        : !ticket.expectedDoneOn ? "ระบุวันที่คาดว่าจะเสร็จแล้ว ผู้แจ้งเห็นวันที่นี้ในหน้างานแล้ว" : "บันทึกวันใหม่แล้ว ผู้แจ้งจะเห็นวันใหม่ในหน้างาน")} />}
    {allowed.has("resolve") && <ResolveDialog ticket={ticket} open={open?.kind === "resolve"} onOpenChange={close} onDone={(t) => done(t, RESOLVED_TOAST)} />}
    {allowed.has("confirm") && <ConfirmDialog ticket={ticket} open={open?.kind === "confirm"} initial={open?.kind === "confirm" ? open.score : 0} onOpenChange={close}
      onSendBack={allowed.has("send_back") ? () => setOpen({ kind: "send_back" }) : undefined} onDone={(t) => done(t, "ขอบคุณที่ประเมินความพึงพอใจ งานนี้ปิดแล้ว")} />}
    {allowed.has("send_back") && <SendBackDialog ticket={ticket} open={open?.kind === "send_back"} onOpenChange={close} onDone={(t) => done(t, "ส่งกลับให้ช่างแล้ว")} />}
    {allowed.has("close") && <CloseTicketDialog ticket={ticket} open={open?.kind === "close"} onOpenChange={close} onDone={(t) => done(t, CLOSED_TOAST)} />}
    {allowed.has("handover") && open?.kind === "handover" && <HandoverDialog ticket={ticket} open onOpenChange={close}
      onDone={t => done(t, "ส่งต่อให้ช่างแล้ว")} onStale={() => { setOpen(null); getTicket(ticket.id).then(onChanged, err => toast.error(errorMessage(err))); }} />}
    {allowed.has("change_repairer") && open?.kind === "repairer" && <RepairerDialog ticket={ticket} open onOpenChange={close}
      onDone={(t) => done(t, ticket.workBy === "cpo" ? "ระบุผู้ซ่อมแล้ว บันทึกผลซ่อมได้เมื่อซ่อมเสร็จ" : "เปลี่ยนผู้ซ่อมแล้ว ผู้แจ้งเห็นในหน้างานแล้ว")}
      onStale={() => { setOpen(null); getTicket(ticket.id).then(onChanged, err => toast.error(errorMessage(err))); }} />}
    {allowed.has("update_progress") && <ProgressDialog ticket={ticket} open={open?.kind === "progress"} onOpenChange={close}
      onDone={(t) => done(t, "ส่งอัปเดตแล้ว ผู้แจ้งเห็นในหน้างานแล้ว")} onStale={() => { setOpen(null); getTicket(ticket.id).then(onChanged, err => toast.error(errorMessage(err))); }} />}
    {allowed.has("team_close") && <TeamCloseDialog ticket={ticket} open={open?.kind === "team_close"} onOpenChange={close}
      onDone={(t) => done(t, "ปิดงานทีมแล้ว · นับเป็นผลงานของทีม")} onStale={() => { setOpen(null); getTicket(ticket.id).then(onChanged, err => toast.error(errorMessage(err))); }} />}
  </>;
  return {
    allowed,
    assess: () => setOpen({ kind: "assess" }),
    resolve: () => setOpen({ kind: "resolve" }),
    confirm: (score = 0) => setOpen({ kind: "confirm", score }),
    sendBack: () => setOpen({ kind: "send_back" }),
    close: () => setOpen({ kind: "close" }),
    handover: () => setOpen({ kind: "handover" }),
    updateProgress: () => setOpen({ kind: "progress" }),
    changeRepairer: () => setOpen({ kind: "repairer" }),
    teamClose: () => setOpen({ kind: "team_close" }),
    dialogs,
  };
}

/**
 * CR-072 (6): `ส่งต่อให้ช่าง (ซ่อมเองไม่ได้)` — a team-handled job goes back to a technician because the team could not
 * fix it. Red text + soft red border like ปิดงาน (the app's "serious action" outline), so it never reads as the main step.
 */
export function HandoverButton({ onClick, className, size = "default" }: { onClick: () => void; className?: string; size?: "sm" | "default" }) {
  return <Button type="button" variant="outline" size={size} onClick={onClick}
    className={cn("border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/5 hover:text-destructive focus-visible:ring-destructive/30", className)}>
    <HardHat aria-hidden />ส่งต่อให้ช่าง<span className="font-normal"> (ซ่อมเองไม่ได้)</span></Button>;
}

type DialogProps = { ticket: TicketDetail; open: boolean; onOpenChange: (open: boolean) => void; onDone: (t: TicketDetail) => void };

/** Bottom sheet on phones, centred dialog from `sm` (design-system.md "Dialog / sheet"). */
// grid-cols-1 = minmax(0, 1fr): without it a long one-line (truncated) title widens the form past the dialog.
const sheetLike = "grid-cols-1 top-auto bottom-0 max-h-[92dvh] w-full max-w-none translate-y-0 overflow-y-auto rounded-b-none rounded-t-xl sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-xl";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} role="alert" className="flex items-start gap-1 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{message}</p>;
}

/** Thrown action errors other than field errors → toast; returns field errors to show. */
function handleError(err: unknown, onStale: () => void): Record<string, string> {
  const fields = fieldErrors(err, { ...reviewFieldMessages, ...assessFieldMessages });
  if (Object.keys(fields).length) return fields;
  const code = errorCode(err);
  toast.error(errorMessage(err));
  if (code === "TICKET_CLOSED" || code === "INVALID_STATE") onStale();
  return {};
}

// ---- S17 เริ่มดำเนินการ / เลื่อนวันเสร็จ (CR-005, CR-006, CR-008 date chips + reason, CR-009 wording; CR-034:
// ประเภทผู้ดำเนินการซ่อม, required ช่างผู้รับผิดชอบ for in-house, required reason when the date moves outside a rework) ----

/** CR-049: both technician pickers list 5 names per page under the search field. */
const PICKER_PAGE = 5;
const WORK_BY = [{ value: "in_house", label: "ช่างของบริษัท" }, { value: "contractor", label: "ช่างภายนอก" }, { value: "cpo", label: "จัดหาผ่าน CPO" }];

/** CR-064: the repairer being picked (S17 and เปลี่ยนผู้ซ่อม); loads the shops and the technicians while `open`. */
function useRepairer(ticket: TicketDetail, open: boolean, initial: WorkBy) {
  const me = useCurrentUser();
  const [workBy, setWorkBy] = useState<WorkBy>(initial);
  const [contractorId, setContractorId] = useState(ticket.contractor?.id ?? "");
  const [assigneeId, setAssigneeId] = useState("");
  const [contractors, setContractors] = useState<Contractor[]>();
  const [technicians, setTechnicians] = useState<StaffRef[]>();
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!open) return;
    getAllContractors().then(setContractors, () => setContractors([]));
    // Default = the ticket's assignee, else me, when listed (CR-034).
    getTechnicians().then((list) => {
      setTechnicians(list);
      setAssigneeId((cur) => cur || [ticket.assignee?.id, me.id].find((id) => id && list.some((t) => t.id === id)) || "");
    }, () => setTechnicians([]));
  }, [open, ticket.assignee?.id, me.id]);
  return {
    me, workBy, setWorkBy, contractorId, setContractorId, assigneeId, setAssigneeId, contractors, setContractors, technicians, adding, setAdding,
    reset(to: WorkBy) { setWorkBy(to); setContractorId(ticket.contractor?.id ?? ""); setAssigneeId(""); setTechnicians(undefined); },
    /** #9 / #38 answered ASSIGNEE_INVALID: the list changed, pick again. */
    reloadTechnicians() { setAssigneeId(""); getTechnicians().then(setTechnicians, () => undefined); },
    /** Missing pick → field error (S17 copy). */
    check(): Record<string, string> {
      if (workBy === "contractor" && !contractorId) return { contractorId: "เลือกช่างภายนอก" };
      if (workBy === "in_house" && !assigneeId) return { assigneeId: "เลือกช่างผู้รับผิดชอบ" };
      return {};
    },
    /** For the confirm popups: "ช่าง {name}" · "ช่างภายนอก {shop}" · "จัดหาผ่าน CPO". */
    who() {
      if (workBy === "cpo") return "จัดหาผ่าน CPO";
      const name = workBy === "contractor" ? contractors?.find((c) => c.id === contractorId)?.name : technicians?.find((t) => t.id === assigneeId)?.name;
      return name ? `${workBy === "contractor" ? "ช่างภายนอก" : "ช่าง"} ${name}` : "";
    },
    request(): { workBy: WorkBy; contractorId?: string; assigneeId?: string } {
      return { workBy, ...(workBy === "contractor" ? { contractorId } : workBy === "in_house" ? { assigneeId } : {}) };
    },
  };
}
type RepairerPick = ReturnType<typeof useRepairer>;

/** ประเภทผู้ดำเนินการซ่อม + its picker (CR-034, CR-046 shop facts, CR-052 icons); CR-064: + จัดหาผ่าน CPO. */
function RepairerFields({ r, errors, clear, heading }: { r: RepairerPick; errors: Record<string, string>; clear: (name: string) => void; heading: string }) {
  const { me, workBy, contractors, technicians, contractorId, assigneeId } = r;
  // CR-046: each shop shows its work types and the contact person (+ phone); search matches all of them.
  // CR-052: each fact has its icon — ประเภทงาน (tags), ผู้ติดต่อ (person), เบอร์โทร (phone).
  const options = (contractors ?? []).filter((c) => c.isActive).map((c) => {
    const types = c.types.map((t) => t.name).join(" · ");
    return {
      value: c.id, label: c.name, keywords: [types, c.contactName, c.phone].filter(Boolean).join(" "),
      // Desktop menu: types + contact + phone on one line so 5 shops fit without scrolling; phone sheet: two lines.
      description: <span className="block lg:flex lg:items-center lg:gap-2">
        <span className="flex min-w-0 items-center gap-1 lg:max-w-[42%] lg:shrink-0"><Tags className="size-3.5 shrink-0" aria-hidden /><span className="sr-only">ประเภทงาน:</span><span className="truncate">{types || "ยังไม่ระบุประเภทงาน"}</span></span>
        <span className="flex min-w-0 items-center gap-x-2">
          <span className="flex min-w-0 items-center gap-1"><UserRound className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{c.contactName ? `ผู้ติดต่อ: ${c.contactName}` : "ยังไม่มีชื่อผู้ติดต่อ"}</span></span>
          {c.phone && <span className="flex shrink-0 items-center gap-1 tabular-nums"><Phone className="size-3.5 shrink-0" aria-hidden /><span className="sr-only">เบอร์โทร:</span>{c.phone}</span>}
        </span>
      </span>,
    };
  });
  const pickedContractor = contractors?.find((c) => c.id === contractorId);
  const techOptions = (technicians ?? []).map((t) => ({ value: t.id, label: t.id === me.id ? `${t.name} (ฉัน)` : t.name, description: t.roleName }));
  return <div className="space-y-2"><p className="text-[15px] font-semibold">{heading} <span className="text-destructive">*</span></p>
    <SegmentedControl label="ประเภทผู้ดำเนินการซ่อม" value={workBy} options={WORK_BY} itemClassName="px-1.5 sm:px-3"
      onValueChange={(v) => { r.setWorkBy(v as WorkBy); clear("workBy"); clear("contractorId"); clear("assigneeId"); }} />
    <FieldError id="workBy-error" message={errors.workBy} />
    {workBy === "in_house" && <div className="space-y-2 pt-1"><label id="assigneeId-label" className="text-sm font-medium">ช่างผู้รับผิดชอบ <span className="text-destructive">*</span></label>
      <Picker id="assigneeId" title="ช่างผู้รับผิดชอบ" placeholder={technicians ? "เลือกช่างผู้รับผิดชอบ" : "กำลังโหลด…"} icon={UserRound} value={assigneeId}
        onValueChange={(v) => { r.setAssigneeId(v); clear("assigneeId"); clear("workBy"); }} options={techOptions} invalid={!!errors.assigneeId} disabled={!technicians} searchable pageSize={PICKER_PAGE} unit="คน"
        searchPlaceholder="ค้นหาชื่อช่าง" emptyText="ไม่มีผู้ใช้ที่รับงานซ่อมได้" aria-labelledby="assigneeId-label" aria-describedby="assigneeId-error" />
      <FieldError id="assigneeId-error" message={errors.assigneeId} /></div>}
    {workBy === "contractor" && <div className="space-y-2 pt-1"><label id="contractorId-label" className="text-sm font-medium">ช่างภายนอก <span className="text-destructive">*</span></label>
      <p id="contractorId-hint" className="text-[13px] leading-5 text-muted-foreground">เลือกร้านหรือบริษัทที่เข้าซ่อม ดูประเภทงานและชื่อผู้ติดต่อเพื่อประสานงานให้ถูกคน</p>
      <Picker id="contractorId" title="ช่างภายนอก" context="ประเภทงาน · ผู้ติดต่อของร้าน" placeholder={contractors ? "เลือกร้าน / บริษัท" : "กำลังโหลด…"} icon={HardHat} value={contractorId}
        onValueChange={(v) => { r.setContractorId(v); clear("contractorId"); clear("workBy"); }} options={options} invalid={!!errors.contractorId} disabled={!contractors} searchable pageSize={PICKER_PAGE} unit="ร้าน"
        renderValue={(o) => <span className="block leading-5"><span className="block truncate font-medium">{o.label}</span>
          <span className="flex min-w-0 items-center gap-x-2 text-xs text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1"><UserRound className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{pickedContractor?.contactName ? `ผู้ติดต่อ: ${pickedContractor.contactName}` : "ยังไม่มีชื่อผู้ติดต่อ"}</span></span>
            {pickedContractor?.phone && <span className="flex shrink-0 items-center gap-1 tabular-nums"><Phone className="size-3.5 shrink-0" aria-hidden /><span className="sr-only">เบอร์โทร:</span>{pickedContractor.phone}</span>}
          </span></span>}
        searchPlaceholder="ค้นหาร้าน ประเภทงาน หรือผู้ติดต่อ" emptyText="ไม่พบช่างภายนอก กด เพิ่มช่างภายนอกใหม่" aria-labelledby="contractorId-label" aria-describedby="contractorId-hint contractorId-error" />
      <Button type="button" variant="link" className="h-10 px-0" onClick={() => r.setAdding(true)}><Plus aria-hidden />เพิ่มช่างภายนอกใหม่</Button>
      <FieldError id="contractorId-error" message={errors.contractorId} /></div>}
    {workBy === "cpo" && <p id="cpo-hint" className="flex items-start gap-2 rounded-lg bg-secondary/60 px-3 py-2.5 text-[13px] leading-5 text-secondary-foreground">
      <PackageSearch className="mt-0.5 size-4 shrink-0" aria-hidden />ยังไม่ระบุผู้ซ่อม รอจัดหาผ่าน CPO · เมื่อได้ผู้ซ่อมแล้ว กด &ldquo;ระบุผู้ซ่อม&rdquo; ในหน้างาน จึงบันทึกผลซ่อมได้</p>}
  </div>;
}

/** The contractor form is a sibling of the dialog (not inside its <form>): submit events bubble through portals. */
function NewContractor({ r, clear }: { r: RepairerPick; clear: (name: string) => void }) {
  return <ContractorFormDialog open={r.adding} onOpenChange={r.setAdding} onSaved={(c) => {
    r.setAdding(false); r.setContractors((old) => [c, ...(old ?? [])]); r.setContractorId(c.id); clear("contractorId"); toast.success("เพิ่มช่างภายนอกแล้ว");
  }} onPickExisting={(c) => {
    r.setAdding(false); r.setContractors((old) => old?.some((x) => x.id === c.id) ? old : [c, ...(old ?? [])]); r.setContractorId(c.id); clear("contractorId"); toast.success(`เลือก ${c.name} แล้ว`);
  }} />;
}

/** CR-072 (4): the S17 choice "ยังไม่สามารถระบุวันที่ได้" (first assessment only) — reason required, date on the next update. */
const UNDATED = "undated";

function AssessDialog({ ticket, open, onOpenChange, onDone, reaccept }: DialogProps & { reaccept: boolean }) {
  const today = todayBangkok();
  const first = !ticket.workBy;
  // CR-072: started without a date → this time the date is required (no "ยังไม่สามารถระบุวันที่ได้", no move reason).
  const dating = !!ticket.workBy && !ticket.expectedDoneOn;
  // Same rule as #9: a reason is required when the date moves, except while reworking after a send back.
  const reasonRequired = !first && !dating && !reaccept && ticket.sendBackCount === 0;
  const chips = [
    { key: "today", label: "วันนี้", day: today },
    { key: "tomorrow", label: "พรุ่งนี้", day: addDays(today, 1) },
    { key: "plus3", label: "อีก 3 วัน", day: addDays(today, 3) },
  ];
  const [chip, setChip] = useState("");
  const [picked, setPicked] = useState("");
  const r = useRepairer(ticket, open, ticket.workBy ?? "in_house");
  const [reason, setReason] = useState("");
  const [undatedReason, setUndatedReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const undated = first && chip === UNDATED;
  const day = chip === "pick" ? picked : chips.find((c) => c.key === chip)?.day ?? "";
  // CR-095 (owner 2026-12-23): a non-working day may be picked, with a warning — SLA counts working days only.
  const [holidays, setHolidays] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!open) return;
    let live = true;
    getHolidays(today, addDays(today, 365)).then((list) => { if (live) setHolidays(new Map(list.map((h) => [h.day, h.name]))); }).catch(() => {});
    return () => { live = false; };
  }, [open, today]);
  const offReason = !undated && day ? holidays.get(day) ?? (isWeekend(day) ? `วัน${new Date(`${day}T00:00:00Z`).getUTCDay() === 0 ? "อาทิตย์" : "เสาร์"}` : null) : null;
  const clear = (name: string) => setErrors((e) => { const n = { ...e }; delete n[name]; return n; });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const local: Record<string, string> = {};
    if (undated) { if (!undatedReason.trim()) local.undatedReason = "กรุณาใส่เหตุผลที่ยังระบุวันที่ไม่ได้"; }
    else if (!day) local.expectedDoneOn = "เลือกวันที่คาดว่าจะเสร็จ";
    else if (day < today) local.expectedDoneOn = "เลือกวันนี้หรือหลังจากนี้";
    Object.assign(local, r.check());
    if (reasonRequired && day && day !== ticket.expectedDoneOn && !reason.trim()) local.reason = "กรุณาใส่เหตุผลที่เลื่อน";
    if (Object.keys(local).length) { setErrors(local); return; }
    // CR-044: confirm before sending.
    const who = r.who();
    const when = `${undated ? "ยังไม่ระบุวันที่คาดว่าจะเสร็จ" : `วันที่คาดว่าจะเสร็จ ${dayLabel(day, true)}`}${who ? ` · ${who}` : ""}`;
    if (!(await confirm(first ? { title: "เริ่มดำเนินการงานนี้?", description: when, action: "เริ่มดำเนินการ" }
      : dating ? { title: "บันทึกวันที่คาดว่าจะเสร็จ?", description: when, action: "บันทึกวันที่" }
      : { title: "บันทึกวันใหม่?", description: when, action: "บันทึกวันใหม่" }))) return;
    setBusy(true); setErrors({});
    try {
      onDone(await assessTicket(ticket.id, {
        expectedDoneOn: undated ? null : day, ...r.request(),
        ...(undated ? { undatedReason: undatedReason.trim() } : {}),
        ...(!first && !dating && reason.trim() ? { reason: reason.trim() } : {}),
      }));
    } catch (err) {
      if (errorCode(err) === "ASSIGNEE_INVALID") { r.reloadTechnicians(); setErrors({ assigneeId: errorMessage(err) }); return; }
      setErrors(handleError(err, () => onOpenChange(false))); if (errorCode(err) === "CONTRACTOR_NOT_FOUND") r.setContractorId("");
    }
    finally { setBusy(false); }
  }
  const title = first ? "เริ่มดำเนินการ" : dating ? "ระบุวันที่คาดว่าจะเสร็จ" : reaccept ? "รับแก้ไขและกำหนดวันเสร็จใหม่" : "เลื่อนวันที่คาดว่าจะเสร็จ";
  const description = first ? "กำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม ผู้แจ้งจะเห็นวันที่นี้ในหน้างานทันที"
    : dating ? "ตอนเริ่มดำเนินการยังระบุวันไม่ได้ ครั้งนี้ต้องระบุวันที่คาดว่าจะเสร็จ ผู้แจ้งจะเห็นวันที่นี้ในหน้างาน"
    : `เดิม ${ticket.expectedDoneOn ? dayLabel(ticket.expectedDoneOn, true) : "—"} · ผู้แจ้งจะเห็นวันใหม่ในหน้างาน`;
  return <>
    <FormDialog open={open} onOpenChange={(o) => { if (o) { setChip(""); setPicked(""); setReason(""); setUndatedReason(""); r.reset(ticket.workBy ?? "in_house"); setErrors({}); } onOpenChange(o); }}>
      <DialogContent className={sheetLike}>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader><DialogTitle className="text-lg">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription></DialogHeader>
          <div className="space-y-2">
            <p id="expectedDoneOn-label" className="text-[15px] font-semibold">คาดว่าจะเสร็จ <span className="text-destructive">*</span></p>
            <div role="radiogroup" aria-labelledby="expectedDoneOn-label" aria-describedby="expectedDoneOn-error" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[...chips, { key: "pick", label: "เลือกวัน", day: picked }].map((c) => <button key={c.key} type="button" role="radio" aria-checked={chip === c.key}
                onClick={() => { setChip(c.key); clear("expectedDoneOn"); if (c.key === "pick") window.requestAnimationFrame(() => document.getElementById("expectedDoneOn")?.focus()); }}
                className={cn("min-h-15 rounded-lg border bg-card px-1 py-2 text-center leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  chip === c.key ? "border-primary bg-secondary/60 ring-1 ring-primary" : errors.expectedDoneOn ? "border-destructive" : "hover:border-primary/40")}>
                <b className="block text-[15px] font-semibold">{c.label}</b>
                <small className="text-[13px] text-muted-foreground">{c.key === "pick" ? (picked ? dayLabel(picked) : "จากปฏิทิน") : dayLabel(c.day)}</small>
              </button>)}
              {/* CR-072 (4): start without a date — reason required; the next update must give the date. */}
              {first && <button type="button" role="radio" aria-checked={undated}
                onClick={() => { setChip(UNDATED); clear("expectedDoneOn"); window.requestAnimationFrame(() => document.getElementById("undated-reason")?.focus()); }}
                className={cn("col-span-2 flex min-h-13 items-center gap-3 rounded-lg border border-dashed bg-card px-3 py-2 text-left leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-4",
                  undated ? "border-solid border-primary bg-secondary/60 ring-1 ring-primary" : errors.expectedDoneOn ? "border-destructive" : "hover:border-primary/40")}>
                <CalendarOff className={cn("size-5 shrink-0", undated ? "text-primary" : "text-muted-foreground")} aria-hidden />
                <span><b className="block text-[15px] font-semibold">ยังไม่สามารถระบุวันที่ได้</b>
                  <small className="text-[13px] text-muted-foreground">ใส่เหตุผล แล้วระบุวันที่ในการอัปเดตครั้งถัดไป</small></span>
              </button>}
            </div>
            {undated && <div className="space-y-2 pt-1"><label htmlFor="undated-reason" className="text-sm font-medium">เหตุผลที่ยังระบุวันที่ไม่ได้ <span className="text-destructive">*</span>{" "}
                <span className="text-xs font-normal text-muted-foreground">ผู้แจ้งเห็นข้อความนี้</span></label>
              <Textarea id="undated-reason" value={undatedReason} onChange={(e) => { setUndatedReason(e.target.value); clear("undatedReason"); }} maxLength={200} rows={2}
                placeholder="เช่น รอช่างภายนอกเข้าสำรวจหน้างานก่อน" aria-invalid={!!errors.undatedReason} aria-describedby="undatedReason-error" className="rounded-sm bg-card text-base" />
              <FieldError id="undatedReason-error" message={errors.undatedReason} /></div>}
            {chip === "pick" && <Input id="expectedDoneOn" type="date" min={today} value={picked} onChange={(e) => { setPicked(e.target.value); clear("expectedDoneOn"); }} aria-label="เลือกวันที่คาดว่าจะเสร็จ" aria-invalid={!!errors.expectedDoneOn} className="h-12 rounded-sm bg-card text-base" />}
            <FieldError id="expectedDoneOn-error" message={errors.expectedDoneOn} />
            {offReason && <p role="status" className="flex gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2.5 text-sm leading-6 text-warning">
              <CalendarX2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span><b className="font-semibold">{dayLabel(day, true)} เป็นวันหยุด ({offReason})</b> · เลือกได้ แต่ SLA นับเฉพาะวันทำการ (จันทร์–ศุกร์ ไม่รวมวันหยุด)</span></p>}
          </div>
          <RepairerFields r={r} errors={errors} clear={clear} heading="ประเภทผู้ดำเนินการซ่อม" />
          {!first && !dating && <div className="space-y-2"><label htmlFor="assess-reason" className="text-[15px] font-semibold">เหตุผลที่เลื่อน{" "}
            {reasonRequired ? <><span className="text-destructive">*</span> <span className="text-xs font-normal text-muted-foreground">ผู้แจ้งเห็นข้อความนี้</span></>
              : <span className="text-xs font-normal text-muted-foreground">ไม่บังคับ · ผู้แจ้งเห็นข้อความนี้</span>}</label>
            <Input id="assess-reason" value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} maxLength={100} placeholder="เช่น รออะไหล่" aria-invalid={!!errors.reason} aria-describedby="reason-error" className="h-12 rounded-sm bg-card text-base" />
            <FieldError id="reason-error" message={errors.reason} /></div>}
          <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}{first ? "เริ่มดำเนินการ" : dating ? "บันทึกวันที่" : "บันทึกวันใหม่"}</Button></DialogFooter>
        </form>
        {confirmDialog}
      </DialogContent>
    </FormDialog>
    <NewContractor r={r} clear={clear} />
  </>;
}

// ---- เปลี่ยนผู้ซ่อม / ระบุผู้ซ่อม (CR-064, #38): who does the work changes, the date stays; a timeline event for everyone ----

/** "ช่างของบริษัท · {name}" · "ช่างภายนอก · {shop}" · "จัดหาผ่าน CPO" — the repairer now (staff view). */
export function repairerLine(ticket: Pick<TicketDetail, "workBy" | "contractor" | "assignee">) {
  if (ticket.workBy === "cpo") return "จัดหาผ่าน CPO (ยังไม่ระบุผู้ซ่อม)";
  if (ticket.workBy === "contractor") return ["ช่างภายนอก", ticket.contractor?.name].filter(Boolean).join(" · ");
  if (ticket.workBy === "in_house") return ["ช่างของบริษัท", ticket.assignee?.name ?? "ยังไม่ระบุช่าง"].join(" · ");
  return "—";
}

function RepairerDialog({ ticket, open, onOpenChange, onDone, onStale }: DialogProps & { onStale: () => void }) {
  const cpo = ticket.workBy === "cpo";
  // From CPO the next step is naming who CPO found — usually a shop — so the picker starts on ช่างภายนอก.
  const r = useRepairer(ticket, open, cpo ? "contractor" : ticket.workBy ?? "in_house");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const clear = (name: string) => setErrors((e) => { const n = { ...e }; delete n[name]; return n; });
  const now = repairerLine(ticket);
  const action = cpo ? "ระบุผู้ซ่อม" : "เปลี่ยนผู้ซ่อม";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const local = r.check();
    if (Object.keys(local).length) { setErrors(local); return; }
    // CR-044: confirm before sending.
    if (!(await confirm({ title: `${action}?`, description: `จาก ${now} เป็น ${r.who()} · ผู้แจ้งและผู้ติดตามจะเห็นในความคืบหน้าของงาน`, action }))) return;
    setBusy(true); setErrors({});
    try { onDone(await changeRepairer(ticket.id, { ...r.request(), ...(reason.trim() ? { reason: reason.trim() } : {}) })); }
    catch (err) {
      const code = errorCode(err) ?? "";
      if (code === "ASSIGNEE_INVALID") { r.reloadTechnicians(); setErrors({ assigneeId: errorMessage(err) }); return; }
      const fields = fieldErrors(err, repairerFieldMessages);
      if (Object.keys(fields).length) { setErrors(fields); return; }
      toast.error(errorMessage(err));
      if (code === "CONTRACTOR_NOT_FOUND") r.setContractorId("");
      // The job moved on (result recorded, closed) or the right was taken away: refresh S07 so the button goes.
      if (["TICKET_CLOSED", "INVALID_STATE", "FORBIDDEN", "NOT_TECHNICIAN"].includes(code)) onStale();
    } finally { setBusy(false); }
  }
  return <>
    <FormDialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent className={sheetLike}>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader><DialogTitle className="text-lg">{action}</DialogTitle>
            <DialogDescription>{cpo ? "CPO ได้ผู้ซ่อมแล้ว เลือกช่างภายนอกหรือช่างของบริษัทที่จะเข้าซ่อม แล้วจึงบันทึกผลซ่อมได้" : "เปลี่ยนคนหรือร้านที่ซ่อมงานนี้"} · วันที่คาดว่าจะเสร็จไม่เปลี่ยน</DialogDescription></DialogHeader>
          <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-[13px] leading-5"><UserRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span><span className="text-muted-foreground">ตอนนี้ </span><b className="font-semibold">{now}</b>{ticket.expectedDoneOn && <span className="text-muted-foreground"> · คาดว่าจะเสร็จ {dayLabel(ticket.expectedDoneOn, true)}</span>}</span></p>
          <RepairerFields r={r} errors={errors} clear={clear} heading="ผู้ดำเนินการซ่อม" />
          <div className="space-y-2"><label htmlFor="repairer-reason" className="text-[15px] font-semibold">เหตุผล <span className="text-xs font-normal text-muted-foreground">ไม่บังคับ · ผู้แจ้งเห็นข้อความนี้</span></label>
            <Input id="repairer-reason" value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} maxLength={200}
              placeholder={cpo ? "เช่น CPO ได้ร้านแล้ว นัดเข้าซ่อมวันพฤหัส" : "เช่น ช่างเดิมลา ให้ช่างอีกคนรับงานต่อ"} aria-invalid={!!errors.reason} aria-describedby="repairer-reason-error" className="h-12 rounded-sm bg-card text-base" />
            <FieldError id="repairer-reason-error" message={errors.reason} /></div>
          <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}{action}</Button></DialogFooter>
        </form>
        {confirmDialog}
      </DialogContent>
    </FormDialog>
    <NewContractor r={r} clear={clear} />
  </>;
}

// ---- S10 as a sheet (CR-008) ----

function ResolveDialog({ ticket, open, onOpenChange, onDone }: DialogProps) {
  const rework = ticket.step === "reworking";
  return <FormDialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className={sheetLike}>
      <DialogHeader><DialogTitle className="text-lg">{rework ? "บันทึกผลการแก้ไข" : "บันทึกผลซ่อม"}</DialogTitle>
        <DialogDescription>ผู้แจ้งจะเห็นรูปหลังซ่อมต่อจากรูปก่อนซ่อม แล้วประเมินความพึงพอใจเพื่อปิดงาน</DialogDescription></DialogHeader>
      {open && <ResolveFields ticket={ticket} onDone={onDone} onStale={() => onOpenChange(false)}
        cancel={<DialogClose asChild><Button type="button" variant="outline" className="h-12">ยกเลิก</Button></DialogClose>} />}
    </DialogContent>
  </FormDialog>;
}

// ---- S08 ประเมินงานซ่อม (CR-012): stars start empty or at the star tapped on S07 (BR-F07-7); only the button submits ----

function ConfirmDialog({ ticket, open, initial, onOpenChange, onDone, onSendBack }: DialogProps & { initial: number; /** CR-066: absent while the send-back switch is off. */ onSendBack?: () => void }) {
  const [confirm, confirmDialog] = useConfirm();
  const [rating, setRating] = useState(initial);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // Reset each time the dialog opens (with the star tapped on the review card, if any).
  const [seen, setSeen] = useState({ open, initial });
  if (open !== seen.open || initial !== seen.initial) {
    setSeen({ open, initial });
    if (open) { setRating(initial); setComment(""); setErrors({}); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) { setErrors({ rating: "เลือกคะแนน 1–5 ดาวก่อน" }); return; }
    // CR-044: confirm before sending.
    if (!(await confirm({ title: `ยืนยันผลประเมิน ${rating} ดาว?`, description: "เมื่อยืนยันผลประเมิน งานนี้จะถูกปิด", action: "ยืนยันผลประเมิน" }))) return;
    setBusy(true); setErrors({});
    try { onDone(await confirmTicket(ticket.id, { rating, comment: comment.trim() || undefined })); }
    catch (err) { setErrors(handleError(err, () => onOpenChange(false))); }
    finally { setBusy(false); }
  }
  const place = ticketLocation(ticket);
  return <FormDialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className={cn(sheetLike, "sm:max-w-120")}>
      <form onSubmit={submit} noValidate>
        <DialogHeader><DialogTitle className="text-lg">ประเมินงานซ่อม</DialogTitle>
          <DialogDescription className="sr-only">เลือกคะแนน 1–5 ดาว แล้วกดยืนยันผลประเมิน งานนี้จะปิด</DialogDescription></DialogHeader>
        <div className="mt-4 flex items-center gap-2.5 rounded-lg bg-muted/60 p-3">
          <Wrench className="size-4.5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <b className="block truncate text-sm leading-5.5 font-medium">{ticketTitle(ticket)}</b>
            <span className="block truncate text-xs leading-5 text-muted-foreground">{place}{ticket.resolvedAt && ` · ซ่อมเสร็จ ${shortDate(ticket.resolvedAt, true)}`}</span>
          </div>
        </div>
        <div className="mt-6 text-center">
          <h3 id="rating-question" className="text-[17px] leading-6 font-semibold">คุณพอใจกับงานซ่อมครั้งนี้แค่ไหน?</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">เลือกคะแนนที่ตรงกับประสบการณ์ของคุณ</p>
        </div>
        <RatingScale value={rating} onChange={(n) => { setRating(n); setErrors({}); }} labelledBy="rating-question" describedBy="rating-feedback rating-error" />
        <p id="rating-feedback" aria-live="polite" className="mt-2 min-h-6 text-center text-sm leading-6">
          {rating ? <><b className="font-semibold tabular-nums">{rating} / 5</b> · {RATING_LABELS[rating]}</> : <span className="text-muted-foreground">ยังไม่ได้เลือกคะแนน</span>}
        </p>
        <div className="flex justify-center"><FieldError id="rating-error" message={errors.rating} /></div>
        {rating > 0 && rating <= 2 && onSendBack && <div className="mt-3 flex gap-2.5 rounded-lg border border-warning/25 bg-warning/10 px-3.5 py-3 text-sm leading-6 text-warning">
          <Info className="mt-1 size-4 shrink-0" aria-hidden />
          <p>ยังไม่เรียบร้อยใช่ไหม? ถ้ายังมีปัญหา ส่งกลับให้แก้แทนได้ ช่างจะกลับมาแก้ในงานเดิม<br />
            <Button type="button" variant="link" className="h-9 px-0 font-semibold" onClick={onSendBack}>ส่งกลับให้แก้แทน</Button></p>
        </div>}
        <div className="mt-5 space-y-2">
          <label htmlFor="rating-comment" className="flex items-baseline justify-between gap-2 text-sm font-medium">มีอะไรอยากบอกเราเพิ่มเติม? <span className="text-xs font-normal text-muted-foreground">ไม่บังคับ</span></label>
          <Textarea id="rating-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={3} placeholder="เช่น ซ่อมเรียบร้อย ช่างอธิบายวิธีดูแลได้ชัดเจน" aria-describedby="comment-error" className="min-h-24 rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="comment-error" message={errors.comment} />
        </div>
        <div className="mt-5">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-3.5 shrink-0" aria-hidden />เมื่อยืนยันผลประเมิน งานนี้จะถูกปิด</p>
          <Button type="submit" disabled={busy || !rating} className="mt-3 h-12 w-full">{busy && <Loader2 className="animate-spin" aria-hidden />}ยืนยันผลประเมิน{!busy && <ArrowRight aria-hidden />}</Button>
        </div>
      </form>
      {confirmDialog}
    </DialogContent>
  </FormDialog>;
}

/** 1–5 radio group with a roving tab stop (arrows / Home / End). Never preselected (BR-F07-7). */
function RatingScale({ value, onChange, labelledBy, describedBy }: { value: number; onChange: (n: number) => void; labelledBy: string; describedBy: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(e: React.KeyboardEvent, n: number) {
    const next = e.key === "Home" ? 1 : e.key === "End" ? 5
      : e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(5, n + 1) : e.key === "ArrowLeft" || e.key === "ArrowDown" ? Math.max(1, n - 1) : 0;
    if (!next) return;
    e.preventDefault(); onChange(next); refs.current[next - 1]?.focus();
  }
  return <div role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy} className="mt-4 flex justify-center gap-1 sm:gap-2.5">
    {[1, 2, 3, 4, 5].map((n) => <button key={n} ref={(el) => { refs.current[n - 1] = el; }} type="button" role="radio" aria-checked={value === n}
      aria-label={`${n} ดาว · ${RATING_LABELS[n]}`} tabIndex={n === (value || 1) ? 0 : -1} onClick={() => onChange(n)} onKeyDown={(e) => onKey(e, n)}
      className={cn("flex min-h-17.5 w-13 flex-col items-center justify-center gap-1 rounded-lg border outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:w-14",
        value === n ? "border-border bg-muted" : "border-transparent")}>
      <Star className={cn("size-7.5 transition-colors", n <= value ? "fill-gold text-gold" : "text-muted-foreground/60")} strokeWidth={1.5} aria-hidden />
      <span className="text-xs text-muted-foreground tabular-nums">{n}</span>
    </button>)}
  </div>;
}

// ---- S08 ส่งกลับให้แก้: reason required, photos optional ----

function SendBackDialog({ ticket, open, onOpenChange, onDone }: DialogProps) {
  const [confirm, confirmDialog] = useConfirm();
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [clip, setClip] = useState<ClipItem | null>(null); // CR-099
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  /** `กำลังส่งรูป {n}/{m}…` while the submit uploads the kept photos (CR-026 A1). */
  const [sending, setSending] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) { setErrors({ reason: "กรุณาบอกสิ่งที่ยังไม่เรียบร้อย" }); return; }
    const wait = photoBlocker(photos);
    if (wait) { setErrors({ photoIds: wait }); return; }
    const clipWait = clipBlocker(clip);
    if (clipWait) { setErrors({ videoId: clipWait }); return; }
    // CR-044: confirm before sending.
    if (!(await confirm({ title: "ส่งกลับให้ช่างแก้ไข?", description: `${tech ? `ช่าง ${tech}` : "ช่าง"}จะกลับมาแก้ในงานเดิม`, action: "ส่งกลับให้แก้" }))) return;
    setBusy(true); setErrors({});
    let photoIds: string[];
    try {
      // CR-026 A1: the photos go up only now (#3), then #9 attaches them.
      [photoIds] = await uploadKeptPhotos([{ items: photos, onChange: setPhotos }], (n, m) => setSending(`กำลังส่งรูป ${n}/${m}…`));
    } catch {
      setErrors({ photoIds: "ส่งไม่สำเร็จ ลองอีกครั้ง" }); setSending(""); setBusy(false); return;
    }
    setSending("");
    const sent = await sendClip(clip, setClip, setSending);
    if (sent.error !== undefined) { setErrors({ videoId: sent.error }); setBusy(false); return; }
    try { onDone(await sendBackTicket(ticket.id, { reason: reason.trim(), photoIds, videoId: sent.id })); setPhotos([]); setClip(null); }
    catch (err) {
      if (errorCode(err) === "PHOTO_NOT_FOUND") setPhotos(forgetUploads);
      if (errorCode(err) === "VIDEO_NOT_FOUND") setClip(forgetClip);
      setErrors(handleError(err, () => onOpenChange(false)));
    }
    finally { setBusy(false); }
  }
  const tech = ticket.technician?.name;
  return <FormDialog open={open} onOpenChange={(o) => { if (o) { setReason(""); setErrors({}); } onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader><DialogTitle className="text-lg">ส่งกลับให้ช่างแก้ไข</DialogTitle>
          <DialogDescription>งานจะกลับไปให้{tech ? `ช่าง${tech}` : "ช่าง"}แก้ในงานเดิม ไม่ต้องแจ้งใหม่</DialogDescription></DialogHeader>
        <div className="space-y-2"><label htmlFor="reason" className="text-[15px] font-semibold">ยังพบปัญหาอะไร <span className="text-destructive">*</span></label>
          <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="เช่น ยังมีน้ำหยดเมื่อเปิดแอร์นานๆ" aria-invalid={!!errors.reason} aria-describedby="reason-error" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="reason-error" message={errors.reason} /></div>
        <div className="space-y-2"><p className="text-[15px] font-semibold">รูปประกอบ <span className="text-xs font-normal text-muted-foreground">ไม่บังคับ</span></p>
          <PhotoPicker value={photos} onChange={setPhotos} disabled={busy} invalid={!!errors.photoIds} />
          <FieldError id="photoIds-error" message={errors.photoIds} /></div>
        <ClipField value={clip} onChange={setClip} disabled={busy} error={errors.videoId} id="send-back-video" />
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}{sending || "ส่งกลับให้แก้"}</Button></DialogFooter>
      </form>
      {confirmDialog}
    </DialogContent>
  </FormDialog>;
}

// ---- อัปเดตความคืบหน้า (CR-059): message required (1–500), photos optional (0–5); everyone who sees the ticket reads it ----

function ProgressDialog({ ticket, open, onOpenChange, onDone, onStale }: DialogProps & { onStale: () => void }) {
  const [confirm, confirmDialog] = useConfirm();
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [clip, setClip] = useState<ClipItem | null>(null); // CR-099
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  /** `กำลังส่งรูป {n}/{m}…` while the submit uploads the kept photos (CR-026 A1). */
  const [sending, setSending] = useState("");
  const reset = () => { setNote(""); setPhotos([]); setClip(null); setErrors({}); };
  const rework = ticket.step === "reworking";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const local: Record<string, string> = {};
    if (!note.trim()) local.note = "กรุณาเขียนความคืบหน้า";
    const wait = photoBlocker(photos);
    if (wait) local.photoIds = wait;
    const clipWait = clipBlocker(clip);
    if (clipWait) local.videoId = clipWait;
    if (Object.keys(local).length) { setErrors(local); if (local.note) document.getElementById("progress-note")?.focus(); return; }
    // CR-044: confirm before sending — an update cannot be edited or deleted afterwards.
    if (!(await confirm({ title: "ส่งอัปเดตความคืบหน้า?", description: "ผู้แจ้งและผู้ติดตามจะเห็นทันที แก้ไขหรือลบภายหลังไม่ได้", action: "ส่งอัปเดต" }))) return;
    setBusy(true); setErrors({});
    let photoIds: string[];
    try {
      // CR-026 A1: the photos go up only now (#3), then #37 attaches them.
      [photoIds] = await uploadKeptPhotos([{ items: photos, onChange: setPhotos }], (n, m) => setSending(`กำลังส่งรูป ${n}/${m}…`));
    } catch {
      setErrors({ photoIds: "ส่งไม่สำเร็จ ลองอีกครั้ง" }); setSending(""); setBusy(false); return;
    }
    setSending("");
    const sent = await sendClip(clip, setClip, setSending);
    if (sent.error !== undefined) { setErrors({ videoId: sent.error }); setBusy(false); return; }
    try { onDone(await updateProgress(ticket.id, { note: note.trim(), photoIds, videoId: sent.id })); reset(); }
    catch (err) {
      if (errorCode(err) === "PHOTO_NOT_FOUND") setPhotos(forgetUploads);
      if (errorCode(err) === "VIDEO_NOT_FOUND") setClip(forgetClip);
      const fields = fieldErrors(err, progressFieldMessages);
      if (Object.keys(fields).length) setErrors(fields);
      else {
        toast.error(errorMessage(err));
        // The job moved on (result recorded, closed) or the right was taken away: refresh S07 so the button goes.
        if (["TICKET_CLOSED", "INVALID_STATE", "FORBIDDEN"].includes(errorCode(err) ?? "")) { reset(); onStale(); }
      }
    }
    finally { setBusy(false); }
  }
  return <FormDialog open={open} onOpenChange={(o) => { if (busy) return; if (!o) reset(); onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <DialogHeader><DialogTitle className="text-lg">อัปเดตความคืบหน้า</DialogTitle>
          <DialogDescription>{rework ? "บอกผู้แจ้งว่าการแก้ไขตามที่ส่งกลับไปถึงไหนแล้ว" : "บอกผู้แจ้งว่างานซ่อมไปถึงไหนแล้ว เช่น สั่งอะไหล่ รอช่างภายนอก หรือซ่อมไปแล้วบางส่วน"}</DialogDescription></DialogHeader>
        <div className="space-y-2">
          <label htmlFor="progress-note" className="flex items-baseline justify-between gap-2 text-[15px] font-semibold">
            <span>ความคืบหน้าล่าสุด <span className="text-destructive">*</span></span>
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{note.length}/500</span>
          </label>
          <Textarea id="progress-note" value={note} onChange={(e) => { setNote(e.target.value); setErrors((x) => { const n = { ...x }; delete n.note; return n; }); }} maxLength={500} rows={4}
            placeholder="เช่น สั่งอะไหล่คอมเพรสเซอร์แล้ว คาดว่าของถึงวันพฤหัส จะเข้าเปลี่ยนให้ทันที" aria-invalid={!!errors.note} aria-describedby="progress-note-error"
            className="min-h-28 rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="progress-note-error" message={errors.note} />
        </div>
        <div className="space-y-2">
          <p className="text-[15px] font-semibold">รูปประกอบ <span className="text-xs font-normal text-muted-foreground">ไม่บังคับ · สูงสุด 5 รูป</span></p>
          <PhotoPicker value={photos} onChange={setPhotos} disabled={busy} invalid={!!errors.photoIds} id="progress-photos" describedBy="progress-photos-error progress-photo-hint" />
          <p id="progress-photo-hint" className="text-[13px] text-muted-foreground">เช่น จุดที่กำลังซ่อม อะไหล่ที่สั่ง หรือสภาพหน้างานตอนนี้</p>
          <FieldError id="progress-photos-error" message={errors.photoIds} />
        </div>
        <ClipField value={clip} onChange={setClip} disabled={busy} error={errors.videoId} id="progress-video" />
        <p className="flex items-start gap-2 rounded-lg bg-secondary/60 px-3 py-2.5 text-[13px] leading-5 text-secondary-foreground">
          <Eye className="mt-0.5 size-4 shrink-0" aria-hidden />ผู้แจ้งและผู้ติดตามจะเห็นข้อความและรูปนี้ใน &ldquo;ความคืบหน้าของงาน&rdquo; ส่งแล้วแก้ไขหรือลบไม่ได้</p>
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}{sending || "ส่งอัปเดต"}</Button></DialogFooter>
      </form>
      {confirmDialog}
    </DialogContent>
  </FormDialog>;
}

// ---- ปิดงานทีม (CR-079): an open team job — what the team did (1–500) + 1–5 after photos (BR-F04-2) ----

function TeamCloseDialog({ ticket, open, onOpenChange, onDone, onStale }: DialogProps & { onStale: () => void }) {
  const [confirm, confirmDialog] = useConfirm();
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [clip, setClip] = useState<ClipItem | null>(null); // CR-099
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState("");
  const reset = () => { setNote(""); setPhotos([]); setClip(null); setErrors({}); };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const local: Record<string, string> = {};
    if (!note.trim()) local.note = "กรุณาบอกสิ่งที่ทีมทำ";
    const wait = photoBlocker(photos);
    if (wait) local.photoIds = wait;
    else if (!photos.length) local.photoIds = "แนบรูปหลังทำอย่างน้อย 1 รูป";
    const clipWait = clipBlocker(clip);
    if (clipWait) local.videoId = clipWait;
    if (Object.keys(local).length) { setErrors(local); if (local.note) document.getElementById("team-close-note")?.focus(); return; }
    if (!(await confirm({ title: "ปิดงานทีม?", description: "งานจะปิดและนับเป็นผลงานของทีม หากต้องใช้ช่างภายหลัง ส่งต่อให้ช่างได้จากหน้านี้", action: "ปิดงาน" }))) return;
    setBusy(true); setErrors({});
    let photoIds: string[];
    try {
      [photoIds] = await uploadKeptPhotos([{ items: photos, onChange: setPhotos }], (n, m) => setSending(`กำลังส่งรูป ${n}/${m}…`));
    } catch {
      setErrors({ photoIds: "ส่งไม่สำเร็จ ลองอีกครั้ง" }); setSending(""); setBusy(false); return;
    }
    setSending("");
    const sent = await sendClip(clip, setClip, setSending);
    if (sent.error !== undefined) { setErrors({ videoId: sent.error }); setBusy(false); return; }
    try { onDone(await teamCloseTicket(ticket.id, { note: note.trim(), photoIds, videoId: sent.id })); reset(); }
    catch (err) {
      if (errorCode(err) === "PHOTO_NOT_FOUND") setPhotos(forgetUploads);
      if (errorCode(err) === "VIDEO_NOT_FOUND") setClip(forgetClip);
      const fields = fieldErrors(err, teamCloseFieldMessages);
      if (Object.keys(fields).length) setErrors(fields);
      else {
        toast.error(errorMessage(err));
        if (["TICKET_CLOSED", "NOT_TEAM_WORKING", "FORBIDDEN"].includes(errorCode(err) ?? "")) { reset(); onStale(); }
      }
    }
    finally { setBusy(false); }
  }
  return <FormDialog open={open} onOpenChange={(o) => { if (busy) return; if (!o) reset(); onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <DialogHeader><DialogTitle className="text-lg">ปิดงานทีม</DialogTitle>
          <DialogDescription>{ticket.ticketNo} · บันทึกสิ่งที่ทีมทำและแนบรูปหลังทำ แล้วงานจะปิดเป็นผลงานของทีม</DialogDescription></DialogHeader>
        <div className="space-y-2">
          <label htmlFor="team-close-note" className="flex items-baseline justify-between gap-2 text-[15px] font-semibold">
            <span>สิ่งที่ทีมทำ <span className="text-destructive">*</span></span>
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{note.length}/500</span>
          </label>
          <Textarea id="team-close-note" value={note} onChange={(e) => { setNote(e.target.value); setErrors((x) => { const n = { ...x }; delete n.note; return n; }); }} maxLength={500} rows={4}
            placeholder="เช่น เช็ดพื้นและวางป้ายระวังลื่นแล้ว" aria-invalid={!!errors.note} aria-describedby="team-close-note-error"
            className="min-h-28 rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="team-close-note-error" message={errors.note} />
        </div>
        <div className="space-y-2">
          <p className="text-[15px] font-semibold">รูปหลังทำ <span className="text-destructive">*</span> <span className="text-xs font-normal text-muted-foreground">อย่างน้อย 1 รูป · สูงสุด 5 รูป</span></p>
          <PhotoPicker value={photos} onChange={(v) => { setPhotos(v); setErrors((x) => { const n = { ...x }; delete n.photoIds; return n; }); }} disabled={busy} invalid={!!errors.photoIds} id="team-close-photos" describedBy="team-close-photos-error" />
          <FieldError id="team-close-photos-error" message={errors.photoIds} />
        </div>
        <ClipField value={clip} onChange={setClip} disabled={busy} error={errors.videoId} id="team-close-video" />
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCheck aria-hidden />}{sending || "ปิดงานทีม"}</Button></DialogFooter>
      </form>
      {confirmDialog}
    </DialogContent>
  </FormDialog>;
}

// ---- ปิดงาน (F08-B, _common.md §7) — admin, from S07 and S11 ----

export const CLOSED_TOAST = "ปิดงานแล้ว";

/** F05: the same team ticket returns to the technician, with its history intact. */
export function HandoverDialog({ ticket, open, onOpenChange, onDone, onStale }: {
  ticket: { id: string; ticketNo: string }; open: boolean; onOpenChange: (open: boolean) => void;
  onDone: (ticket: TicketDetail) => void; onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); event.stopPropagation();
    if (sending.current) return;
    if (!reason.trim()) { setError("กรุณาใส่เหตุผล"); field.current?.focus(); return; }
    sending.current = true; setBusy(true); setError("");
    try { onDone(await handoverTicket(ticket.id, { reason: reason.trim() })); }
    catch (err) {
      const errors = fieldErrors(err, handoverFieldMessages);
      if (errors.reason) { setError(errors.reason); field.current?.focus(); }
      else { toast.error(errorMessage(err)); if (errorCode(err) === "NOT_TEAM_HANDLED") onStale(); }
    } finally { sending.current = false; setBusy(false); }
  }
  return <FormDialog open={open} onOpenChange={value => { if (!sending.current) onOpenChange(value); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader><DialogTitle>ส่งต่องานนี้ให้ช่าง?</DialogTitle><DialogDescription>งานเดิม เลขเดิม จะส่งกลับไปที่ช่าง รอช่างกำหนดวันเสร็จ</DialogDescription></DialogHeader>
        <p className="text-sm text-muted-foreground">{ticket.ticketNo}</p>
        <div className="space-y-2">
          <label htmlFor="handover-reason" className="text-sm font-semibold">เหตุผลที่ส่งต่อ <span className="text-destructive">*</span></label>
          <Textarea ref={field} id="handover-reason" value={reason} disabled={busy} onChange={event => { setReason(event.target.value); setError(""); }} maxLength={500} rows={4}
            placeholder="เช่น ทีมเช็ดแล้วแต่ยังมีน้ำซึมจากฝ้า" aria-invalid={!!error} aria-describedby="handover-reason-error" />
          <FieldError id="handover-reason-error" message={error} />
        </div>
        <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}ส่งต่อให้ช่าง</Button></DialogFooter>
      </form>
    </DialogContent>
  </FormDialog>;
}

/** Admin closes any open ticket with a reason (1–500). Stale ticket (already closed) → toast + close the dialog. */
export function CloseTicketDialog({ ticket, open, onOpenChange, onDone }: { ticket: { id: string; ticketNo: string }; open: boolean; onOpenChange: (open: boolean) => void; onDone: (t: TicketDetail) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!reason.trim()) { setError("กรุณาใส่เหตุผล"); return; }
    setBusy(true); setError("");
    try { onDone(await closeTicket(ticket.id, { reason: reason.trim() })); }
    catch (err) {
      const fields = fieldErrors(err, { reason: { REQUIRED: "กรุณาใส่เหตุผล", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" } });
      if (fields.reason) setError(fields.reason);
      else { toast.error(errorMessage(err)); if (errorCode(err) === "TICKET_CLOSED") onOpenChange(false); }
    } finally { setBusy(false); }
  }
  return <FormDialog open={open} onOpenChange={(o) => { if (o) { setReason(""); setError(""); } if (!busy) onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader><DialogTitle className="text-lg">ปิดงาน {ticket.ticketNo}?</DialogTitle>
          <DialogDescription>งานจะปิดทันทีโดยไม่ต้องรอตรวจรับ ผู้แจ้ง ผู้ติดตาม และช่างจะเห็นสถานะปิดแล้วในหน้างาน</DialogDescription></DialogHeader>
        <div className="space-y-2"><label htmlFor="close-reason" className="text-[15px] font-semibold">เหตุผลที่ปิดงาน <span className="text-destructive">*</span></label>
          <Textarea id="close-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="เช่น ส่งเรื่องเปลี่ยนเครื่องใหม่ผ่านฝ่ายจัดซื้อแล้ว"
            aria-invalid={!!error} aria-describedby="close-reason-error" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="close-reason-error" message={error} /></div>
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" variant="destructive" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}ปิดงาน</Button></DialogFooter>
      </form>
    </DialogContent>
  </FormDialog>;
}

"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeftRight, Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { acceptTransfer, cancelTransfer, declineTransfer, getTransferTargets, transferTicket } from "../api";
import { errorCode, errorMessage, fieldErrors } from "../errors";
import type { TicketDetail, TicketTransfer, TransferTarget } from "../types";
import { dateTime } from "./ticket-presentation";

// CR-065 (F32) โยกงาน — Admin only; which buttons show comes from `allowedActions` (S07) or the row (S11):
//   send  → `โยกงาน` dialog (Admin + reason) → confirm → waits for the receiver
//   receiver → `รับงาน` (confirm) · `ไม่รับ` (reason) · sender → `ยกเลิกการโยก` (confirm)
// Every result returns the fresh TicketDetail; a stale move (decided meanwhile) → toast + `onStale` (refetch).

type Ticket = { id: string; ticketNo: string; pendingTransfer?: TicketTransfer | null };
type Open = { kind: "send"; ticket: Ticket } | { kind: "decline"; ticket: Ticket } | null;
const sheetLike = "top-auto bottom-0 max-h-[92dvh] w-full max-w-none translate-y-0 overflow-y-auto rounded-b-none rounded-t-xl sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-xl";
const STALE = new Set(["TRANSFER_NOT_PENDING", "TRANSFER_PENDING", "TICKET_CLOSED", "NOT_TRANSFER_TARGET", "NOT_TRANSFER_SENDER"]);

/** `ticket` = the S07 ticket; S11 passes the row to each call instead. */
export function useTransferActions(ticket: Ticket | null, onDone: (t: TicketDetail) => void, onStale: () => void) {
  const [open, setOpen] = useState<Open>(null);
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState(false);

  const fail = (err: unknown) => { toast.error(errorMessage(err)); if (STALE.has(errorCode(err) ?? "")) onStale(); };

  async function accept(t: Ticket | null = ticket) {
    const ticket = t;
    if (!ticket || busy) return;
    const ok = await confirm({ title: "รับงานนี้?", description: `คุณจะเป็น Admin ผู้ดูแลงาน ${ticket.ticketNo} และได้รับอีเมลอัปเดตของงานนี้แทน Admin คนอื่น`, action: "ยืนยันรับงาน" });
    if (!ok) return;
    setBusy(true);
    try { onDone(await acceptTransfer(ticket.id)); toast.success("รับงานแล้ว คุณเป็นผู้ดูแลงานนี้"); } catch (err) { fail(err); } finally { setBusy(false); }
  }
  async function cancel(t: Ticket | null = ticket) {
    const ticket = t;
    if (!ticket || busy) return;
    const ok = await confirm({ title: "ยกเลิกการโยกงาน?", description: `${ticket.pendingTransfer?.to.name ?? "ผู้รับ"} จะได้รับอีเมลว่ายกเลิกแล้ว`, action: "ยกเลิกการโยก", cancel: "ไม่ยกเลิก", destructive: true });
    if (!ok) return;
    setBusy(true);
    try { onDone(await cancelTransfer(ticket.id)); toast.success("ยกเลิกการโยกงานแล้ว"); } catch (err) { fail(err); } finally { setBusy(false); }
  }

  const close = (o: boolean) => { if (!o) setOpen(null); };
  const from = open?.ticket.pendingTransfer?.from.name ?? "ผู้โยก";
  const dialogs = <>
    {open?.kind === "send" && <SendDialog ticket={open.ticket} confirm={confirm} onOpenChange={close}
      onDone={(t, to) => { setOpen(null); onDone(t); toast.success(`โยกงานแล้ว รอ ${to} รับงาน`); }} onStale={() => { setOpen(null); onStale(); }} />}
    {open?.kind === "decline" && <DeclineDialog ticket={open.ticket} from={from} onOpenChange={close}
      onDone={(t) => { setOpen(null); onDone(t); toast.success(`ไม่รับงานแล้ว แจ้ง ${from} ทางอีเมลแล้ว`); }} onStale={() => { setOpen(null); onStale(); }} />}
    {confirmDialog}
  </>;
  return {
    busy,
    send: (t: Ticket | null = ticket) => { if (t) setOpen({ kind: "send", ticket: t }); },
    decline: (t: Ticket | null = ticket) => { if (t) setOpen({ kind: "decline", ticket: t }); },
    accept, cancel, dialogs,
  };
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} role="alert" className="flex items-start gap-1 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{message}</p>;
}

type Confirm = ReturnType<typeof useConfirm>[0];

/** `โยกงานให้ Admin คนอื่น`: pick an Admin (#39) + reason → confirm → #40. */
function SendDialog({ ticket, confirm, onOpenChange, onDone, onStale }: { ticket: Ticket; confirm: Confirm; onOpenChange: (o: boolean) => void; onDone: (t: TicketDetail, to: string) => void; onStale: () => void }) {
  const [targets, setTargets] = useState<TransferTarget[]>();
  const [loadError, setLoadError] = useState(false);
  const [toId, setToId] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ toUserId?: string; reason?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    getTransferTargets(ticket.id).then((t) => { if (live) setTargets(t); }, () => { if (live) setLoadError(true); });
    return () => { live = false; };
  }, [ticket.id]);
  const target = targets?.find((t) => t.id === toId);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const next = { toUserId: toId ? undefined : "เลือก Admin ที่จะโยกงานให้", reason: reason.trim() ? undefined : "กรุณาใส่เหตุผลที่โยกงาน" };
    setErrors(next);
    if (next.toUserId || next.reason || !target) return;
    const ok = await confirm({ title: `โยกงานนี้ให้ ${target.name}?`, description: `${target.name} จะได้รับอีเมลและต้องกดรับงานก่อน งานจึงจะย้ายไป`, action: "โยกงาน" });
    if (!ok) return;
    setBusy(true);
    try { onDone(await transferTicket(ticket.id, { toUserId: toId, reason: reason.trim() }), target.name); }
    catch (err) {
      const fields = fieldErrors(err, { toUserId: { REQUIRED: "เลือก Admin ที่จะโยกงานให้", INVALID: "เลือก Admin ที่จะโยกงานให้" }, reason: { REQUIRED: "กรุณาใส่เหตุผลที่โยกงาน", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" } });
      if (Object.keys(fields).length) setErrors(fields);
      else { toast.error(errorMessage(err)); if (errorCode(err) === "TRANSFER_TARGET_INVALID") { setToId(""); getTransferTargets(ticket.id).then(setTargets, () => setLoadError(true)); } else if (STALE.has(errorCode(err) ?? "")) onStale(); }
    } finally { setBusy(false); }
  }

  return <FormDialog open onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader><DialogTitle className="text-lg">โยกงานให้ Admin คนอื่น</DialogTitle>
          <DialogDescription>{ticket.ticketNo} · งานจะยังอยู่กับผู้ดูแลเดิมจนกว่าผู้รับจะกดรับงาน</DialogDescription></DialogHeader>
        <fieldset className="space-y-2" aria-describedby="transfer-to-error">
          <legend className="text-[15px] font-semibold">โยกให้ <span className="text-destructive">*</span></legend>
          {loadError ? <p className="text-sm text-destructive">โหลดรายชื่อ Admin ไม่สำเร็จ ปิดแล้วลองอีกครั้ง</p>
            : !targets ? <div className="space-y-2" aria-busy>{[0, 1].map((i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />)}</div>
            : !targets.length ? <p className="rounded-lg border border-dashed px-3.5 py-3 text-sm text-muted-foreground">ไม่มี Admin คนอื่นให้โยกงาน</p>
            : <div role="radiogroup" aria-label="Admin ที่จะโยกงานให้" className="max-h-72 space-y-2 overflow-y-auto">
              {targets.map((t) => <label key={t.id} className={cn("flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                toId === t.id ? "border-primary bg-secondary" : "hover:border-primary/40")}>
                <input type="radio" name="transfer-to" value={t.id} checked={toId === t.id} onChange={() => { setToId(t.id); setErrors((x) => ({ ...x, toUserId: undefined })); }} className="mt-1 size-4 accent-primary" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t.name}</span>
                  <span className="block text-[13px] leading-5 text-muted-foreground">{[t.department, t.categories.length ? `ดูแล ${t.categories.map((c) => c.name).join(", ")}` : "ยังไม่มีหมวดที่ดูแล"].filter(Boolean).join(" · ")}</span>
                </span>
              </label>)}
            </div>}
          <FieldError id="transfer-to-error" message={errors.toUserId} />
        </fieldset>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between"><label htmlFor="transfer-reason" className="text-[15px] font-semibold">เหตุผล <span className="text-destructive">*</span></label>
            <span className="text-xs text-muted-foreground" aria-hidden>{[...reason].length}/500</span></div>
          <Textarea id="transfer-reason" value={reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} maxLength={500} rows={3}
            placeholder="เช่น งานแอร์อยู่ในหมวดที่คุณดูแล" aria-invalid={!!errors.reason} aria-describedby="transfer-reason-error" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="transfer-reason-error" message={errors.reason} />
        </div>
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" disabled={busy || !targets?.length}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowLeftRight aria-hidden />}โยกงาน</Button></DialogFooter>
      </form>
    </DialogContent>
  </FormDialog>;
}

/** `ไม่รับงานนี้`: reason → #42. */
function DeclineDialog({ ticket, from, onOpenChange, onDone, onStale }: { ticket: Ticket; from: string; onOpenChange: (o: boolean) => void; onDone: (t: TicketDetail) => void; onStale: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!reason.trim()) { setError("กรุณาใส่เหตุผลที่ไม่รับ"); return; }
    setBusy(true); setError("");
    try { onDone(await declineTransfer(ticket.id, { reason: reason.trim() })); }
    catch (err) {
      const fields = fieldErrors(err, { reason: { REQUIRED: "กรุณาใส่เหตุผลที่ไม่รับ", TOO_LONG: "ไม่เกิน 500 ตัวอักษร" } });
      if (fields.reason) setError(fields.reason);
      else { toast.error(errorMessage(err)); if (STALE.has(errorCode(err) ?? "")) onStale(); }
    } finally { setBusy(false); }
  }
  return <FormDialog open onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
    <DialogContent className={sheetLike}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader><DialogTitle className="text-lg">ไม่รับงานนี้</DialogTitle>
          <DialogDescription>{ticket.ticketNo} · งานจะอยู่กับผู้ดูแลเดิม และ {from} จะได้รับอีเมลพร้อมเหตุผล</DialogDescription></DialogHeader>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between"><label htmlFor="decline-reason" className="text-[15px] font-semibold">เหตุผลที่ไม่รับ <span className="text-destructive">*</span></label>
            <span className="text-xs text-muted-foreground" aria-hidden>{[...reason].length}/500</span></div>
          <Textarea id="decline-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} maxLength={500} rows={3}
            placeholder="เช่น หมวดนี้ไม่ได้อยู่ในความดูแลของฉัน" aria-invalid={!!error} aria-describedby="decline-reason-error" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
          <FieldError id="decline-reason-error" message={error} />
        </div>
        <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
          <Button type="submit" variant="destructive" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden />}ไม่รับงาน</Button></DialogFooter>
      </form>
    </DialogContent>
  </FormDialog>;
}

/**
 * S07: the waiting move, on top of the next-action band. Receiver: highlighted, `ไม่รับ` + `รับงาน`;
 * sender: `ยกเลิกการโยก`; other Admins: the line only.
 */
export function TransferStrip({ ticket, actions }: { ticket: TicketDetail; actions: ReturnType<typeof useTransferActions> }) {
  const t = ticket.pendingTransfer;
  if (!t) return null;
  const allowed = new Set(ticket.allowedActions);
  const mine = allowed.has("accept_transfer");
  return <section aria-labelledby="transfer-title" className={cn("flex flex-col gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center sm:gap-5 sm:px-7",
    mine ? "border-primary/25 bg-secondary" : "bg-muted/30")}>
    <span aria-hidden className={cn("hidden size-10 shrink-0 place-items-center rounded-lg sm:grid", mine ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><ArrowLeftRight className="size-5" /></span>
    <div className="min-w-0 flex-1">
      <h2 id="transfer-title" className="text-[15px] leading-6 font-semibold">
        {mine ? `${t.from.name} โยกงานนี้มาให้คุณ` : `รอ ${t.to.name} รับงาน`}
        <span className="font-normal text-muted-foreground"> · {mine ? "" : "โยกเมื่อ "}{dateTime(t.at)}</span>
      </h2>
      <p className="mt-0.5 text-sm leading-5.5 text-muted-foreground wrap-break-word">
        {!mine && !allowed.has("cancel_transfer") && <>โยกโดย {t.from.name} · </>}เหตุผล: {t.reason}</p>
    </div>
    {mine && <div className="flex shrink-0 flex-wrap gap-2 max-sm:[&>*]:flex-1">
      {allowed.has("decline_transfer") && <Button type="button" variant="outline" className="h-11" disabled={actions.busy} onClick={() => actions.decline()}><X aria-hidden />ไม่รับ</Button>}
      <Button type="button" className="h-11" disabled={actions.busy} onClick={() => actions.accept()}>{actions.busy ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}รับงาน</Button>
    </div>}
    {allowed.has("cancel_transfer") && <Button type="button" variant="outline" className="h-11 shrink-0 max-sm:w-full" disabled={actions.busy} onClick={() => actions.cancel()}>ยกเลิกการโยก</Button>}
  </section>;
}

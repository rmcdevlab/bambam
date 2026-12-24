"use client";

/* eslint-disable @next/next/no-img-element -- Authenticated API paths and blob previews require plain images (HANDOFF). */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, HardHat, Loader2, Lock, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/shared/confirm-action";
import { useUnsavedGuard } from "@/components/shared/use-unsaved-guard";
import { PageHeader } from "@/components/shared/page-header";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { ForbiddenState } from "@/components/shared/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { initials } from "@/lib/platform/roles";
import { cn } from "@/lib/utils";
import { getContractor, MAX_PHOTOS, resolveTicket } from "../api";
import { errorCode, errorMessage, fieldErrors, resolveFieldMessages } from "../errors";
import type { Contractor, CostType, TicketDetail } from "../types";
import { PhotoLightbox } from "./photo-gallery";
import { forgetUploads, photoBlocker, PhotoListLightbox, PhotoTile, uploadKeptPhotos, usePhotoList, type PhotoItem } from "./photo-picker";
import { clipBlocker, ClipField, forgetClip, sendClip, type ClipItem } from "./video-picker";
import { StarInput } from "./star-input";
import { COST_LABELS, ticketHref, ticketTitle } from "./ticket-presentation";
import { TicketFailure, TicketSkeleton } from "./ticket-ui";
import { useTicket } from "./use-ticket";

// S10 บันทึกผลซ่อม (CR-005, CR-006, CR-008): after photos + what was done. Opened as a sheet from the
// S07 action card; this page stays for direct links. Who does the work was set in S17; for a
// contractor job the technician rates the contractor here (BR-F21-4, BR-F24-3). CR-034: a card at the top shows who
// is responsible (the S17 technician, or the contractor shop); the note is `รายละเอียดการซ่อม`.
// CR-062: under it, `ประเภทค่าใช้จ่าย` (GA · CAPEX · ไม่มีค่าใช้จ่าย, required): GA → Budget, CAPEX → Budget + เลขที่ PO.
// Staff only; a rework starts from the previous values.

export const RESOLVED_TOAST = "ส่งผลแล้ว รอผู้แจ้งตรวจรับ";

export function ResolveScreen({ id }: { id: string }) {
  const { ticket, loading, error, reload } = useTicket(id);
  // CR-057: leaving the page with typed text, photos or a rating asks with the browser dialog.
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedGuard(dirty);
  const rework = ticket?.step === "reworking";
  return <>
    <PageHeader title={rework ? "บันทึกผลการแก้ไข" : "บันทึกผลซ่อม"} variant="bar" backHref={ticketHref(id)} />
    {loading ? <TicketSkeleton /> : error ? <TicketFailure error={error} onRetry={reload} /> : ticket && (ticket.allowedActions.includes("resolve")
      ? <div className="mx-auto max-w-170 px-3 py-4 sm:px-4 lg:px-0 lg:py-0"><div className="rounded-xl border bg-card p-4 shadow-card sm:p-6">
        <p className="mb-1 text-xs text-muted-foreground">{ticket.ticketNo}</p><h2 className="mb-3 text-lg font-semibold">{ticketTitle(ticket)}</h2>
        <ResolveFields ticket={ticket} onDirtyChange={setDirty} onDone={() => { toast.success(RESOLVED_TOAST); guard.finish(ticketHref(ticket.id)); }} cancel={<Button asChild variant="outline" className="h-12"><Link href={ticketHref(ticket.id)}>ยกเลิก</Link></Button>} />
      </div></div>
      : <ForbiddenState title="บันทึกผลงานนี้ไม่ได้ตอนนี้" reason={ticket.blockedActions.resolve === "REPAIRER_REQUIRED" ? "งานนี้ยังจัดหาผ่าน CPO อยู่ กด ระบุผู้ซ่อม ในหน้างานก่อนบันทึกผล"
        : ticket.blockedActions.resolve === "DATE_REQUIRED" ? "งานนี้ยังไม่ระบุวันที่คาดว่าจะเสร็จ กด ระบุวันที่คาดว่าจะเสร็จ ในหน้างานก่อนบันทึกผล" // CR-072
        : ticket.blockedActions.resolve ? "กดเริ่มดำเนินการ (กำหนดวันที่คาดว่าจะเสร็จ และผู้ดำเนินการซ่อม) ก่อนบันทึกผล" : "งานนี้ไม่ได้อยู่ระหว่างซ่อม หรือคุณไม่ใช่ช่าง"} />)}
  </>;
}

/** The S10 fields + submit, shared by the sheet (ticket-actions) and the page. */
export function ResolveFields({ ticket, onDone, cancel, onStale, onDirtyChange }: { ticket: TicketDetail; onDone: (t: TicketDetail) => void; cancel: React.ReactNode; onStale?: () => void; onDirtyChange?: (dirty: boolean) => void }) {
  const contractorJob = ticket.workBy === "contractor";
  const alreadyRated = !!ticket.result?.contractorRating;
  const camera = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [clip, setClip] = useState<ClipItem | null>(null); // CR-099
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  // CR-062: start from the previous result's cost during a rework.
  const previous = ticket.result?.cost;
  const [costType, setCostType] = useState<CostType | "">(previous?.type ?? "");
  const [budget, setBudget] = useState(previous?.budget != null ? String(previous.budget) : "");
  const [poNo, setPoNo] = useState(previous?.poNo ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  /** `กำลังส่งรูป {n}/{m}…` while the submit uploads the kept photos (CR-026 A1). */
  const [sending, setSending] = useState("");
  const [beforeOpen, setBeforeOpen] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const uploads = usePhotoList(photos, (next) => { setPhotos(next); setErrors((e) => { const x = { ...e }; delete x.photoIds; return x; }); }, busy);
  const before = ticket.photos[0];
  const costChanged = costType !== (previous?.type ?? "") || budget !== (previous?.budget != null ? String(previous.budget) : "") || poNo !== (previous?.poNo ?? "");
  const dirty = !!note.trim() || photos.length > 0 || !!clip || rating > 0 || !!comment.trim() || costChanged;
  const needsBudget = costType === "ga" || costType === "capex";
  const clearField = (name: string) => setErrors((e) => { const x = { ...e }; delete x[name]; return x; });
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  function validate() {
    const e: Record<string, string> = {};
    const wait = photoBlocker(photos);
    if (wait) e.photoIds = wait;
    else if (!photos.length) e.photoIds = "ถ่ายหรือแนบรูปหลังซ่อมอย่างน้อย 1 รูป";
    const clipWait = clipBlocker(clip);
    if (clipWait) e.videoId = clipWait;
    if (!note.trim()) e.note = "กรุณาใส่รายละเอียดการซ่อม";
    if (!costType) e.costType = "เลือกประเภทค่าใช้จ่าย";
    if (needsBudget && !budget.trim()) e.costBudget = "กรอก Budget";
    else if (needsBudget && !(budgetValue(budget) > 0)) e.costBudget = "กรอกจำนวนเงินมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง";
    if (costType === "capex" && !poNo.trim()) e.costPoNo = "กรอกเลขที่ IO";
    if (contractorJob && !alreadyRated && !rating) e.contractorRating = "ให้คะแนนช่างภายนอก";
    return e;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    const e = validate();
    setErrors(e); setSubmitError("");
    if (Object.keys(e).length) { document.querySelector<HTMLElement>(`[data-resolve-field="${Object.keys(e)[0]}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    // CR-044: confirm before sending.
    if (!(await confirm({ title: "ส่งผลการซ่อม?", description: "ตรวจสอบรายละเอียดและรูปหลังซ่อมให้ครบก่อนส่ง", action: "ส่งผลการซ่อม" }))) return;
    setBusy(true);
    let photoIds: string[];
    try {
      // CR-026 A1: the photos go up only now (#3), then #10 attaches them.
      [photoIds] = await uploadKeptPhotos([{ items: photos, onChange: setPhotos }], (n, m) => setSending(`กำลังส่งรูป ${n}/${m}…`));
    } catch {
      setSubmitError("ส่งไม่สำเร็จ ลองอีกครั้ง"); setSending(""); setBusy(false); return;
    }
    setSending("");
    const sent = await sendClip(clip, setClip, setSending);
    if (sent.error !== undefined) { setErrors({ videoId: sent.error }); setBusy(false); return; }
    try {
      onDone(await resolveTicket(ticket.id, {
        note: note.trim(), photoIds, videoId: sent.id,
        ...(contractorJob && rating ? { contractorRating: rating, contractorRatingComment: comment.trim() || undefined } : {}),
        costType: costType as CostType,
        ...(needsBudget ? { costBudget: budgetValue(budget) } : {}),
        ...(costType === "capex" ? { costPoNo: poNo.trim() } : {}),
      }));
    } catch (err) {
      const fields = fieldErrors(err, resolveFieldMessages);
      setErrors(fields);
      setSubmitError(Object.keys(fields).length ? "" : errorMessage(err, { ticketClosed: "resolve" }));
      if (errorCode(err) === "TICKET_CLOSED" || errorCode(err) === "INVALID_STATE") onStale?.();
      if (errorCode(err) === "PHOTO_NOT_FOUND") setPhotos(forgetUploads);
      if (errorCode(err) === "VIDEO_NOT_FOUND") setClip(forgetClip);
    } finally { setBusy(false); }
  }
  const err = (name: string) => errors[name] && <p id={`${name}-error`} role="alert" className="mt-1.5 flex items-start gap-1 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{errors[name]}</p>;
  return <form onSubmit={submit} noValidate className="space-y-4">
    {submitError && <Alert variant="destructive"><AlertCircle /><AlertTitle>บันทึกไม่สำเร็จ</AlertTitle><AlertDescription>{submitError}</AlertDescription></Alert>}
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
      <div className="grid gap-3 sm:grid-cols-2">
        {before && <div><p className="mb-1.5 text-[13.5px] font-medium text-muted-foreground">ก่อนซ่อม · จากผู้แจ้ง</p>
          <button type="button" onClick={() => setBeforeOpen(true)} className="block aspect-2/1 w-full overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="ดูรูปก่อนซ่อม"><img src={before.thumbUrl} alt="รูปก่อนซ่อม" className="size-full object-cover" /></button></div>}
        <div data-resolve-field="photoIds">
          <p className="mb-1.5 text-[13.5px] font-medium text-muted-foreground">หลังซ่อม <span className="text-destructive">*</span>{photos.length > 0 && <span className="font-normal"> {photos.length}/{MAX_PHOTOS} รูป</span>}</p>
          <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { uploads.choose(e.target.files); e.target.value = ""; }} />
          {photos.length === 0
            ? <button type="button" onClick={() => camera.current?.click()} aria-describedby="photoIds-error resolve-photo-hint"
              className={cn("flex aspect-2/1 w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed bg-secondary/50 text-[15px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring", errors.photoIds ? "border-destructive" : "border-primary/30")}>
              <Camera className="size-7" aria-hidden />ถ่ายรูปหลังซ่อม</button>
            : <>
              <div className="grid grid-cols-3 gap-2">{photos.map((item, i) => <PhotoTile key={item.key} item={item} index={i} className="aspect-square" onOpen={() => setOpened(item.key)} onRetry={() => uploads.retry(item)} onRemove={() => uploads.remove(item)} />)}</div>
              {!uploads.full && <Button type="button" variant="link" className="h-11 px-0" onClick={() => camera.current?.click()}><Camera aria-hidden />ถ่ายเพิ่ม</Button>}
            </>}
          <p id="resolve-photo-hint" className="mt-1.5 text-[13.5px] text-muted-foreground">ถ่ายมุมเดียวกับรูปก่อนซ่อม ผู้แจ้งจะเทียบได้ทันที</p>
          {uploads.message && <p role="alert" className="mt-1.5 text-sm text-destructive">{uploads.message}</p>}
          {err("photoIds")}
        </div>
      </div>
      <div data-resolve-field="note"><label htmlFor="resolve-note" className="mb-1.5 block text-[15px] font-semibold">รายละเอียดการซ่อม <span className="text-destructive">*</span></label>
        <Textarea id="resolve-note" value={note} onChange={(e) => { setNote(e.target.value); setErrors((x) => { const n = { ...x }; delete n.note; return n; }); }} maxLength={500} rows={3} placeholder="เช่น ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้งที่แตก" aria-invalid={!!errors.note} aria-describedby="note-error" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
        {err("note")}</div>
      <div data-resolve-field="videoId"><ClipField value={clip} onChange={setClip} disabled={busy} error={errors.videoId} id="resolve-video" hint="เช่น ให้เห็นว่าเครื่องกลับมาทำงานปกติแล้ว" /></div>
      {/* CR-062: the cost of this repair — staff only. */}
      <section aria-labelledby="cost-title" data-resolve-field="costType" className="space-y-3">
        <div>
          <h3 id="cost-title" className="text-[15px] font-semibold">ประเภทค่าใช้จ่าย <span className="text-destructive">*</span></h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3.5" aria-hidden />เห็นเฉพาะช่างและ Admin</p>
        </div>
        <SegmentedControl label="ประเภทค่าใช้จ่าย" value={costType} options={(["ga", "capex", "none"] as const).map((v) => ({ value: v, label: COST_LABELS[v] }))}
          className={cn(errors.costType && "border-destructive")} onValueChange={(v) => { setCostType(v as CostType); clearField("costType"); clearField("costBudget"); clearField("costPoNo"); }} />
        {err("costType")}
        {needsBudget && <div className="grid gap-3 sm:grid-cols-2">
          <div data-resolve-field="costBudget"><label htmlFor="cost-budget" className="mb-1.5 block text-sm font-medium">Budget (บาท) <span className="text-destructive">*</span></label>
            <Input id="cost-budget" inputMode="decimal" autoComplete="off" value={budget} onChange={(e) => { setBudget(e.target.value); clearField("costBudget"); }}
              placeholder="เช่น 12,500" aria-invalid={!!errors.costBudget} aria-describedby="costBudget-error" className="h-12 rounded-sm bg-card text-base tabular-nums" />
            {err("costBudget")}</div>
          {costType === "capex" && <div data-resolve-field="costPoNo"><label htmlFor="cost-po" className="mb-1.5 block text-sm font-medium">เลขที่ IO <span className="text-destructive">*</span></label>
            <Input id="cost-po" autoComplete="off" value={poNo} maxLength={30} onChange={(e) => { setPoNo(e.target.value); clearField("costPoNo"); }}
              placeholder="เช่น 4500012345" aria-invalid={!!errors.costPoNo} aria-describedby="costPoNo-error" className="h-12 rounded-sm bg-card text-base" />
            {err("costPoNo")}</div>}
        </div>}
      </section>
      {/* CR-046: who did the work and (contractor jobs) its rating in one group at the end of the form. */}
      <section aria-labelledby="provider-title" className="space-y-3 rounded-xl border p-3.5 sm:p-4">
        <h3 id="provider-title" className="text-[15px] font-semibold">{contractorJob ? "ผู้ดำเนินการซ่อมและการประเมิน" : "ผู้ดำเนินการซ่อม"}</h3>
        <ResponsibleCard ticket={ticket} />
        {!contractorJob && <p className="rounded-lg bg-secondary/60 px-3 py-2 text-[13px] leading-5 text-secondary-foreground">ผู้แจ้งจะเป็นผู้ให้คะแนนหลังจากตรวจรับงานซ่อม</p>}
      {contractorJob && <div data-resolve-field="contractorRating" className="space-y-2 border-t pt-3">
        <p className="text-[15px] font-semibold">คะแนนช่างภายนอก{!alreadyRated && <span className="text-destructive"> *</span>}</p>
        <p className="-mt-1.5 text-xs text-muted-foreground">ประเมินผลงานของร้านที่แสดงด้านบน · เห็นเฉพาะช่างและ Admin</p>
        {alreadyRated && <p className="text-xs text-muted-foreground">ให้คะแนนไว้แล้ว {ticket.result?.contractorRating} ดาว — ให้ใหม่เพื่อแทนที่ หรือปล่อยว่างเพื่อใช้คะแนนเดิม</p>}
        <StarInput id="contractorRating" value={rating} onChange={(n) => { setRating(n); setErrors((e) => { const x = { ...e }; delete x.contractorRating; return x; }); }} invalid={!!errors.contractorRating} describedBy="contractorRating-error" size="sm" />
        {err("contractorRating")}
        <Textarea aria-label="ความเห็นต่อช่างภายนอก" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2} placeholder="ความเห็นต่อช่างภายนอก (ไม่บังคับ) เช่น มาตรงเวลา งานเรียบร้อย" className="rounded-sm bg-card px-3.5 py-2.5 text-base" />
        {err("contractorRatingComment")}
      </div>}
      </section>
    </fieldset>
    <div className="flex justify-end gap-2 pt-1">{cancel}<Button type="submit" className="h-12 min-w-40" disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}{sending || "ส่งผลการซ่อม"}</Button></div>
    <PhotoLightbox photos={ticket.photos} index={beforeOpen ? 0 : null} onIndexChange={(i) => setBeforeOpen(i !== null)} />
    <PhotoListLightbox items={photos} opened={opened} onOpened={setOpened} />
    {confirmDialog}
  </form>;
}

/** CR-062: "12,500.50" → 12500.5; anything that is not a positive amount with ≤ 2 decimals → NaN. */
function budgetValue(text: string) {
  const plain = text.replace(/[,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : NaN;
}

/**
 * CR-034: the responsible technician from S17 (initials · name · role), or the contractor shop for a contractor job.
 * CR-046: inside the provider group; a contractor job also shows the shop's contact person + phone (#19).
 */
function ResponsibleCard({ ticket }: { ticket: TicketDetail }) {
  const contractor = ticket.workBy === "contractor";
  const shopId = contractor ? ticket.contractor?.id : undefined;
  const [shop, setShop] = useState<Contractor>();
  useEffect(() => {
    if (!shopId) return;
    let active = true;
    getContractor(shopId).then((c) => { if (active) setShop(c); }, () => undefined);
    return () => { active = false; };
  }, [shopId]);
  const name = contractor ? ticket.contractor?.name : ticket.assignee?.name;
  const sub = contractor ? ["ช่างภายนอก", ...ticket.contractorTypes].join(" · ") : ticket.assignee?.roleName ?? "เลือกได้ตอนเลื่อนวันเสร็จ";
  const contact = shop && (shop.contactName || shop.phone) ? [shop.contactName && `ผู้ติดต่อ: ${shop.contactName}`, shop.phone].filter(Boolean).join(" · ") : undefined;
  const Icon = contractor ? HardHat : UserRound;
  return <div aria-label={contractor ? "ช่างภายนอก" : "ช่างผู้รับผิดชอบ"} role="group" className="flex items-center gap-3 rounded-lg bg-muted/40 px-3.5 py-3">
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold", name && !contractor ? "bg-secondary text-primary" : "border border-dashed bg-card text-muted-foreground")}>
      {name && !contractor ? initials(name) : <Icon className="size-5" />}
    </span>
    <div className="min-w-0">
      <span className="block text-xs leading-4.5 text-muted-foreground">{contractor ? "ช่างภายนอก" : "ช่างผู้รับผิดชอบ"}</span>
      <strong className={cn("block truncate text-[15px] leading-6 font-semibold", !name && "font-medium text-muted-foreground")}>{name ?? "ยังไม่ระบุช่าง"}</strong>
      <small className="block truncate text-xs leading-4.5 text-muted-foreground">{sub}</small>
      {contact && <small className="block truncate text-xs leading-4.5 text-muted-foreground">{contact}</small>}
    </div>
  </div>;
}

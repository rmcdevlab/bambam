"use client";

import { useEffect, useState } from "react";
import { QrCode, RotateCcw, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getRepairOptions, saveRepairOptions } from "../../api";
import { settingsHeading } from "../../nav";
import type { PersonRef, RepairOptions, RepairOptionsSave } from "../../types";
import { ConfirmDialog, type Confirm } from "../confirm-dialog";
import { SettingsHeading } from "../settings-heading";
import { errorCode, GENERIC_ERROR, panelClass } from "../settings-ui";

// repair CR-066 (item 8): ตั้งค่างานซ่อม — one switch for the whole system, `ผู้แจ้งส่งกลับให้แก้ได้` (default on).
// Off → reporters can only rate a repaired job. Every change asks to confirm and is audited (F30).
// repair CR-067: อีเมลแจ้งเตือน sat below it; CR-072 moved it to its own page (settings/email) with the CC per category.
// repair CR-097 (owner 2026-12-24): a second switch `สแกน QR แจ้งซ่อม` — off: the phone tab bar's สแกน QR is greyed and
// cannot be pressed, the scan page shows a notice. Off for now (migration). Each switch saves on its own.

export function RepairOptionsScreen() {
  const [options, setOptions] = useState<RepairOptions>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  useEffect(() => {
    let active = true;
    getRepairOptions().then(
      (o) => { if (active) { setOptions(o); setError(undefined); } },
      (err: unknown) => { if (active) setError(err); },
    );
    return () => { active = false; };
  }, [revision]);

  function ask(c: Omit<Confirm, "run">, req: RepairOptionsSave, done: string) {
    setConfirm({
      ...c,
      run: async () => {
        try {
          setOptions(await saveRepairOptions(req));
          toast.success(done);
        } catch (err) {
          toast.error(errorCode(err) === "VERSION_CONFLICT" ? "ข้อมูลนี้ถูกแก้โดยผู้ใช้อื่น โหลดข้อมูลล่าสุดแล้ว" : GENERIC_ERROR);
          setRevision((r) => r + 1);
        }
      },
    });
  }

  function changeSendBack(on: boolean) {
    if (!options) return;
    ask({
      title: on ? "เปิดให้ผู้แจ้งส่งกลับให้แก้?" : "ปิดการส่งกลับให้แก้?",
      body: on
        ? "ผู้แจ้งจะกดส่งกลับให้แก้ได้อีกครั้ง เมื่อยังไม่พอใจผลซ่อม"
        : "ผู้แจ้งจะประเมินความพึงพอใจได้อย่างเดียว ส่งกลับให้แก้ไม่ได้ งานที่กำลังแก้ไขอยู่ยังดำเนินต่อตามเดิม",
      confirm: on ? "เปิด" : "ปิด",
      destructive: !on,
    }, { sendBackEnabled: on, updatedAt: options.updatedAt }, on ? "เปิดการส่งกลับให้แก้แล้ว" : "ปิดการส่งกลับให้แก้แล้ว");
  }

  function changeQrScan(on: boolean) {
    if (!options) return;
    ask({
      title: on ? "เปิดการสแกน QR แจ้งซ่อม?" : "ปิดการสแกน QR แจ้งซ่อม?",
      body: on
        ? "ปุ่มสแกน QR บนมือถือจะกดได้อีกครั้ง ผู้ใช้สแกน QR บนอุปกรณ์เพื่อแจ้งซ่อมได้"
        : "ปุ่มสแกน QR บนมือถือจะเป็นสีเทาและกดไม่ได้ ผู้ใช้ยังแจ้งซ่อมด้วยการเลือกสถานที่ได้ตามปกติ",
      confirm: on ? "เปิด" : "ปิด",
      destructive: !on,
    }, { qrScanEnabled: on, qrScanUpdatedAt: options.qrScanUpdatedAt }, on ? "เปิดการสแกน QR แล้ว" : "ปิดการสแกน QR แล้ว");
  }

  return (
    <>
      <SettingsHeading {...settingsHeading("repair-options")} />
      {error ? <section className={panelClass}><ErrorState onRetry={() => setRevision((r) => r + 1)} /></section>
        : !options ? <section className={cn(panelClass, "space-y-3 p-5")} aria-busy="true" aria-label="กำลังโหลด"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-5 w-3/4" /></section>
          : <section className={cn(panelClass, "divide-y")} aria-label="ตั้งค่างานซ่อม">
            <SwitchRow id="send-back-enabled" icon={RotateCcw} tone="bg-status-rework/10 text-status-rework" label="ผู้แจ้งส่งกลับให้แก้ได้"
              hint="เปิดอยู่ ผู้แจ้งเลือกประเมินความพึงพอใจ หรือส่งกลับให้ช่างแก้ในงานเดิมได้ · ปิดแล้ว ผู้แจ้งจะประเมินความพึงพอใจได้อย่างเดียว ส่งกลับให้แก้ไม่ได้"
              on={options.sendBackEnabled} by={options.updatedBy} at={options.updatedAt} onChange={changeSendBack} />
            <SwitchRow id="qr-scan-enabled" icon={QrCode} tone="bg-primary/10 text-primary" label="สแกน QR แจ้งซ่อม"
              hint="เปิดอยู่ ผู้ใช้กดปุ่มสแกน QR บนมือถือเพื่อแจ้งซ่อมจากป้าย QR บนอุปกรณ์ได้ · ปิดแล้ว ปุ่มสแกน QR จะเป็นสีเทาและกดไม่ได้"
              on={options.qrScanEnabled} by={options.qrScanUpdatedBy} at={options.qrScanUpdatedAt} onChange={changeQrScan} />
          </section>}
      <ConfirmDialog value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function SwitchRow({ id, icon: Icon, tone, label, hint, on, by, at, onChange }: {
  id: string; icon: LucideIcon; tone: string; label: string; hint: string; on: boolean; by: PersonRef | null; at: string | null; onChange: (on: boolean) => void;
}) {
  return <div className="flex items-start gap-4 p-5">
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", tone)}><Icon className="size-5" aria-hidden /></span>
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="block text-base font-semibold">{label}</label>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">{hint}</p>
      {by && at && <p className="mt-2 text-xs text-muted-foreground">เปลี่ยนล่าสุดโดย {by.name} · {formatDateTime(at)}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-2.5 pt-1">
      <span className="text-sm font-medium" aria-hidden>{on ? "เปิด" : "ปิด"}</span>
      <Switch id={id} checked={on} onCheckedChange={onChange} aria-describedby={`${id}-hint`} />
    </div>
  </div>;
}

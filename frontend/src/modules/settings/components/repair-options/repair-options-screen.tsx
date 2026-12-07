"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getRepairOptions, saveRepairOptions } from "../../api";
import { settingsHeading } from "../../nav";
import type { RepairOptions } from "../../types";
import { ConfirmDialog, type Confirm } from "../confirm-dialog";
import { EmailRulesSection } from "./email-rules-section";
import { SettingsHeading } from "../settings-heading";
import { errorCode, GENERIC_ERROR, panelClass } from "../settings-ui";

// repair CR-066 (item 8): ตั้งค่างานซ่อม — one switch for the whole system, `ผู้แจ้งส่งกลับให้แก้ได้` (default on).
// Off → reporters can only rate a repaired job. Every change asks to confirm and is audited (F30).
// repair CR-067: below it, อีเมลแจ้งเตือน (who gets which ticket e-mail) — its own save bar.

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

  function change(on: boolean) {
    if (!options) return;
    setConfirm({
      title: on ? "เปิดให้ผู้แจ้งส่งกลับให้แก้?" : "ปิดการส่งกลับให้แก้?",
      body: on
        ? "ผู้แจ้งจะกดส่งกลับให้แก้ได้อีกครั้ง เมื่อยังไม่พอใจผลซ่อม"
        : "ผู้แจ้งจะประเมินตรวจงานได้อย่างเดียว ส่งกลับให้แก้ไม่ได้ งานที่กำลังแก้ไขอยู่ยังดำเนินต่อตามเดิม",
      confirm: on ? "เปิด" : "ปิด",
      destructive: !on,
      run: async () => {
        try {
          setOptions(await saveRepairOptions({ sendBackEnabled: on, updatedAt: options.updatedAt }));
          toast.success(on ? "เปิดการส่งกลับให้แก้แล้ว" : "ปิดการส่งกลับให้แก้แล้ว");
        } catch (err) {
          toast.error(errorCode(err) === "VERSION_CONFLICT" ? "ข้อมูลนี้ถูกแก้โดยผู้ใช้อื่น โหลดข้อมูลล่าสุดแล้ว" : GENERIC_ERROR);
          setRevision((r) => r + 1);
        }
      },
    });
  }

  return (
    <>
      <SettingsHeading {...settingsHeading("repair-options")} />
      {error ? <section className={panelClass}><ErrorState onRetry={() => setRevision((r) => r + 1)} /></section>
        : !options ? <section className={cn(panelClass, "space-y-3 p-5")} aria-busy="true" aria-label="กำลังโหลด"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-5 w-3/4" /></section>
          : <section className={cn(panelClass, "p-5")} aria-label="ตั้งค่างานซ่อม">
            <div className="flex items-start gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-status-rework/10 text-status-rework"><RotateCcw className="size-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <label htmlFor="send-back-enabled" className="block text-base font-semibold">ผู้แจ้งส่งกลับให้แก้ได้</label>
                <p id="send-back-hint" className="mt-1 text-sm text-muted-foreground">
                  เปิดอยู่ ผู้แจ้งเลือกประเมินตรวจงาน หรือส่งกลับให้ช่างแก้ในงานเดิมได้ · ปิดแล้ว ผู้แจ้งจะประเมินตรวจงานได้อย่างเดียว ส่งกลับให้แก้ไม่ได้
                </p>
                {options.updatedBy && options.updatedAt && (
                  <p className="mt-2 text-xs text-muted-foreground">เปลี่ยนล่าสุดโดย {options.updatedBy.name} · {formatDateTime(options.updatedAt)}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2.5 pt-1">
                <span className="text-sm font-medium" aria-hidden>{options.sendBackEnabled ? "เปิด" : "ปิด"}</span>
                <Switch id="send-back-enabled" checked={options.sendBackEnabled} onCheckedChange={change} aria-describedby="send-back-hint" />
              </div>
            </div>
          </section>}
      <div className="mt-4"><EmailRulesSection sendBackEnabled={options?.sendBackEnabled} /></div>
      <ConfirmDialog value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

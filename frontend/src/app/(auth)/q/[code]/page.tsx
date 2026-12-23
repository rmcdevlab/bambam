import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appPath } from "@/lib/app-path";

export const metadata: Metadata = { title: "ป้าย QR รุ่นเก่า" };

// repair CR-094 (owner 2026-12-18): an asset label printed before the signed QR holds `{FRONTEND_URL}/q/{code}`. It no
// longer opens the report form (was the CR-036 redirect): a phone camera that opens it lands here, public, with no
// asset data. New labels are read only by the in-app scanner. The code in the address is never read.
export default function LegacyQrPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-5 py-10 text-center" data-testid="legacy-qr">
      <Image src={appPath("/brand/bam-logo.webp")} alt="BAMBAM" width={96} height={31} className="h-8 w-auto" priority />
      <span aria-hidden className="mt-8 grid size-16 place-items-center rounded-full bg-secondary text-primary"><QrCode className="size-8" /></span>
      <h1 className="mt-5 max-w-md font-heading text-xl leading-8 font-semibold text-balance">ป้าย QR นี้เป็นรุ่นเก่า ใช้แจ้งซ่อมไม่ได้แล้ว</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground text-pretty">
        กรุณาแจ้งซ่อมผ่านแอป BAMBAM โดยกดปุ่ม <strong className="font-semibold text-foreground">สแกน QR</strong> ในแอป และแจ้งผู้ดูแลอาคารให้พิมพ์ป้ายใหม่
      </p>
      <Button asChild className="mt-6 h-11 px-6"><Link href="/">เปิด BAMBAM</Link></Button>
    </main>
  );
}

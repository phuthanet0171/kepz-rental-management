"use client";

import { Camera, Check, CheckCircle2, Copy, Loader2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { DateInput } from "@/components/ui/date-input";
import { MoneyInput } from "@/components/ui/money-input";
import type { ActionState } from "@/lib/types";
import { submitPaymentNotice } from "./actions";

/** ย่อรูปสลิปเป็น JPEG กว้างไม่เกิน 1600px (รูปจากกล้องมือถือใหญ่เกินกว่าที่ส่งได้) */
async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("shrink");
  return blob;
}

/** ฟอร์มแจ้งโอนของผู้เช่า: สลิป + ยอด + วันที่โอน */
export function PayForm({ token, due, today }: { token: string; due: number; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(submitPaymentNotice, null);
  const [, startTransition] = useTransition();
  const [slip, setSlip] = useState<{ blob: Blob; url: string } | null>(null);
  const [slipError, setSlipError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setSlipError(null);
    if (!file.type.startsWith("image/")) {
      setSlipError("แนบได้เฉพาะรูปสลิป");
      return;
    }
    setBusy(true);
    try {
      const blob = await toJpeg(file);
      if (slip) URL.revokeObjectURL(slip.url);
      setSlip({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setSlipError("เปิดรูปนี้ไม่ได้ ลองแคปหน้าจอสลิปแล้วแนบใหม่");
    } finally {
      setBusy(false);
    }
  }

  if (state?.ok) {
    return (
      <div role="status" className="mt-4 flex items-start gap-3 rounded-xl bg-ok-soft px-4 py-3 text-ok">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
        <div>
          <div className="font-semibold">ส่งสลิปแล้ว</div>
          <div className="text-sm">{state.message}</div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (!slip) {
          setSlipError("กรุณาแนบรูปสลิป");
          return;
        }
        const fd = new FormData(e.currentTarget);
        fd.set("slip", new File([slip.blob], "slip.jpg", { type: "image/jpeg" }));
        startTransition(() => action(fd));
      }}
    >
      <input type="hidden" name="token" value={token} />
      {state?.error && (
        <div role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-sm text-bad">
          {state.error}
        </div>
      )}

      <div>
        <span className="label">รูปสลิป</span>
        {slip ? (
          <div className="relative overflow-hidden rounded-xl border border-line bg-canvas">
            {/* eslint-disable-next-line @next/next/no-img-element -- รูปในเครื่องผู้ใช้ (blob:) */}
            <img src={slip.url} alt="สลิปที่แนบ" className="mx-auto max-h-72 object-contain" />
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(slip.url);
                setSlip(null);
              }}
              className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-ink/80 text-white"
              aria-label="เอารูปสลิปออก"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line px-3 py-5 text-sm text-muted transition hover:border-ink/30 hover:text-ink">
            {busy ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
            <span className="font-semibold text-ink">{busy ? "กำลังเตรียมรูป…" : "แตะเพื่อแนบรูปสลิป"}</span>
            <span className="text-xs">เลือกจากอัลบั้ม หรือถ่ายรูป</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        )}
        {slipError && <p className="mt-1.5 text-sm text-bad">{slipError}</p>}
      </div>

      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <label className="block min-w-0">
          <span className="label">ยอดที่โอน (บาท)</span>
          <MoneyInput name="amount" defaultValue={due} max={due} required />
        </label>
        <div className="min-w-0">
          <span className="label">วันที่โอน</span>
          <DateInput name="paid_on" defaultValue={today} max={today} required />
        </div>
      </div>

      <label className="block">
        <span className="label">ข้อความถึงผู้ให้เช่า (ถ้ามี)</span>
        <input name="note" maxLength={200} className="input" placeholder="เช่น โอนจากบัญชีชื่อแม่" />
      </label>

      <button type="submit" disabled={pending || busy} className="btn btn-primary w-full">
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" /> กำลังส่ง…
          </>
        ) : (
          "ส่งสลิป"
        )}
      </button>
    </form>
  );
}

/** ปุ่มคัดลอกเลขบัญชี */
export function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-outline btn-sm mt-2"
      onClick={async () => {
        // คัดลอกเฉพาะตัวเลขยาวที่สุด (เลขบัญชี/พร้อมเพย์) ไม่มี = ทั้งข้อความ
        const digits = (text.match(/[0-9][0-9\s-]{8,}[0-9]/g) ?? []).map((s) => s.replace(/\D/g, "")).sort((a, b) => b.length - a.length)[0];
        await navigator.clipboard?.writeText(digits ?? text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? "คัดลอกแล้ว" : "คัดลอกเลขบัญชี"}
    </button>
  );
}

"use client";

import { Ban, Camera, CheckCircle2, ChevronDown, Loader2, Wallet, X } from "lucide-react";
import { signalNavigation } from "@/components/shell/nav-pending";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { recordPayment, voidInvoice, voidPayment } from "../actions";
import { DateInput } from "@/components/ui/date-input";
import { MoneyInput } from "@/components/ui/money-input";

/** ย่อรูปสลิปให้กว้างไม่เกิน 1600px เพื่ออัปโหลดเร็วบนมือถือ (ถ้าย่อไม่ได้จะส่งไฟล์เดิม) */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size < 400_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

function SlipUpload({ invoiceId }: { invoiceId: string }) {
  const [state, setState] = useState<{ status: "idle" | "uploading" | "done" | "error"; path?: string; name?: string; error?: string }>({
    status: "idle",
  });

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 15_000_000) {
      setState({ status: "error", error: "ไฟล์ใหญ่เกินไป (ไม่เกิน 15 MB)" });
      return;
    }
    setState({ status: "uploading", name: file.name });
    const blob = await shrinkImage(file);
    if (blob.size > 5_000_000) {
      setState({ status: "error", error: "ไฟล์ใหญ่เกิน 5 MB กรุณาถ่ายใหม่หรือแคปหน้าจอสลิป" });
      return;
    }
    const isPdf = file.type === "application/pdf";
    const ext = isPdf ? "pdf" : blob.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const path = `${invoiceId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("slips")
      .upload(path, blob, { contentType: isPdf ? "application/pdf" : blob.type || file.type, upsert: false });
    if (error) {
      setState({ status: "error", error: "อัปโหลดสลิปไม่สำเร็จ กรุณาลองใหม่" });
      return;
    }
    setState({ status: "done", path, name: file.name });
  }

  return (
    <div>
      <span className="label">สลิป / หลักฐานการชำระ</span>
      <input type="hidden" name="slip_path" value={state.path ?? ""} />
      {state.status === "done" ? (
        <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-3 py-2.5 text-sm text-ok">
          <CheckCircle2 className="size-4 shrink-0" />
          <span className="truncate">แนบแล้ว: {state.name}</span>
          <button type="button" onClick={() => setState({ status: "idle" })} className="ml-auto" aria-label="เอาสลิปออก">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-3 py-4 text-sm text-muted transition hover:border-ink/30 hover:text-ink">
          {state.status === "uploading" ? (
            <>
              <Loader2 className="size-4 animate-spin" /> กำลังอัปโหลด…
            </>
          ) : (
            <>
              <Camera className="size-4" /> ถ่ายรูปหรือเลือกไฟล์สลิป (ไม่บังคับ)
            </>
          )}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            disabled={state.status === "uploading"}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
      )}
      {state.status === "error" && <p className="mt-1 text-xs text-bad">{state.error}</p>}
    </div>
  );
}

/** ช่องทางรับเงิน 3 แบบ (ค่าที่ส่ง = ค่าที่ฐานข้อมูลรับ) */
const METHODS = [
  ["transfer", "โอน/พร้อมเพย์"],
  ["cash", "เงินสด"],
  ["credit_card", "บัตรเครดิต"],
] as const;
type Method = (typeof METHODS)[number][0];

/**
 * ช่องทาง + รายละเอียดที่ไม่บังคับ (พับไว้): ชื่อช่องเลขอ้างอิงเปลี่ยนตามช่องทาง · เงินสดไม่มีช่องนี้
 * (เดิมช่องเดียว "เลขอ้างอิง / 4 หลักท้ายบัตร" ขึ้นทุกช่องทาง และทุกช่องวางเรียงกันจนดูเหมือนต้องกรอกหมด)
 */
function MethodAndDetails({ invoiceId }: { invoiceId: string }) {
  const [method, setMethod] = useState<Method>("transfer");
  return (
    <>
      <Field label="ช่องทาง" required>
        <div className="grid grid-cols-3 gap-2">
          {METHODS.map(([v, label]) => (
            <label key={v} className="flex cursor-pointer">
              <input
                type="radio"
                name="method"
                value={v}
                checked={method === v}
                onChange={() => setMethod(v)}
                className="peer sr-only"
              />
              <span className="flex w-full items-center justify-center rounded-xl border-2 border-line px-1.5 py-2.5 text-center text-[13px] font-medium whitespace-nowrap transition max-[360px]:whitespace-normal sm:px-3 sm:text-sm peer-checked:border-ink peer-checked:bg-brand-soft peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
                {label}
              </span>
            </label>
          ))}
        </div>
      </Field>
      <details className="group rounded-xl border border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 text-sm font-medium text-ink/80 [&::-webkit-details-marker]:hidden">
          เพิ่มรายละเอียด (ไม่บังคับ)
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-line px-3.5 pt-3.5 pb-4">
          {method !== "cash" && (
            <Field label={method === "credit_card" ? "4 หลักท้ายบัตร" : "เลขอ้างอิงการโอน"}>
              <input name="reference" className="input" inputMode={method === "credit_card" ? "numeric" : undefined} />
            </Field>
          )}
          <SlipUpload invoiceId={invoiceId} />
          <Field label="หมายเหตุ">
            <input name="note" className="input" />
          </Field>
        </div>
      </details>
    </>
  );
}

/** บันทึกรับเงิน แล้วไปหน้าใบเสร็จ (มีแถบ "รับเงินแล้ว" + ปุ่มส่ง/พิมพ์ · ไม่เด้งหน้าต่างพิมพ์เอง ตั้งแต่ 21 ธ.ค. 2569) */
export function RecordPaymentButton({
  invoiceId,
  outstanding,
  today,
  label = "รับเงิน",
  triggerClassName = "btn btn-brand",
  hidden = false,
  autoOpen = false,
}: {
  invoiceId: string;
  outstanding: number;
  today: string;
  label?: string;
  triggerClassName?: string;
  /** เปิดกล่องรับชำระทันที (มาจากปุ่ม "รับเงิน" ในรายการบิลค้าง/กระดิ่ง) */
  autoOpen?: boolean;
  /** ซ่อนปุ่ม (บิลชำระครบแล้ว) แต่ยังคงหน้าต่างไว้ เพื่อให้เปิดใบเสร็จต่อได้หลังบันทึก */
  hidden?: boolean;
}) {
  const router = useRouter();
  // บันทึกสำเร็จ = กำลังไปหน้าใบเสร็จ ห้ามเปลี่ยนลิงก์ทับ
  const leaving = useRef(false);
  return (
    <Sheet
      autoOpen={autoOpen}
      // เปิดจากปุ่ม "รับเงิน" (?pay=1): ปิดหน้าต่างแล้วลบ ?pay=1 ออกจากลิงก์ รีเฟรช/ย้อนกลับมาจะไม่เด้งหน้าต่างซ้ำ
      // (ลบตอนปิด ไม่ใช่ตอนเปิด: เปลี่ยนลิงก์ระหว่างเปิด Next จะโหลดหน้าใหม่และหน้าต่างหายไป)
      onClose={() => {
        if (!autoOpen || leaving.current) return;
        const url = new URL(window.location.href);
        if (!url.searchParams.has("pay")) return;
        url.searchParams.delete("pay");
        router.replace(url.pathname + url.search, { scroll: false });
      }}
      title="บันทึกรับเงิน"
      description={`ยอดค้าง ${money(outstanding)} บาท · ตรวจยอด เลือกช่องทาง แล้วกดบันทึก`}
      triggerClassName={hidden ? "hidden" : triggerClassName}
      trigger={
        <>
          <Wallet className="size-4" /> {label}
        </>
      }
    >
      {(close) => (
        <ActionForm
          action={recordPayment}
          onSuccess={(s) => {
            if (s.id) leaving.current = true;
            close();
            // เปิดหน้าใบเสร็จ (?saved=1 = แถบ "รับเงินแล้ว" บอกขั้นต่อไป: ส่งให้ผู้เช่า หรือพิมพ์)
            if (s.id) {
              signalNavigation();
              router.push(`/print/receipt/${s.id}?saved=1`);
            }
          }}
        >
          <input type="hidden" name="invoice_id" value={invoiceId} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="ยอดที่ได้รับ (บาท)" required hint="รับบางส่วนได้ ไม่เกินยอดค้าง">
              <MoneyInput
                name="amount"
                min={0.01}
                max={outstanding}
                required
                defaultValue={outstanding}
                className="input tabular text-lg font-semibold"
              />
            </Field>
            <Field label="วันที่ชำระ" required>
              <DateInput name="paid_on" required max={today} defaultValue={today} className="input" />
            </Field>
          </div>
          <MethodAndDetails invoiceId={invoiceId} />
          <SubmitButton className="btn btn-primary w-full">บันทึกรับเงิน</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function VoidInvoiceButton({ invoiceId, triggerClassName = "btn btn-danger" }: { invoiceId: string; triggerClassName?: string }) {
  return (
    <Sheet
      title="ยกเลิกใบวางบิล"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Ban className="size-4" /> ยกเลิกบิล
        </>
      }
    >
      {(close) => (
        <ActionForm action={voidInvoice} onSuccess={close}>
          <input type="hidden" name="id" value={invoiceId} />
          <p className="text-sm text-ink-2">
            ใบวางบิลจะถูกทำเครื่องหมายยกเลิกแต่ยังเก็บไว้ในระบบ เลขที่บิลนี้จะไม่ถูกนำกลับมาใช้ใหม่
            และสามารถออกบิลใหม่สำหรับรอบเดียวกันได้
          </p>
          <Field label="เหตุผลการยกเลิก" required>
            <input name="reason" required className="input" placeholder="เช่น ยอดผิด ออกบิลซ้ำ" />
          </Field>
          <SubmitButton className="btn w-full bg-bad text-white hover:bg-bad/90">ยืนยันยกเลิกใบวางบิล</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function VoidPaymentButton({ paymentId, receiptNo }: { paymentId: string; receiptNo: string }) {
  return (
    <Sheet
      title={`ยกเลิกใบเสร็จ ${receiptNo}`}
      triggerClassName="btn btn-ghost btn-sm text-bad"
      trigger="ยกเลิก"
    >
      {(close) => (
        <ActionForm action={voidPayment} onSuccess={close}>
          <input type="hidden" name="id" value={paymentId} />
          <p className="text-sm text-ink-2">ยอดชำระนี้จะถูกหักออกจากใบวางบิล และใบเสร็จจะแสดงสถานะ “ยกเลิก”</p>
          <Field label="เหตุผลการยกเลิก" required>
            <input name="reason" required className="input" placeholder="เช่น บันทึกยอดผิด เช็คสลิปแล้วไม่พบยอดโอน" />
          </Field>
          <SubmitButton className="btn w-full bg-bad text-white hover:bg-bad/90">ยืนยันยกเลิกใบเสร็จ</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

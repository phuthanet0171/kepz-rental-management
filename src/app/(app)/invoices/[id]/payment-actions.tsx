"use client";

import { PayMethodField, type PayMethod } from "@/components/pay-method-field";
import { Ban, Camera, CheckCircle2, ChevronDown, Loader2, Wallet, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { LATE_AUTO, lateAmount, LateFeeField, type LateChoice } from "@/components/late-fee-field";
import { daysBetween, money } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/client";
import { recordPayment, saveLateFee, voidInvoice, voidPayment } from "../actions";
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

/**
 * ช่องทาง + รายละเอียดที่ไม่บังคับ (พับไว้): ชื่อช่องเลขอ้างอิงเปลี่ยนตามช่องทาง · เงินสดไม่มีช่องนี้
 * (เดิมช่องเดียว "เลขอ้างอิง / 4 หลักท้ายบัตร" ขึ้นทุกช่องทาง และทุกช่องวางเรียงกันจนดูเหมือนต้องกรอกหมด)
 */
function MethodAndDetails({ invoiceId }: { invoiceId: string }) {
  const [method, setMethod] = useState<PayMethod>("transfer");
  return (
    <>
      <PayMethodField label="ช่องทาง" value={method} onChange={setMethod} />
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

export type LateInfo = {
  /** นับค่าปรับตั้งแต่วันนี้ */
  from: string;
  rate: number;
  /** ยอดที่ตกลงกันไว้แล้ว (null = ตามที่ระบบคิด) */
  agreed: number | null;
};

/** ค่าปรับจ่ายช้าถึงวันที่จ่าย + เลือกคิดตามนั้น แก้ยอด หรือไม่คิด */
function LateFeeChoice({ late, asOf }: { late: LateInfo; asOf: string }) {
  const [choice, setChoice] = useState<LateChoice>(late.agreed === null ? LATE_AUTO : { mode: "edit", text: String(late.agreed) });
  const days = daysBetween(late.from, asOf);
  if (!(days > 0)) return null; // จ่ายตั้งแต่ยังไม่เลยกำหนด
  const auto = roundMoney(days * late.rate);
  return (
    <>
      <input type="hidden" name="late_mode" value={choice.mode} />
      <input type="hidden" name="late_amount" value={choice.text} />
      <LateFeeField
        title="ค่าปรับจ่ายช้า"
        how={`ช้า ${days} วัน × ${money(late.rate)}`}
        auto={auto}
        money={(v) => `${money(v)} บาท`}
        value={choice}
        onChange={setChoice}
        note={lateAmount(choice, auto) > 0 ? "ไม่รวมในยอดที่รับตอนนี้ ระบบใส่ในบิลใบถัดไปให้" : "จะไม่มีค่าปรับนี้ในบิลใบถัดไป"}
      />
    </>
  );
}

/** ลดหรือไม่คิดค่าปรับจากหน้าบิล (ไม่ต้องรอรับเงิน) */
export function LateFeeButton({ invoiceId, late, today }: { invoiceId: string; late: LateInfo; today: string }) {
  return (
    <Sheet title="ค่าปรับจ่ายช้า" triggerClassName="btn btn-outline btn-sm min-h-10 shrink-0" trigger="ลด / ไม่คิด">
      {(close) => (
        <ActionForm
          action={saveLateFee}
          onSuccess={() => {
            close();
            toast("บันทึกค่าปรับแล้ว", { tone: "ok" });
          }}
        >
          <input type="hidden" name="invoice_id" value={invoiceId} />
          <LateFeeChoice late={late} asOf={today} />
          <SubmitButton className="btn btn-primary w-full">บันทึกค่าปรับ</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** เลิกยกเว้น: กลับไปคิดค่าปรับตามที่ระบบคิด */
export function RestoreLateFeeButton({ invoiceId }: { invoiceId: string }) {
  return (
    <ActionForm action={saveLateFee} className="shrink-0" onSuccess={() => toast("กลับไปคิดค่าปรับแล้ว", { tone: "ok" })}>
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <input type="hidden" name="late_mode" value="reset" />
      <SubmitButton className="btn btn-outline btn-sm min-h-10">กลับไปคิด</SubmitButton>
    </ActionForm>
  );
}

/** หน้าต่างเปิดเมื่อกดปุ่มในหน้าบิลเท่านั้น ไม่เด้งเอง (เจ้าของขอ 26 ธ.ค. 2569) · บันทึกรับเงินแล้วอยู่หน้าบิลเดิม · ใบเสร็จเปิดเมื่อกดปุ่มเอง (เจ้าของขอ 24 ธ.ค. 2569: เดิมพาไปหน้าใบเสร็จทันที ใช้ยาก) */
export function RecordPaymentButton({
  invoiceId,
  outstanding,
  today,
  late,
  label = "รับเงิน",
  triggerClassName = "btn btn-brand",
  hidden = false,
}: {
  invoiceId: string;
  outstanding: number;
  today: string;
  /** ค่าปรับจ่ายช้าของบิลนี้ (เฉพาะเจ้าของ): เลือกลดหรือไม่คิดได้ตอนรับเงิน */
  late?: LateInfo;
  label?: ReactNode;
  triggerClassName?: string;
  /** ซ่อนปุ่ม (บิลชำระครบแล้ว) แต่ยังคงหน้าต่างไว้ เพื่อให้ปิดหน้าต่างและขึ้นข้อความหลังบันทึกได้ */
  hidden?: boolean;
}) {
  const [paidOn, setPaidOn] = useState(today);
  return (
    <Sheet
      title="บันทึกรับเงิน"
      description={`ยอดค้าง ${money(outstanding)} บาท`}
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
            close();
            // มีข้อความกลับมา = รับเงินแล้ว แต่ค่าปรับบันทึกไม่สำเร็จ
            toast(s.message ?? "รับเงินแล้ว · กดปุ่ม “ใบเสร็จ” เมื่อต้องการเปิด", { tone: s.message ? "bad" : "ok" });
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
              <DateInput name="paid_on" required max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="input" />
            </Field>
          </div>
          {late && paidOn && <LateFeeChoice late={late} asOf={paidOn} />}
          <MethodAndDetails invoiceId={invoiceId} />
          <SubmitButton className="btn btn-primary w-full">บันทึกรับเงิน</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function VoidInvoiceButton({ invoiceId, triggerClassName = "btn btn-ghost text-bad" }: { invoiceId: string; triggerClassName?: string }) {
  return (
    <Sheet
      title="ยกเลิกใบวางบิล"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Ban className="size-4" /> ยกเลิกบิลนี้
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
      triggerClassName="btn btn-ghost btn-sm min-h-10 text-bad"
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

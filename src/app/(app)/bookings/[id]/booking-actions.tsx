"use client";

import { Camera, CalendarClock, Loader2, PackageCheck, PackageOpen, Wallet, X, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signalNavigation } from "@/components/shell/nav-pending";
import { PayMethodField } from "@/components/pay-method-field";
import { Alert, Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { DateTimeInput } from "@/components/ui/date-input";
import {
  addLocal,
  isLocalDateTime,
  isoToLocal,
  latePeriods,
  localToIso,
  PERIOD_UNIT,
  round2,
  settle,
  billablePeriods,
  type BookingView,
} from "@/lib/bookings";
import { baht } from "@/lib/format";
import { shrinkImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { cancelBooking, extendBooking, handOver, receivePayment, returnItem } from "../actions";
import type { ActionState } from "@/lib/types";

const receiptUrl = (bookingId: string, paymentId: string) => `/print/booking/${bookingId}/receipt/${paymentId}?saved=1`;

/**
 * บันทึกแล้วมีการรับเงิน (action คืน id รายการรับเงิน) = ปิดหน้าต่างแล้วเปิดใบเสร็จของครั้งนั้นทันที
 * มีแถบ "รับเงินแล้ว" บอกขั้นต่อไป ไม่เด้งหน้าต่างพิมพ์เอง (เหมือนรับเงินบิลรายเดือน) · ไม่มีการรับเงิน = ปิดหน้าต่างอย่างเดียว
 */
function useOpenReceipt(bookingId: string) {
  const router = useRouter();
  return (close: () => void) => (s: NonNullable<ActionState>) => {
    close();
    if (!s.id) return;
    signalNavigation();
    router.push(receiptUrl(bookingId, s.id));
  };
}

/** จองใหม่พร้อมรับเงิน (?receipt=…): เปิดใบเสร็จต่อทันที ย้อนกลับจากใบเสร็จจะกลับมาหน้าการจองนี้ */
export function OpenReceiptOnLoad({ bookingId, paymentId }: { bookingId: string; paymentId: string }) {
  const router = useRouter();
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    // ลบ ?receipt= ออกก่อน: ย้อนกลับมาหน้านี้จะไม่เด้งไปใบเสร็จซ้ำ
    const url = new URL(window.location.href);
    url.searchParams.delete("receipt");
    window.history.replaceState(window.history.state, "", url);
    signalNavigation();
    router.push(receiptUrl(bookingId, paymentId));
  }, [bookingId, paymentId, router]);
  return null;
}

/** ถ่ายรูป/เลือกรูปสภาพของ อัปโหลดตรงไปที่ storage แล้วส่งเฉพาะ path ไปกับฟอร์ม */
function PhotoPicker({ bookingId, label }: { bookingId: string; label: string }) {
  const [photos, setPhotos] = useState<{ path: string; preview: string }[]>([]);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, 12 - photos.length);
    setBusy((n) => n + list.length);
    await Promise.all(
      list.map(async (file) => {
        try {
          const dataUrl = await shrinkImage(file, 1280);
          const blob = await (await fetch(dataUrl)).blob();
          const path = `${bookingId}/${crypto.randomUUID()}.jpg`;
          const { error: upErr } = await createClient()
            .storage.from("booking-photos")
            .upload(path, blob, { contentType: "image/jpeg", upsert: false });
          if (upErr) {
            setError(
              /bucket not found/i.test(upErr.message)
                ? "ยังแนบรูปไม่ได้ กรุณารันไฟล์ 0020_short_rentals.sql ใน Supabase ก่อน"
                : "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง",
            );
            return;
          }
          setPhotos((p) => [...p, { path, preview: dataUrl }]);
        } catch (e) {
          setError((e as Error).message || "เปิดรูปไม่ได้");
        } finally {
          setBusy((n) => n - 1);
        }
      }),
    );
  }

  return (
    <div>
      <span className="label">{label}</span>
      {photos.map((p) => (
        <input key={p.path} type="hidden" name="photo" value={p.path} />
      ))}
      <div className="flex flex-wrap gap-2">
        {photos.map((p) => (
          <span key={p.path} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt="" className="size-20 rounded-xl object-cover" />
            <button
              type="button"
              onClick={() => setPhotos((list) => list.filter((x) => x.path !== p.path))}
              className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-ink text-white"
              aria-label="เอารูปนี้ออก"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {photos.length < 12 && (
          <label className="grid size-20 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line text-muted transition hover:border-ink/30 hover:text-ink">
            {busy > 0 ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
            <span className="sr-only">ถ่ายรูปหรือเลือกรูป</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              disabled={busy > 0}
              onChange={(e) => {
                void add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <span className="mt-1 block text-xs text-muted">ถ่ายให้เห็นสภาพและตำหนิชัดๆ เก็บไว้เป็นหลักฐาน (ไม่บังคับ)</span>
      {error && <span className="mt-1 block text-xs font-medium text-bad">{error}</span>}
    </div>
  );
}

function MoneyInput({ name, defaultValue, label, hint }: { name: string; defaultValue?: number; label: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <input name={name} inputMode="decimal" defaultValue={defaultValue ? String(defaultValue) : ""} placeholder="0" className="input tabular" />
    </Field>
  );
}

export function HandOverButton({ b }: { b: BookingView }) {
  const due = Number(b.due_amount);
  const openReceipt = useOpenReceipt(b.id);
  return (
    <Sheet
      trigger={
        <>
          <PackageOpen className="size-4" /> ส่งของให้ผู้เช่า
        </>
      }
      triggerClassName="btn btn-primary"
      title={`ส่ง ${b.unit_code} ให้ ${b.tenant_name}`}
      description={due > 0 ? "บันทึกสภาพของก่อนส่ง · รับเงินแล้วจะเปิดใบเสร็จให้ทันที" : "บันทึกสภาพของก่อนส่ง ใช้เทียบตอนรับคืน"}
    >
      {(close) => (
        <ActionForm action={handOver} onSuccess={openReceipt(close)}>
          <input type="hidden" name="id" value={b.id} />
          {due > 0 && (
            <Alert tone="warn">
              ผู้เช่ายังค้าง {baht(due)} (ค่าเช่า {baht(b.rent_amount)} + มัดจำ {baht(b.deposit_amount)} − รับแล้ว {baht(b.received_amount)})
            </Alert>
          )}
          {due > 0 && <MoneyInput name="receive_now" label="รับเงินตอนนี้" defaultValue={due} hint="แก้ได้ถ้ารับไม่ครบ" />}
          {due > 0 && <PayMethodField />}
          <Field label="สภาพของตอนส่ง">
            <textarea name="condition" rows={3} maxLength={1000} className="input" placeholder="เช่น ครบชุด มีรอยขีดเล็กที่แขนซ้าย" />
          </Field>
          <PhotoPicker bookingId={b.id} label="รูปตอนส่ง" />
          <SubmitButton className="btn btn-primary w-full">ยืนยันส่งของแล้ว</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function ReturnButton({ b, nowLocal }: { b: BookingView; nowLocal: string }) {
  return (
    <Sheet
      trigger={
        <>
          <PackageCheck className="size-4" /> รับของคืน
        </>
      }
      triggerClassName="btn btn-primary"
      title={`รับ ${b.unit_code} คืนจาก ${b.tenant_name}`}
      description="ตรวจสภาพเทียบกับตอนส่ง คิดค่าปรับ แล้วคืนมัดจำส่วนที่เหลือ"
    >
      {(close) => <ReturnForm b={b} nowLocal={nowLocal} onDone={close} />}
    </Sheet>
  );
}

function ReturnForm({ b, nowLocal, onDone }: { b: BookingView; nowLocal: string; onDone: () => void }) {
  const openReceipt = useOpenReceipt(b.id);
  const [at, setAt] = useState(nowLocal);
  const lateUnits = isLocalDateTime(at) ? latePeriods(b.end_at, localToIso(at), b.rate_period) : 0;
  const suggested = round2(lateUnits * Number(b.late_fee_rate));
  const [lateEdit, setLateEdit] = useState<string | null>(null);
  const [damage, setDamage] = useState("");
  const late = lateEdit ?? String(suggested);
  const s = settle({
    received: Number(b.received_amount),
    rent: Number(b.rent_amount),
    lateFee: Number(late) || 0,
    damageFee: Number(damage) || 0,
  });

  return (
    <ActionForm action={returnItem} onSuccess={openReceipt(onDone)}>
      <input type="hidden" name="id" value={b.id} />
      <Field label="รับคืนเมื่อ" required>
        <DateTimeInput
          name="returned_local"
          required
          max={nowLocal}
          aria-label="รับคืนเมื่อ"
          value={at}
          onChange={(e) => {
            setAt(e.target.value);
            setLateEdit(null);
          }}
        />
      </Field>
      {(b.out_condition || b.out_photos.length > 0) && (
        <div className="rounded-xl bg-canvas px-3.5 py-2.5 text-sm">
          <span className="text-xs text-muted">สภาพตอนส่ง</span>
          <p className="whitespace-pre-line">{b.out_condition || "มีรูปแนบในหน้าการจอง"}</p>
        </div>
      )}
      <Field label="สภาพของตอนรับคืน">
        <textarea name="condition" rows={3} maxLength={1000} className="input" placeholder="เช่น ครบ สภาพดี / ซิปเสีย" />
      </Field>
      <PhotoPicker bookingId={b.id} label="รูปตอนรับคืน" />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="ค่าปรับคืนช้า"
          hint={lateUnits > 0 ? `ช้า ${lateUnits} ${PERIOD_UNIT[b.rate_period]} × ${baht(b.late_fee_rate)}` : "คืนตรงเวลา"}
        >
          <input
            name="late_fee"
            inputMode="decimal"
            className="input tabular"
            value={late}
            onChange={(e) => setLateEdit(e.target.value.replace(/[^\d.]/g, ""))}
          />
        </Field>
        <Field label="ค่าเสียหาย">
          <input
            name="damage_fee"
            inputMode="decimal"
            placeholder="0"
            className="input tabular"
            value={damage}
            onChange={(e) => setDamage(e.target.value.replace(/[^\d.]/g, ""))}
          />
        </Field>
      </div>
      <div className="rounded-2xl bg-canvas p-4 text-sm">
        <Row label="รับจากผู้เช่าแล้ว" value={baht(b.received_amount)} />
        <Row label="ค่าเช่า" value={`− ${baht(b.rent_amount)}`} />
        {(Number(late) || 0) > 0 && <Row label="ค่าปรับคืนช้า" value={`− ${baht(late)}`} />}
        {(Number(damage) || 0) > 0 && <Row label="ค่าเสียหาย" value={`− ${baht(damage)}`} />}
        <div className="mt-2 flex justify-between border-t border-line pt-2 text-base">
          {s.collect > 0 ? (
            <>
              <span>เก็บเงินผู้เช่าเพิ่ม</span>
              <b className="tabular text-bad">{baht(s.collect)}</b>
            </>
          ) : (
            <>
              <span>คืนเงินผู้เช่า</span>
              <b className="tabular text-ok">{baht(s.refund)}</b>
            </>
          )}
        </div>
      </div>
      {(s.collect > 0 || s.refund > 0) && <PayMethodField label={s.collect > 0 ? "วิธีรับเงินที่เก็บเพิ่ม" : "วิธีคืนเงิน"} />}
      <SubmitButton className="btn btn-primary w-full">
        {s.collect > 0 ? `ยืนยันรับคืน และเก็บเพิ่ม ${baht(s.collect)}` : `ยืนยันรับคืน และคืนเงิน ${baht(s.refund)}`}
      </SubmitButton>
    </ActionForm>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-muted">{label}</span>
      <span className="tabular">{value}</span>
    </div>
  );
}

export function ReceiveButton({ b }: { b: BookingView }) {
  const due = Number(b.due_amount);
  const openReceipt = useOpenReceipt(b.id);
  return (
    <Sheet
      trigger={
        <>
          <Wallet className="size-4" /> รับเงิน
        </>
      }
      title="รับเงินจากผู้เช่า"
      description={`ค้างรับ ${baht(due)} · บันทึกแล้วจะเปิดใบเสร็จให้ทันที`}
    >
      {(close) => (
        <ActionForm action={receivePayment} onSuccess={openReceipt(close)}>
          <input type="hidden" name="id" value={b.id} />
          <MoneyInput name="amount" label="จำนวนเงิน" defaultValue={due} />
          <PayMethodField />
          <SubmitButton className="btn btn-primary w-full">บันทึกรับเงิน</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function ExtendButton({ b }: { b: BookingView }) {
  const [end, setEnd] = useState(addLocal(isoToLocal(b.end_at), b.rate_period, 1));
  const valid = isLocalDateTime(end) && Date.parse(localToIso(end)) > Date.parse(b.end_at);
  const extraUnits = valid ? billablePeriods(b.end_at, localToIso(end), b.rate_period) : 0;
  const [extraEdit, setExtraEdit] = useState<string | null>(null);
  const extra = extraEdit ?? String(round2(extraUnits * Number(b.rate)));
  return (
    <Sheet
      trigger={
        <>
          <CalendarClock className="size-4" /> เช่าต่อ / เปลี่ยนเวลาคืน
        </>
      }
      title="เปลี่ยนเวลาคืน"
      description="ระบบเช็กให้ว่าชิ้นนี้ไม่มีคิวจองต่อในช่วงที่ขยาย"
    >
      {(close) => (
        <ActionForm action={extendBooking} onSuccess={close}>
          <input type="hidden" name="id" value={b.id} />
          <Field label="คืนของใหม่" required>
            <DateTimeInput
              name="end_local"
              required
              aria-label="คืนของใหม่"
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setExtraEdit(null);
              }}
            />
          </Field>
          <Field
            label="ค่าเช่าเพิ่ม"
            hint={extraUnits > 0 ? `เพิ่ม ${extraUnits} ${PERIOD_UNIT[b.rate_period]} × ${baht(b.rate)}` : "ใส่ 0 ถ้าไม่คิดเพิ่ม"}
          >
            <input
              name="extra_rent"
              inputMode="decimal"
              className="input tabular"
              value={extra}
              onChange={(e) => setExtraEdit(e.target.value.replace(/[^\d.]/g, ""))}
            />
          </Field>
          <SubmitButton className="btn btn-primary w-full">บันทึกเวลาคืนใหม่</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

export function CancelButton({ b, triggerClassName = "btn btn-outline text-bad" }: { b: BookingView; triggerClassName?: string }) {
  const received = Number(b.received_amount);
  return (
    <Sheet
      trigger={
        <>
          <XCircle className="size-4" /> ยกเลิกการจอง
        </>
      }
      triggerClassName={triggerClassName}
      title="ยกเลิกการจอง"
      description="ชิ้นนี้จะกลับมาว่างให้คนอื่นจองช่วงเวลานี้ได้"
    >
      {(close) => (
        <ActionForm action={cancelBooking} onSuccess={close}>
          <input type="hidden" name="id" value={b.id} />
          <Field label="เหตุผล">
            <input name="reason" maxLength={200} className="input" placeholder="เช่น ผู้เช่าเปลี่ยนใจ" />
          </Field>
          {received > 0 && (
            <MoneyInput
              name="refund"
              label="คืนเงินผู้เช่า"
              defaultValue={received}
              hint={`รับไว้แล้ว ${baht(received)} ถ้าร้านเก็บค่ายกเลิก ใส่ยอดที่คืนจริง`}
            />
          )}
          {received > 0 && <PayMethodField label="วิธีคืนเงิน" />}
          <SubmitButton className="btn btn-primary w-full bg-bad">ยืนยันยกเลิก</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

"use client";

import { Camera, CalendarClock, Loader2, PackageCheck, Tag, Truck, Wallet, X, XCircle } from "lucide-react";
import { useState } from "react";
import { DiscountField } from "@/components/discount-field";
import { LATE_AUTO, lateAmount, LateFeeField, type LateChoice } from "@/components/late-fee-field";
import { PayMethodField } from "@/components/pay-method-field";
import { Alert, Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { DateTimeInput } from "@/components/ui/date-input";
import { PickChips } from "@/components/ui/pick-chips";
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
  thDay,
  thTime,
  type BookingView,
} from "@/lib/bookings";
import { discountAmount, NO_DISCOUNT, type Discount } from "@/lib/discount";
import { baht } from "@/lib/format";
import { shrinkImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { cancelBooking, extendBooking, handOver, receivePayment, returnItem, setBookingDiscount } from "../actions";
import type { ActionState } from "@/lib/types";

/** บันทึกแล้วอยู่หน้าเดิม · มีการรับเงิน (action คืน id) = บอกว่ารับแล้ว ใบเสร็จเปิดเมื่อกดปุ่มเอง */
const saved = (close: () => void) => (s: NonNullable<ActionState>) => {
  close();
  if (s.id) toast("รับเงินแล้ว · กดปุ่ม “ใบเสร็จ” เมื่อต้องการเปิด", { tone: "ok" });
};

/** ให้ส่วนลด แก้ หรือเอาออก ได้จนกว่าจะรับของคืน */
export function DiscountButton({ booking: b }: { booking: BookingView }) {
  const had = Number(b.discount) || 0;
  const full = round2(Number(b.rent_amount) + had);
  const [d, setD] = useState<Discount>(had > 0 ? { unit: "baht", text: String(had) } : NO_DISCOUNT);
  const amount = discountAmount(d, full);
  return (
    <Sheet
      title={had > 0 ? "แก้ส่วนลด" : "ให้ส่วนลด"}
      description={`ค่าเช่า ${baht(full)}`}
      triggerClassName="btn btn-outline btn-sm -my-1 min-h-10 shrink-0"
      trigger={
        <>
          <Tag className="size-4" /> {had > 0 ? "แก้ส่วนลด" : "ส่วนลด"}
        </>
      }
    >
      {(close) => (
        <div className="space-y-3">
          <ActionForm
            action={setBookingDiscount}
            onSuccess={(s) => {
              close();
              toast(s.message ?? "บันทึกส่วนลดแล้ว", { tone: "ok" });
            }}
          >
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="discount" value={String(amount)} />
            <DiscountField base={full} value={d} onChange={setD} autoFocus />
            <SubmitButton className="btn btn-primary w-full" disabled={!(amount > 0) || amount > full}>
              บันทึกส่วนลด
            </SubmitButton>
          </ActionForm>
          {had > 0 && (
            <ActionForm
              action={setBookingDiscount}
              onSuccess={() => {
                close();
                setD(NO_DISCOUNT);
                toast("เอาส่วนลดออกแล้ว", { tone: "ok" });
              }}
            >
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="discount" value="0" />
              <SubmitButton className="btn btn-ghost w-full text-bad">เอาส่วนลดออก</SubmitButton>
            </ActionForm>
          )}
        </div>
      )}
    </Sheet>
  );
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
  return (
    <Sheet
      trigger={
        <>
          <Truck className="size-4" /> ส่งของให้ผู้เช่า
        </>
      }
      triggerClassName="btn btn-brand min-h-12 w-full text-base"
      title={`ส่ง ${b.unit_code} ให้ ${b.tenant_name}`}
      description={due > 0 ? "บันทึกสภาพของก่อนส่ง และรับเงินที่ค้าง" : "บันทึกสภาพของก่อนส่ง ใช้เทียบตอนรับคืน"}
    >
      {(close) => (
        <ActionForm action={handOver} onSuccess={saved(close)}>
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
      triggerClassName="btn btn-brand min-h-12 w-full text-base"
      title={`รับ ${b.unit_code} คืนจาก ${b.tenant_name}`}
      description="ตรวจสภาพเทียบกับตอนส่ง คิดค่าปรับ แล้วคืนมัดจำส่วนที่เหลือ"
    >
      {(close) => <ReturnForm b={b} nowLocal={nowLocal} onDone={close} />}
    </Sheet>
  );
}

function ReturnForm({ b, nowLocal, onDone }: { b: BookingView; nowLocal: string; onDone: () => void }) {
  const [at, setAt] = useState(nowLocal);
  const lateUnits = isLocalDateTime(at) ? latePeriods(b.end_at, localToIso(at), b.rate_period) : 0;
  const suggested = round2(lateUnits * Number(b.late_fee_rate));
  const [late, setLate] = useState<LateChoice>(LATE_AUTO);
  const [damage, setDamage] = useState("");
  const lateNum = lateAmount(late, suggested);
  const s = settle({
    received: Number(b.received_amount),
    rent: Number(b.rent_amount),
    lateFee: lateNum,
    damageFee: Number(damage) || 0,
  });

  return (
    <ActionForm action={returnItem} onSuccess={saved(onDone)}>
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
            // ยอดที่พิมพ์เองคิดจากเวลาเดิม: กลับไปใช้ยอดที่ระบบคิดใหม่ · เลือก "ไม่คิด" ไว้ คงเดิม
            setLate((l) => (l.mode === "edit" ? LATE_AUTO : l));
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
      <input type="hidden" name="late_fee" value={String(lateNum)} />
      {suggested > 0 && (
        <LateFeeField
          title="ค่าปรับคืนช้า"
          how={`ช้า ${lateUnits} ${PERIOD_UNIT[b.rate_period]} × ${baht(b.late_fee_rate)}`}
          auto={suggested}
          money={baht}
          value={late}
          onChange={setLate}
        />
      )}
      <div className={suggested > 0 ? undefined : "grid grid-cols-2 gap-3"}>
        {!(suggested > 0) && (
          <Field label="ค่าปรับคืนช้า" hint={lateUnits > 0 ? "ชิ้นนี้ไม่ได้ตั้งค่าปรับไว้" : "คืนตรงเวลา"}>
            <input
              inputMode="decimal"
              placeholder="0"
              className="input tabular"
              value={late.mode === "edit" ? late.text : ""}
              onChange={(e) => setLate({ mode: "edit", text: e.target.value.replace(/[^\d.]/g, "") })}
            />
          </Field>
        )}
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
        {lateNum > 0 && <Row label="ค่าปรับคืนช้า" value={`− ${baht(lateNum)}`} />}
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

export function ReceiveButton({ b, triggerClassName }: { b: BookingView; triggerClassName?: string }) {
  const due = Number(b.due_amount);
  return (
    <Sheet
      trigger={
        <>
          <Wallet className="size-4" /> รับเงิน
        </>
      }
      triggerClassName={triggerClassName}
      title="รับเงินจากผู้เช่า"
      description={`ค้างรับ ${baht(due)}`}
    >
      {(close) => (
        <ActionForm action={receivePayment} onSuccess={saved(close)}>
          <input type="hidden" name="id" value={b.id} />
          <MoneyInput name="amount" label="จำนวนเงิน" defaultValue={due} />
          <PayMethodField />
          <SubmitButton className="btn btn-primary w-full">บันทึกรับเงิน</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** เปลี่ยนวันเวลา: ยังไม่ส่งของ = แก้ได้ทั้งวันรับและวันคืน · ส่งแล้ว = แก้วันคืน */
export function ExtendButton({ b, triggerClassName }: { b: BookingView; triggerClassName?: string }) {
  const reserved = b.status === "reserved";
  return (
    <Sheet
      trigger={
        <>
          <CalendarClock className="size-4" /> {reserved ? "เปลี่ยนวัน" : "เช่าต่อ"}
        </>
      }
      triggerClassName={triggerClassName}
      title={reserved ? "เปลี่ยนวันรับ / คืน" : "เช่าต่อ / เปลี่ยนวันคืน"}
      description="ระบบเช็กให้ว่าชิ้นนี้ไม่ชนกับคิวจองอื่น"
    >
      {(close) => <RescheduleForm b={b} reserved={reserved} onDone={close} />}
    </Sheet>
  );
}

function RescheduleForm({ b, reserved, onDone }: { b: BookingView; reserved: boolean; onDone: () => void }) {
  const unit = PERIOD_UNIT[b.rate_period];
  const oldStart = isoToLocal(b.start_at);
  const oldEnd = isoToLocal(b.end_at);
  const [start, setStart] = useState(oldStart);
  const [end, setEnd] = useState(reserved ? oldEnd : addLocal(oldEnd, b.rate_period, 1));
  const [rentEdit, setRentEdit] = useState<string | null>(null);
  const valid = isLocalDateTime(start) && isLocalDateTime(end) && end > start;
  const before = billablePeriods(b.start_at, b.end_at, b.rate_period);
  const now = valid ? billablePeriods(localToIso(start), localToIso(end), b.rate_period) : before;
  const diff = now - before;
  // คิดจากค่าเช่าเดิม ± วันที่เปลี่ยน (ส่วนลดที่ให้ไว้เดิมยังอยู่)
  const auto = Math.max(0, round2(Number(b.rent_amount) + diff * Number(b.rate)));
  const rent = rentEdit ?? String(auto);

  const changeStart = (v: string) => {
    if (isLocalDateTime(v) && valid) setEnd(isoToLocal(new Date(Date.parse(localToIso(v)) + Date.parse(localToIso(end)) - Date.parse(localToIso(start)))));
    setStart(v);
    setRentEdit(null);
  };

  return (
    <ActionForm action={extendBooking} onSuccess={onDone}>
      <input type="hidden" name="id" value={b.id} />
      {reserved && (
        <Field label="รับของ" required hint={start !== oldStart ? `เดิม ${thDay(b.start_at)} ${thTime(b.start_at)}` : undefined}>
          <DateTimeInput name="start_local" required aria-label="รับของ" value={start} onChange={(e) => changeStart(e.target.value)} />
        </Field>
      )}
      <div>
        <Field label="คืนของ" required hint={end !== oldEnd ? `เดิม ${thDay(b.end_at)} ${thTime(b.end_at)}` : undefined}>
          <DateTimeInput
            name="end_local"
            required
            min={start}
            aria-label="คืนของ"
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setRentEdit(null);
            }}
          />
        </Field>
        <PickChips
          label="ปุ่มลัดวันคืน"
          options={[1, 2, 3, 7].map((n) => {
            const v = addLocal(oldEnd, b.rate_period, n);
            return {
              key: String(n),
              label: `+${n} ${unit}`,
              on: end === v,
              pick: () => {
                setEnd(v);
                setRentEdit(null);
              },
            };
          })}
        />
      </div>
      <Field
        label="ค่าเช่ารวม (บาท)"
        required
        hint={
          diff === 0
            ? `เช่า ${now} ${unit} เท่าเดิม`
            : `เดิม ${baht(b.rent_amount)} · ${diff > 0 ? "เพิ่ม" : "ลด"} ${Math.abs(diff)} ${unit} × ${baht(b.rate)}`
        }
      >
        <input
          name="rent_amount"
          inputMode="decimal"
          required
          className="input tabular"
          value={rent}
          onChange={(e) => setRentEdit(e.target.value.replace(/[^\d.]/g, ""))}
        />
      </Field>
      {!valid && <p className="text-sm font-medium text-bad">เวลาคืนของต้องหลังเวลารับของ</p>}
      <SubmitButton className="btn btn-primary w-full" disabled={!valid}>
        บันทึกวันเวลาใหม่
      </SubmitButton>
    </ActionForm>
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

"use client";

import clsx from "clsx";
import { useState } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { RATE_PERIOD_LABEL, type RatePeriod } from "@/lib/bookings";
import { saveRentalType } from "./actions";

export type RentalTypeRow = { code: string; name: string; rate_period: RatePeriod; default_deposit: number; late_fee: number };

/**
 * ตั้งค่าประเภทของเช่า (เฉพาะ Owner) แยกเป็น 2 เรื่อง ไม่ปนกัน:
 * - period: แต่ละประเภทเช่ารายเดือนหรือรายวัน (อยู่ในหน้าตั้งค่า ใช้ไม่บ่อย)
 * - fees: มัดจำและค่าปรับคืนช้าของประเภทที่เช่ารายวัน ใช้เมื่อชิ้นนั้นไม่ได้ตั้งเอง (หน้าตั้งค่า) · ตั้งรายชิ้นที่หน้าของชิ้นนั้น หรือตอนเพิ่มของ
 * ราคาต่อชิ้นแก้ในหน้าสาขา
 */
export function RentalTypesButton({
  types,
  variant,
  triggerClassName,
}: {
  types: RentalTypeRow[];
  variant: "period" | "fees";
  triggerClassName?: string;
}) {
  const list = variant === "fees" ? types.filter((t) => t.rate_period !== "month") : types;
  return (
    <Sheet
      trigger={
        variant === "fees" ? (
          <span>
            มัดจำ<span className="max-sm:hidden">และ</span>
            <span className="sm:hidden">/</span>ค่าปรับ
          </span>
        ) : (
          "เลือกแบบเช่า"
        )
      }
      triggerClassName={triggerClassName}
      title={variant === "fees" ? "มัดจำและค่าปรับของเช่ารายวัน" : "แต่ละประเภทเช่าแบบไหน"}
      description={
        variant === "fees"
          ? "ค่าตั้งต้นของทุกชิ้นในแบบนั้น · ชิ้นไหนไม่เท่ากัน ตั้งที่หน้าของชิ้นนั้น กด “แก้ไข”"
          : "รายเดือน = ทำสัญญา แล้วออกบิลทุกเดือน · รายวัน = จอง ส่งของ รับคืน (เมนูเช่าของรายวัน)"
      }
    >
      {() => (
        <div className="space-y-4">
          {list.length === 0 ? (
            <p className="text-sm text-muted">ยังไม่มีประเภทที่เช่ารายวัน · ไปที่ ตั้งค่า › สาขาและแบบเช่า</p>
          ) : (
            list.map((t) => <TypeForm key={t.code} t={t} variant={variant} />)
          )}
        </div>
      )}
    </Sheet>
  );
}

function TypeForm({ t, variant }: { t: RentalTypeRow; variant: "period" | "fees" }) {
  const [period, setPeriod] = useState<RatePeriod>(t.rate_period);
  const short = variant === "fees";
  return (
    <ActionForm action={saveRentalType} resetOnSuccess={false} className="space-y-3 rounded-2xl border border-line p-4">
      <input type="hidden" name="code" value={t.code} />
      <input type="hidden" name="rate_period" value={period} />
      <div className="font-semibold">{t.name}</div>
      {variant === "period" && (
      <div className="grid grid-cols-2 rounded-xl bg-canvas p-1" role="radiogroup" aria-label={`คิดราคา ${t.name}`}>
        {(Object.keys(RATE_PERIOD_LABEL) as RatePeriod[]).map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={period === p}
            onClick={() => setPeriod(p)}
            className={clsx(
              "h-9 rounded-lg text-sm font-semibold transition",
              period === p ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {p === "month" ? "รายเดือน" : "รายวัน"}
          </button>
        ))}
      </div>
      )}
      {period !== t.rate_period && (
        <p className="text-xs text-muted">
          เปลี่ยนวิธีคิดราคาได้เมื่อประเภทนี้ไม่มีสัญญาที่ใช้งานอยู่ และไม่มีการจองที่ยังไม่ปิด
        </p>
      )}
      {short ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="มัดจำต่อชิ้น">
            <input name="default_deposit" inputMode="decimal" defaultValue={t.default_deposit || ""} placeholder="0" className="input tabular" />
          </Field>
          <Field label="คืนช้า ปรับต่อวัน">
            <input name="late_fee" inputMode="decimal" defaultValue={t.late_fee || ""} placeholder="0" className="input tabular" />
          </Field>
        </div>
      ) : (
        <>
          <input type="hidden" name="default_deposit" value={t.default_deposit} />
          <input type="hidden" name="late_fee" value={t.late_fee} />
        </>
      )}
      <SubmitButton className="btn btn-primary btn-sm">บันทึก{t.name}</SubmitButton>
    </ActionForm>
  );
}

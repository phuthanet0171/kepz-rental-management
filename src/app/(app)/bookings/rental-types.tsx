"use client";

import clsx from "clsx";
import { useState } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { RATE_PERIOD_LABEL, type RatePeriod } from "@/lib/bookings";
import { saveRentalType } from "./actions";

export type RentalTypeRow = { code: string; name: string; rate_period: RatePeriod; default_deposit: number; late_fee: number };

/** ตั้งค่ารายการเช่าแต่ละประเภท: คิดราคาต่อเดือน/ต่อวัน มัดจำต่อชิ้น และค่าปรับคืนช้า (เฉพาะ Owner) */
export function RentalTypesButton({ types }: { types: RentalTypeRow[] }) {
  return (
    <Sheet
      trigger="ราคาและค่าปรับ"
      title="รายการเช่ารายวัน"
      description="เลือกว่าของแต่ละประเภทคิดราคาแบบไหน ของที่คิดต่อวันจะใช้การจอง ส่วนรายเดือนใช้การทำสัญญาเหมือนเดิม ราคาต่อชิ้นแก้ได้ในหน้าสาขา"
    >
      {() => (
        <div className="space-y-4">
          {types.map((t) => (
            <TypeForm key={t.code} t={t} />
          ))}
        </div>
      )}
    </Sheet>
  );
}

function TypeForm({ t }: { t: RentalTypeRow }) {
  const [period, setPeriod] = useState<RatePeriod>(t.rate_period);
  const short = period !== "month";
  return (
    <ActionForm action={saveRentalType} resetOnSuccess={false} className="space-y-3 rounded-2xl border border-line p-4">
      <input type="hidden" name="code" value={t.code} />
      <input type="hidden" name="rate_period" value={period} />
      <div className="font-semibold">{t.name}</div>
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
            {RATE_PERIOD_LABEL[p]}
          </button>
        ))}
      </div>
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

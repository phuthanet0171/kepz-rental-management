"use client";

import { CircleCheck, IdCard, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui";
import { IdCardPicker } from "@/components/id-card-picker";
import { thDate } from "@/lib/format";
import { docLabel, docStatus, type DocKind, type TenantDocs } from "@/lib/rental-docs";

/** ช่องแนบบัตร 1 ใบ: ใบขับขี่มีวันหมดอายุให้กรอกด้วย (ไม่บังคับ บางใบเป็นตลอดชีพ) */
export function DocInputs({ kind, label = docLabel(kind), required = true, min }: { kind: DocKind; label?: string; required?: boolean; min?: string }) {
  const license = kind === "license";
  return (
    <div className="space-y-4">
      <IdCardPicker name={license ? "license_photo" : "id_card"} label={`รูป${label}`} required={required} license={license} />
      {license && (
        <Field label="วันหมดอายุใบขับขี่" hint="ดูจากหน้าบัตร · ไม่มีวันหมดอายุ (ตลอดชีพ) เว้นว่างได้">
          <DateInput name="license_expires_on" min={min} className="input" aria-label="วันหมดอายุใบขับขี่" />
        </Field>
      )}
    </div>
  );
}

/**
 * บัตรที่ต้องใช้กับของที่เลือก ในฟอร์มจอง/ทำสัญญา
 * มีรูปแล้ว = บรรทัดเขียวบรรทัดเดียว (กดเปลี่ยนได้) · ยังไม่มีหรือหมดอายุ = ช่องแนบรูปขึ้นให้ตรงนี้เลย ไม่ต้องไปหน้าอื่น
 */
export function RentalDocField({
  kind,
  docs,
  on,
  owner,
  ready,
}: {
  kind: DocKind;
  /** null = ผู้เช่าใหม่ (ยังไม่มีบัตรในระบบ) */
  docs: TenantDocs | null;
  /** วันรับของ */
  on: string;
  /** เปลี่ยนรูปที่ยังใช้ได้อยู่ ทำได้เฉพาะเจ้าของ */
  owner: boolean;
  /** รัน SQL ของบัตรนี้แล้ว (ยังไม่รัน = แนบไม่ได้ และไม่บังคับ) */
  ready: boolean;
}) {
  const [change, setChange] = useState(false);
  const label = docLabel(kind, docs);
  if (!ready) {
    return owner ? (
      <p className="rounded-xl bg-warn-soft px-3.5 py-3 text-sm text-warn">
        ยังแนบ{label}ไม่ได้ · รันไฟล์ {kind === "license" ? "0040_tenant_license.sql" : "0039_tenant_id_card.sql"} ใน Supabase ก่อน
      </p>
    ) : null;
  }
  const status = docs ? docStatus(kind, docs, on) : "missing";

  if (status === "ok" && !change) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-ok-soft px-3.5 py-3 text-sm">
        <CircleCheck className="size-5 shrink-0 text-ok" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-ok">มีรูป{label}แล้ว</div>
          <div className="text-xs text-ink-2">
            {kind === "license" && docs?.expires ? `หมดอายุ ${thDate(docs.expires)} · ` : ""}แนบท้ายสัญญาให้อัตโนมัติ
          </div>
        </div>
        {owner && (
          <button type="button" className="btn btn-outline btn-sm shrink-0" onClick={() => setChange(true)}>
            เปลี่ยนรูป
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {status === "expired" ? (
        <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-3 text-sm text-warn">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            ใบขับขี่เดิมหมดอายุ {thDate(docs!.expires)} ก่อนวันรับรถ · แนบใบใหม่
          </span>
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-xl bg-brand-soft px-3.5 py-3 text-sm">
          <IdCard className="mt-0.5 size-4 shrink-0" />
          <span>
            {kind === "license" ? "เช่ารถต้องแนบใบขับขี่" : status === "optional" ? `แนบ${label}ได้ (ไม่บังคับ)` : `เช่าของต้องแนบ${label}`} · แนบครั้งเดียว ครั้งต่อไปใช้รูปเดิม
          </span>
        </p>
      )}
      <DocInputs kind={kind} label={label} required={status !== "optional"} min={on.slice(0, 10) || undefined} />
      {change && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChange(false)}>
          ใช้รูปเดิม
        </button>
      )}
    </div>
  );
}

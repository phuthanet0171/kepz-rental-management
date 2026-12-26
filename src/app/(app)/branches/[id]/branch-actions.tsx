"use client";

import { Droplets, Pencil, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import type { Branch, UnitType } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { updateBranch, updateBranchPrices } from "../actions";
import { ContractTermsFields } from "./contract-terms-fields";
import { RateFields } from "./rate-fields";
import { BranchPriceFields } from "../branch-price-fields";

function hasOverrides(b: Branch) {
  return [b.lessor_name, b.bank_account, b.rent_due_day, b.late_fee_per_day, b.reclaim_day, b.overstay_fee_per_day].some(
    (v) => v !== null && v !== undefined && v !== "",
  );
}

export function EditBranchButton({
  branch,
  unitTypes,
  iconOnly = false,
  triggerClassName = "btn btn-outline min-h-10 shrink-0 px-3 text-sm",
  remove,
}: {
  branch: Branch;
  unitTypes: UnitType[];
  /** ปุ่มเหลือแค่ดินสอ (การ์ดดำหน้าจัดการสาขา) */
  iconOnly?: boolean;
  triggerClassName?: string;
  /** ปุ่มลบสาขา: ท้ายหน้าต่าง (เฉพาะหน้าจัดการสาขา) */
  remove?: ReactNode;
}) {
  return (
    <Sheet
      title="แก้ไขข้อมูลสาขา"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Pencil className={iconOnly ? "size-5" : "size-4"} aria-hidden /> <span className={iconOnly ? "sr-only" : undefined}>{iconOnly ? "แก้ไขสาขา" : "แก้ไข"}</span>
        </>
      }
    >
      {(close) => (
        <>
        <ActionForm action={updateBranch} onSuccess={close}>
          <input type="hidden" name="id" value={branch.id} />
          <Field label="ชื่อสาขา" required>
            <input name="name" required defaultValue={branch.name} className="input" />
          </Field>
          <Field label="ที่อยู่">
            <textarea name="address" rows={2} defaultValue={branch.address ?? ""} className="input min-h-0" />
          </Field>
          <Field label="เบอร์โทรสาขา">
            <input name="phone" type="tel" defaultValue={branch.phone ?? ""} className="input" />
          </Field>
          <Field label="หมายเหตุ">
            <input name="note" defaultValue={branch.note ?? ""} className="input" />
          </Field>
          <div className="overflow-hidden rounded-xl border border-line">
            <div className="border-b border-line bg-canvas/60 px-4 py-2.5">
              <div className="text-sm font-semibold">ราคาและขนาดห้องของสาขานี้</div>
              <div className="text-xs text-muted">ราคาใหม่ใช้กับสัญญาที่ทำหลังจากนี้ ห้องที่ตั้งราคาเฉพาะไว้ยังใช้ราคาของห้องนั้น</div>
            </div>
            <BranchPriceFields unitTypes={unitTypes} />
          </div>
          <details className="group rounded-xl border border-line p-3" open={hasOverrides(branch)}>
            <summary className="cursor-pointer text-sm font-medium">ข้อมูลในสัญญาเฉพาะสาขานี้</summary>
            <p className="mt-1 mb-3 text-xs text-muted">เว้นว่างช่องไหน = ใช้ค่ากลางจากหน้าตั้งค่า</p>
            <ContractTermsFields
              values={branch}
              placeholders={{
                lessor_name: "ใช้ค่ากลาง",
                bank_account: "ใช้ค่ากลาง",
                rent_due_day: "ค่ากลาง",
                late_fee_per_day: "ค่ากลาง",
                reclaim_day: "ค่ากลาง",
                overstay_fee_per_day: "ค่ากลาง",
              }}
            />
          </details>
          {branch.water_rate !== undefined && (
            <details
              className="group rounded-xl border border-line p-3"
              open={[branch.water_rate, branch.water_min, branch.electric_rate, branch.electric_min].some((v) => v !== null && v !== undefined)}
            >
              <summary className="cursor-pointer text-sm font-medium">ค่าน้ำ ค่าไฟเฉพาะสาขานี้</summary>
              <p className="mt-1 mb-3 text-xs text-muted">เว้นว่างช่องไหน = ใช้ค่ากลางจาก ตั้งค่า → ค่าน้ำ ค่าไฟ</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <RateFields icon={<Droplets className="size-4" />} label="ค่าน้ำ" kind="water" s={branch} placeholder="ค่ากลาง" />
                <RateFields icon={<Zap className="size-4" />} label="ค่าไฟ" kind="electric" s={branch} placeholder="ค่ากลาง" />
              </div>
            </details>
          )}
          <label className="flex items-center gap-3 rounded-xl border border-line p-3">
            <input type="checkbox" name="is_active" defaultChecked={branch.is_active} className="size-5 accent-ink" />
            <span>
              <span className="block text-sm font-medium">เปิดใช้งานสาขา</span>
              <span className="block text-xs text-muted">ปิดเพื่อซ่อนสาขาจากการทำสัญญาใหม่ ข้อมูลเดิมยังอยู่ครบ</span>
            </span>
          </label>
          <SubmitButton className="btn btn-primary w-full">บันทึก</SubmitButton>
        </ActionForm>
        {/* อยู่นอกฟอร์ม: ลบสาขามีหน้าต่างยืนยันและฟอร์มของตัวเอง */}
        {remove && <div className="mt-6 flex justify-center border-t border-line pt-4">{remove}</div>}
        </>
      )}
    </Sheet>
  );
}

/** แก้ราคาอย่างเดียว: ทุกแบบ หรือเฉพาะแบบที่แตะ */
export function EditPricesButton({ branchId, unitTypes, triggerClassName, children }: { branchId: string; unitTypes: UnitType[]; triggerClassName: string; children: ReactNode }) {
  return (
    <Sheet title="แก้ราคา" description="ใช้กับสัญญาที่ทำหลังจากนี้ สัญญาเดิมราคาเท่าเดิม" triggerClassName={triggerClassName} trigger={children}>
      {(close) => (
        <ActionForm action={updateBranchPrices} onSuccess={() => (close(), toast("บันทึกราคาแล้ว"))} quiet>
          <input type="hidden" name="id" value={branchId} />
          <div className="-mx-5 -mt-2">
            <BranchPriceFields unitTypes={unitTypes} />
          </div>
          <SubmitButton className="btn btn-primary w-full">บันทึกราคา</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

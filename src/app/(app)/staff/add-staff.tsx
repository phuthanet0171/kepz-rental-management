"use client";

import { Plus } from "lucide-react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { emptyEmployee, fullName, type Employee } from "@/lib/staff";
import type { ActionState } from "@/lib/types";
import { saveStaffMember } from "./actions";

/**
 * เพิ่มพนักงานแบบสั้น: ชื่อ ตำแหน่ง เงินเดือน (รูป บัตรประชาชน ที่อยู่ ประวัติ เติมทีหลังที่ "ข้อมูลส่วนตัว")
 * ใช้ทั้งหน้าพนักงานและแท็บพนักงานในหน้าสาขา
 */
export function AddStaffButton({
  branches = [],
  branchId,
  onSave,
  triggerClassName = "btn btn-primary",
}: {
  /** มีหลายสาขา = ให้เลือกสาขาในฟอร์ม · ไม่ส่งมา = ใช้ branchId เลย */
  branches?: { id: string; name: string }[];
  branchId: string | null;
  onSave: (e: Employee) => Promise<ActionState>;
  triggerClassName?: string;
}) {
  return (
    <Sheet
      title="เพิ่มพนักงาน"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Plus className="size-4" aria-hidden /> เพิ่มพนักงาน
        </>
      }
    >
      {(close) => (
        <ActionForm
          quiet
          resetOnSuccess={false}
          onSuccess={(s) => {
            close();
            toast(s.message ?? "เพิ่มพนักงานแล้ว");
          }}
          action={async (_, fd) => {
            const text = (k: string) => String(fd.get(k) ?? "").trim();
            const e: Employee = {
              ...emptyEmployee(),
              firstName: text("firstName"),
              lastName: text("lastName"),
              position: text("position"),
              salary: Number(text("salary").replace(/[^\d.]/g, "")) || 0,
              branchId: branches.length > 1 ? text("branch") || null : branchId,
            };
            if (!e.firstName || !e.lastName) return { error: "กรุณาใส่ชื่อและนามสกุล" };
            if (!(e.salary > 0)) return { error: "กรุณาใส่เงินเดือน" };
            const res = await onSave(e);
            return res?.error ? res : { ok: true, message: `เพิ่ม ${fullName(e)} แล้ว` };
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="ชื่อ" required>
              <input name="firstName" required className="input" autoComplete="off" />
            </Field>
            <Field label="นามสกุล" required>
              <input name="lastName" required className="input" autoComplete="off" />
            </Field>
          </div>
          <Field label="ตำแหน่ง">
            <input name="position" className="input" placeholder="เช่น ผู้ดูแล" autoComplete="off" />
          </Field>
          <Field label="เงินเดือน (บาท)" required>
            <input name="salary" required inputMode="decimal" className="input tabular" autoComplete="off" />
          </Field>
          {branches.length > 1 && (
            <Field label="ประจำสาขา">
              <select name="branch" className="input" defaultValue={branchId ?? ""}>
                <option value="">ยังไม่ระบุ</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <p className="text-[13px] text-muted">รูป บัตรประชาชน และประวัติ เติมทีหลังได้</p>
          <SubmitButton className="btn btn-primary w-full">บันทึกพนักงาน</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** ปุ่มเดียวกันในหน้าสาขา: บันทึกแล้วรายชื่อในหน้าสาขาโหลดใหม่เอง (saveStaffMember สั่งไว้) */
export function AddBranchStaffButton({ branchId }: { branchId: string }) {
  return <AddStaffButton branchId={branchId} onSave={saveStaffMember} triggerClassName="btn btn-brand" />;
}

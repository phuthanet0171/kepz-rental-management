"use client";

import { Pencil } from "lucide-react";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import type { Tenant } from "@/lib/types";
import { updateTenant } from "../actions";
import { TenantFields, type BranchOption } from "../tenant-fields";

export function EditTenantButton({ tenant, branches, className }: { tenant: Tenant; branches: BranchOption[]; className?: string }) {
  return (
    <Sheet
      title="แก้ไขข้อมูลผู้เช่า"
      triggerClassName={className}
      trigger={
        <>
          <span className="grid size-11 place-items-center rounded-full bg-white/12 transition group-active:scale-90">
            <Pencil className="size-5" strokeWidth={1.8} />
          </span>
          แก้ไข
        </>
      }
    >
      {(close) => (
        <ActionForm action={updateTenant} onSuccess={close}>
          <input type="hidden" name="id" value={tenant.id} />
          <TenantFields tenant={tenant} branches={branches} />
          <SubmitButton className="btn btn-primary w-full">บันทึก</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

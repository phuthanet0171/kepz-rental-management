"use client";

import { Pencil } from "lucide-react";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import type { Tenant } from "@/lib/types";
import { updateTenant } from "../actions";
import { TenantFields, type BranchOption } from "../tenant-fields";

export function EditTenantButton({ tenant, branches }: { tenant: Tenant; branches: BranchOption[] }) {
  return (
    <Sheet
      title="แก้ไขข้อมูลผู้เช่า"
      triggerClassName="btn btn-brand"
      trigger={
        <>
          <Pencil className="size-4" /> แก้ไข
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

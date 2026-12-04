"use client";

import { Card, FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { createTenant } from "../actions";
import { TenantFields, type BranchOption } from "../tenant-fields";

export function NewTenantForm({ returnTo, branches }: { returnTo: string | null; branches: BranchOption[] }) {
  return (
    <ActionForm action={createTenant}>
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      <Card className="p-4 sm:p-5">
        <TenantFields branches={branches} />
      </Card>
      <FormActions>
        <SubmitButton className="btn btn-primary sm:min-w-48">
          {returnTo ? "บันทึกและกลับไปทำสัญญา" : "บันทึกผู้เช่า"}
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

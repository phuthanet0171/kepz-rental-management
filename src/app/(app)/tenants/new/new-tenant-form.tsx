"use client";

import { FormActions } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { createTenant } from "../actions";
import { TenantFields, type BranchOption } from "../tenant-fields";

export function NewTenantForm({
  returnTo,
  branches,
  defaultBranch,
  photo,
}: {
  returnTo: string | null;
  branches: BranchOption[];
  defaultBranch: string | null;
  photo: boolean;
}) {
  return (
    <ActionForm action={createTenant}>
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      <TenantFields branches={branches} defaultBranch={defaultBranch} photo={photo} />
      <FormActions>
        <SubmitButton className="btn btn-primary sm:min-w-48">
          {returnTo ? "บันทึกและกลับไปทำสัญญา" : "บันทึกผู้เช่า"}
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

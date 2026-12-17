"use client";

import { Card, CardHeader, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { NewPasswordFields } from "@/components/ui/password-fields";
import { changePassword, updateDisplayName } from "./actions";

export function NameForm({ name }: { name: string }) {
  return (
    <Card>
      <CardHeader title="ชื่อที่แสดง" />
      <div className="p-4 sm:p-5">
        <ActionForm action={updateDisplayName} resetOnSuccess={false}>
          <Field label="ชื่อ">
            <input name="display_name" required maxLength={60} defaultValue={name} className="input" />
          </Field>
          <SubmitButton>บันทึก</SubmitButton>
        </ActionForm>
      </div>
    </Card>
  );
}

export function PasswordForm() {
  return (
    <Card>
      <CardHeader title="เปลี่ยนรหัสผ่าน" />
      <div className="p-4 sm:p-5">
        <ActionForm action={changePassword}>
          <NewPasswordFields />
          <SubmitButton>เปลี่ยนรหัสผ่าน</SubmitButton>
        </ActionForm>
      </div>
    </Card>
  );
}

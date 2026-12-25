"use client";

import { useState } from "react";
import { AuthShell, AuthSwitch } from "@/components/auth-shell";
import { PhonePreview } from "./phone-preview";
import { SignupForm } from "./signup-form";

/** หน้าสมัคร: ชื่อที่พิมพ์ในฟอร์มขึ้นบนจอมือถือในภาพด้วย */
export function SignupScreen() {
  const [name, setName] = useState("");
  return (
    <AuthShell
      tone="lilac"
      flip
      title={
        <>
          <span className="inline-block">ทุกอย่างที่ปล่อยเช่า</span> <span className="inline-block">ดูได้ในจอเดียว</span>
        </>
      }
      art={<PhonePreview name={name} />}
    >
      <SignupForm name={name} onName={setName} />
      <AuthSwitch text="มีบัญชีอยู่แล้ว?" href="/login">
        เข้าสู่ระบบ
      </AuthSwitch>
    </AuthShell>
  );
}

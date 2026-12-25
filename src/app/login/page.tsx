import { UserRoundPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AuthShell, AuthSwitch } from "@/components/auth-shell";
import { GateScene } from "@/components/gate-scene";
import { SIGNUP_OPEN } from "@/lib/features";
import { GoogleButton } from "../enter/google-button";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  return (
    <>
      {sp.link === "expired" && (
        <p className="mb-5 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
          ลิงก์ในอีเมลหมดอายุหรือใช้ไปแล้ว ลองเข้าสู่ระบบด้วยอีเมลและรหัสผ่านได้เลย
          {SIGNUP_OPEN && (
            <>
              {" "}
              ถ้าระบบบอกว่ายังไม่ได้ยืนยันอีเมล{" "}
              <Link href="/signup/resend" className="font-semibold underline">
                ส่งลิงก์ใหม่
              </Link>
            </>
          )}
        </p>
      )}
      {sp.inactive === "1" && (
        <p className="mb-5 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
          ออกจากระบบแล้ว เพราะบัญชีนี้ถูกปิดการใช้งานหรือไม่มีสิทธิ์เข้าใช้ระบบแล้ว กรุณาติดต่อเจ้าของกิจการ
        </p>
      )}
      <LoginForm next={next} />
      {SIGNUP_OPEN && <GoogleButton next={next} className="mt-3" />}
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="ยินดีต้อนรับกลับ" art={<GateScene />}>
      {/* มือถือ: หัวข้อที่เห็นคือ "ยินดีต้อนรับกลับ" บนภาพ (ปุ่มบอกอยู่แล้วว่าเข้าสู่ระบบ) */}
      <h1 className="mb-6 text-3xl font-bold tracking-tight max-lg:sr-only">เข้าสู่ระบบ</h1>
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>

      {SIGNUP_OPEN ? (
        <AuthSwitch text="ยังไม่มีบัญชี?" href="/signup">
          สมัครฟรี
        </AuthSwitch>
      ) : (
        <div className="mt-6 rounded-2xl bg-canvas text-sm ring-1 ring-line">
          <Help icon={<UserRoundPlus className="size-4" />} title="ยังไม่มีบัญชี?">
            ตอนนี้ Kepz เปิดให้ใช้เฉพาะบัญชีที่<span className="whitespace-nowrap">ผู้ดูแลระบบ</span>สร้างให้
            (1 กิจการ ใช้ 1 บัญชี)
          </Help>
        </div>
      )}
    </AuthShell>
  );
}

function Help({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-3.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-white text-ink ring-1 ring-line">{icon}</span>
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5 leading-relaxed text-muted">{children}</p>
      </div>
    </div>
  );
}

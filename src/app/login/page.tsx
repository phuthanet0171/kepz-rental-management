import { KeyRound, UserRoundPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AuthShell } from "@/components/auth-shell";
import { SIGNUP_OPEN } from "@/lib/features";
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
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell
      mobile={
        <>
          <p className="hand text-lg leading-snug">ยินดีต้อนรับกลับมา</p>
          <p className="mt-1 text-[1.4rem] leading-snug font-bold tracking-tight">
            งานเช่าของวันนี้
            <br />
            รออยู่ในแอปแล้ว
          </p>
        </>
      }
      tag={
        <>
          <p className="hand text-2xl">ยินดีต้อนรับกลับมา</p>
          <p className="mt-3 text-[2.5rem] leading-[1.2] font-bold tracking-tight">
            วันนี้มีบิลถึงรอบ
            <br />
            และห้องว่างรออยู่
          </p>
          <p className="mt-4 text-lg leading-relaxed text-ink/70">เข้าระบบแล้วเห็นงานที่ต้องทำวันนี้ที่หน้าแรกทันที</p>
        </>
      }
    >
      <h1 className="text-[1.75rem] font-bold tracking-tight sm:text-3xl">เข้าสู่ระบบ</h1>
      <p className="mt-1.5 text-[15px] text-muted">ใช้อีเมลและรหัสผ่านของบัญชี Kepz</p>

      <div className="mt-7">
        <Suspense>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>

      {SIGNUP_OPEN ? (
        <p className="mt-8 text-center text-[15px] text-muted">
          ยังไม่มีบัญชี?{" "}
          <Link href="/signup" className="-my-2 inline-block py-2 font-semibold text-ink underline decoration-2 underline-offset-4">
            สมัครใช้งาน
          </Link>
        </p>
      ) : (
        <div className="mt-8 divide-y divide-line rounded-2xl bg-canvas text-sm ring-1 ring-line">
          <Help icon={<UserRoundPlus className="size-4" />} title="ยังไม่มีบัญชี?">
            ตอนนี้ Kepz เปิดให้ใช้เฉพาะบัญชีที่<span className="whitespace-nowrap">ผู้ดูแลระบบ</span>สร้างให้
            พนักงานขอบัญชีได้จาก<span className="whitespace-nowrap">เจ้าของกิจการ</span>
          </Help>
          <Help icon={<KeyRound className="size-4" />} title="ลืมรหัสผ่าน?">
            พนักงานให้<span className="whitespace-nowrap">เจ้าของกิจการ</span>ตั้งรหัสใหม่ในหน้า{" "}
            <span className="whitespace-nowrap">&ldquo;ผู้ใช้งาน&rdquo;</span> ส่วนเจ้าของกิจการติดต่อ
            <span className="whitespace-nowrap">ผู้ดูแลระบบ</span>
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

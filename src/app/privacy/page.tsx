import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GateBack } from "@/components/gate-back";
import { PRIVACY_SECTIONS, PrivacyContent } from "@/components/privacy-content";
import { START_HREF } from "@/lib/features";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "นโยบายความเป็นส่วนตัว" };

/** นโยบายความเป็นส่วนตัว (เปิดได้โดยไม่ต้องเข้าสู่ระบบ) · มือถือ: สารบัญพับได้ · คอม: สารบัญติดข้าง */
export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-white">
      <header className="bg-brand">
        <div className="mx-auto max-w-5xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-10 sm:px-8 sm:pb-14">
          <nav className="flex items-center justify-between gap-3">
            <GateBack href="/welcome" previous />
            <Link href="/welcome" className="text-2xl font-bold tracking-tight" aria-label="Kepz หน้าแรก">
              kepz<span className="text-white">.</span>
            </Link>
          </nav>
          <h1 className="mt-10 text-[2rem] leading-tight font-bold tracking-tight sm:mt-14 sm:text-5xl">นโยบายความเป็นส่วนตัว</h1>
          <p className="mt-3 max-w-xl text-base text-ink/75 sm:text-lg">เราเก็บข้อมูลอะไร ใช้ทำอะไร และคุณจัดการข้อมูลของคุณได้อย่างไร</p>
          <p className="mt-4 text-sm text-ink/75">มีผลตั้งแต่ {LEGAL.effective}</p>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 pt-8 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-8 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14 lg:pt-14">
        {/* สารบัญ: มือถือพับได้ · คอมติดข้างขณะเลื่อน */}
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <details className="group mb-6 rounded-2xl border border-line lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold [&::-webkit-details-marker]:hidden">
              ไปที่หัวข้อ
              <ChevronDown className="size-5 text-muted transition group-open:rotate-180" />
            </summary>
            <Toc className="border-t border-line p-2" />
          </details>
          <nav aria-label="หัวข้อ" className="hidden lg:block">
            <Toc />
          </nav>
        </aside>

        <main className="max-w-2xl min-w-0">
          <PrivacyContent />
          <div className="mt-14 border-t border-line pt-6">
            <Link href={START_HREF} className="btn h-12 w-full bg-brand px-6 text-base text-ink hover:bg-brand/90 sm:w-auto">
              เข้าใช้งาน Kepz
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}

function Toc({ className }: { className?: string }) {
  return (
    <ol className={className}>
      {PRIVACY_SECTIONS.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-ink-2 transition hover:bg-canvas hover:text-ink lg:min-h-9">
            <span className="tabular w-5 shrink-0 text-muted">{i + 1}.</span>
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

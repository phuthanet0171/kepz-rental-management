import { ArrowLeft, ChevronDown, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PRIVACY_SECTIONS, PrivacyContent } from "@/components/privacy-content";
import { START_HREF } from "@/lib/features";
import { LEGAL } from "@/lib/legal";
import { sriracha } from "@/lib/hand-font";

export const metadata: Metadata = { title: "นโยบายความเป็นส่วนตัว" };

/** นโยบายความเป็นส่วนตัว (เปิดได้โดยไม่ต้องเข้าสู่ระบบ) · มือถือ: สารบัญพับได้ · คอม: สารบัญติดข้าง */
export default function PrivacyPage() {
  return (
    <div className={`${sriracha.variable} min-h-dvh bg-white`}>
      <header className="relative overflow-hidden bg-brand">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_-10%,rgb(255_255_255/0.55),transparent_55%)]" />
        <div className="relative mx-auto max-w-5xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-14 sm:px-8 sm:pb-16">
          <nav className="flex items-center justify-between gap-3">
            <Link href="/welcome" className="text-2xl font-bold tracking-tight" aria-label="Kepz หน้าแรก">
              kepz<span className="text-white">.</span>
            </Link>
            <Link
              href="/welcome"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ink/[0.07] px-3.5 text-sm font-semibold text-ink/75 transition hover:bg-ink hover:text-brand"
            >
              <ArrowLeft className="size-4" /> หน้าแรก
            </Link>
          </nav>
          <div className="intro mt-10 max-w-2xl sm:mt-14">
            <span className="grid size-12 place-items-center rounded-2xl bg-ink text-brand shadow-lg">
              <ShieldCheck className="size-6" />
            </span>
            <p className="hand mt-5 text-lg text-ink/60">ข้อมูลของคุณ ปลอดภัยกับเรา</p>
            <h1 className="mt-1 text-[2rem] leading-tight font-bold tracking-tight sm:text-5xl">นโยบายความเป็นส่วนตัว</h1>
            <p className="mt-3 text-[15px] text-ink/70">
              {LEGAL.operator} · มีผลตั้งแต่ {LEGAL.effective} · ตามพ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA)
            </p>
          </div>
        </div>
      </header>

      <div className="relative z-10 -mt-6 rounded-t-[2rem] bg-white">
        <div className="mx-auto max-w-5xl px-5 pt-8 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:pt-12">
          {/* สารบัญ: มือถือพับได้ · คอมติดข้างขณะเลื่อน */}
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <details className="group mb-6 rounded-2xl border border-line lg:hidden">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold [&::-webkit-details-marker]:hidden">
                สารบัญ
                <ChevronDown className="size-5 text-muted transition group-open:rotate-180" />
              </summary>
              <Toc className="border-t border-line p-2" />
            </details>
            <div className="hidden lg:block">
              <p className="mb-2 px-3 text-xs font-semibold tracking-wide text-muted">สารบัญ</p>
              <Toc />
            </div>
          </aside>

          <main className="min-w-0">
            <PrivacyContent />
            <div className="mt-12 flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <p className="text-[15px] text-white/75">พร้อมเริ่มจัดการการเช่าแบบเป็นระบบแล้วใช่ไหม</p>
              <Link href={START_HREF} className="btn h-12 shrink-0 bg-brand px-6 text-base text-ink hover:bg-brand/90">
                สมัครใช้งาน
              </Link>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

function Toc({ className }: { className?: string }) {
  return (
    <ol className={className}>
      {PRIVACY_SECTIONS.map((s, i) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm text-ink-2 transition hover:bg-canvas hover:text-ink"
          >
            <span className="tabular w-5 text-right text-xs text-muted">{i + 1}</span>
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

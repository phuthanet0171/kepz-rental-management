import { ArrowRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { buildNav } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { GuideDevice } from "./device";
import { ScreenMap } from "./screen-map";
import { guideFaq, guideTasks, type Task } from "./tasks";

export const metadata: Metadata = { title: "วิธีใช้งาน" };

/** วิธีใช้งาน: เลือกจอที่ใช้ → รู้จักปุ่มบนจอ → เลือกเรื่องที่อยากทำ แล้วทำตามทีละขั้น */
export default async function GuidePage() {
  const ctx = await getNavContext();
  const groups = guideTasks(ctx);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="วิธีใช้งาน" subtitle="เลือกเรื่องที่อยากทำ แล้วทำตามทีละขั้น" />
      <GuideDevice>
        <section aria-labelledby="guide-screen" className="card p-4 sm:p-6">
          <h2 id="guide-screen" className="mb-4 text-lg font-bold">
            รู้จักหน้าจอก่อน
          </h2>
          <ScreenMap nav={buildNav(ctx)} multi={Boolean(ctx.multi)} />
        </section>

        <nav aria-label="หมวดเรื่อง" className="mt-8">
          <h2 className="text-lg font-bold">อยากทำอะไร</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {groups.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold transition hover:border-ink/40">
                  {g.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {groups.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="mt-8 scroll-mt-20 lg:scroll-mt-6">
            <h3 id={`${g.id}-title`} className="px-1 text-base font-bold">
              {g.title}
            </h3>
            <p className="mb-2.5 px-1 text-sm text-muted">{g.desc}</p>
            <div className="card divide-y divide-line overflow-hidden">
              {g.tasks.map((t) => (
                <TaskRow key={t.title} task={t} />
              ))}
            </div>
          </section>
        ))}

        <section id="faq" aria-labelledby="faq-title" className="mt-8">
          <h2 id="faq-title" className="mb-2.5 px-1 text-lg font-bold">
            ติดปัญหา
          </h2>
          <div className="card divide-y divide-line overflow-hidden">
            {guideFaq(ctx).map(({ q, a }) => (
              <details key={q} className="group">
                <Summary title={q} />
                <div className="px-4 pb-4 text-[15px] leading-relaxed text-ink-2 sm:px-5">{a}</div>
              </details>
            ))}
          </div>
        </section>
      </GuideDevice>
    </div>
  );
}

function Summary({ title, desc }: { title: string; desc?: string }) {
  return (
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition select-none hover:bg-canvas/70 sm:px-5 [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {desc && <span className="block text-sm text-muted">{desc}</span>}
      </span>
      <ChevronDown className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
    </summary>
  );
}

function TaskRow({ task: t }: { task: Task }) {
  return (
    <details name="guide-task" className="group">
      <Summary title={t.title} desc={t.when} />
      <div className="px-4 pt-1.5 pb-5 sm:px-5">
        <ol className="space-y-3.5">
          {t.steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="tabular mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-bold text-white">{i + 1}</span>
              <div className="min-w-0 text-[15px] leading-7">{s}</div>
            </li>
          ))}
        </ol>
        {t.tip && <p className="mt-4 rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-2">{t.tip}</p>}
        {t.href && (
          <Link href={t.href} className="btn btn-primary mt-4 min-h-11 w-full sm:w-auto">
            {t.cta} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </details>
  );
}

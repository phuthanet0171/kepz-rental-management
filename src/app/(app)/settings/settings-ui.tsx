import clsx from "clsx";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { sceneBg, SettingsScene, type SceneKey } from "./settings-scene";

/** สีไอคอนของกลุ่มในรายการตั้งค่า */
export type Tone = "blue" | "green" | "violet" | "amber";
export const TONE: Record<Tone, string> = {
  blue: "bg-sky-100 text-sky-700",
  green: "bg-emerald-100 text-emerald-700",
  violet: "bg-violet-100 text-violet-700",
  amber: "bg-amber-100 text-amber-700",
};

/** หัวของหัวข้อที่กำลังแก้: ย้อนกลับ (จอที่เห็นทีละหน้า) + ป้ายสีมีภาพขยับ */
export function SettingsHero({ scene, title, titleAs: Title = "h1" }: { scene: SceneKey; title: string; titleAs?: "h1" | "h2" }) {
  return (
    <header className="mb-3">
      <Link
        href="/settings"
        className="-mt-2.5 -ml-2 mb-0.5 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm text-ink-2 transition hover:text-ink xl:hidden"
      >
        <ChevronLeft className="size-4" /> ตั้งค่า
      </Link>
      <div
        className="flex h-[88px] items-center gap-1 overflow-hidden rounded-card border-[2.4px] border-ink pr-4 sm:gap-4"
        style={{ background: sceneBg(scene) }}
      >
        <SettingsScene name={scene} className="h-full w-[136px] shrink-0" />
        <Title className="text-xl leading-tight font-bold tracking-tight sm:text-2xl">{title}</Title>
      </div>
    </header>
  );
}

/** กล่องขาว 1 เรื่อง · title = ชื่อเรื่องตัวหนา */
export function Panel({ title, note, children, className }: { title?: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("card p-4 sm:p-5", className)}>
      {title && <h3 className="font-bold">{title}</h3>}
      {note && <p className="mt-0.5 text-[13px] text-muted">{note}</p>}
      <div className={title || note ? "mt-3" : undefined}>{children}</div>
    </section>
  );
}

import { ChevronLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** สีประจำกลุ่มตั้งค่า (สีอ่อน อ่านง่าย แยกกลุ่มได้ด้วยตา) */
export type Tone = "blue" | "green" | "violet" | "amber";
export const TONE: Record<Tone, { tile: string; edge: string }> = {
  blue: { tile: "bg-sky-100 text-sky-700", edge: "border-l-sky-400" },
  green: { tile: "bg-emerald-100 text-emerald-700", edge: "border-l-emerald-400" },
  violet: { tile: "bg-violet-100 text-violet-700", edge: "border-l-violet-400" },
  amber: { tile: "bg-amber-100 text-amber-700", edge: "border-l-amber-400" },
};

/** หัวหน้าตั้งค่าแต่ละหัวข้อ: ย้อนกลับ · ไอคอนสีของกลุ่ม · ชื่อ · บอกสั้นๆ ว่าตั้งแล้วใช้ตรงไหน */
export function SettingsHero({
  icon: Icon,
  title,
  description,
  back,
  tone = "blue",
  group,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  back?: { href: string; label: string };
  tone?: Tone;
  /** ชื่อกลุ่ม (เช่น การเก็บเงิน) แสดงเหนือชื่อหัวข้อ */
  group?: string;
}) {
  return (
    <header className="mb-5">
      {back && (
        <Link
          href={back.href}
          className="-mt-2.5 -ml-2 mb-1 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm text-muted transition hover:text-ink"
        >
          <ChevronLeft className="size-4" /> {back.label}
        </Link>
      )}
      <div className="flex items-start gap-3.5">
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${TONE[tone].tile}`}>
          <Icon className="size-6" />
        </span>
        <div className="min-w-0">
          {group && <p className="text-xs font-medium text-muted">{group}</p>}
          <h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
      </div>
    </header>
  );
}

/** กล่องฟอร์มตั้งค่า: หัวมีไอคอนเหลือง-ดำ ชัดว่ากำลังตั้งค่าอะไร */
export function SettingsSection({
  icon: Icon,
  title,
  description,
  bare,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** ไม่แสดงหัวกล่อง (เมื่อหัวหน้าบอกหัวข้อไว้แล้ว ไม่ให้ซ้ำ) */
  bare?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="card overflow-hidden">
      {!bare && (
        <div className="flex items-start gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas text-ink-2">
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 className="font-bold">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-ink-2">{description}</p>}
          </div>
        </div>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** แถบปุ่มบันทึกท้ายกล่อง (อยู่ในฟอร์ม) */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/70 px-4 py-3 sm:-mx-5 sm:-mb-5 sm:px-5">
      {children}
    </div>
  );
}

export const SAVE_CLASS = "btn btn-brand w-full sm:w-auto sm:min-w-40";

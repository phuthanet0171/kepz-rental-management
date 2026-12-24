"use client";

import clsx from "clsx";
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { type Draft, draftFlows, totalCount, unitWord } from "@/lib/onboarding";
import { RentalStreet } from "./rental-street";
import { StepToon, type StepToonName } from "@/components/toons";

type Step = { href: string; icon: StepToonName; title: string; desc: string };

/** สิ่งที่ควรทำต่อ ตามสิ่งที่กิจการปล่อยเช่า (กดไปทำได้เลย) */
function nextSteps(flows: ReturnType<typeof draftFlows>): Step[] {
  const book: Step = {
    href: "/bookings/new",
    icon: "book",
    title: "รับจองครั้งแรก",
    desc: "เลือกของ วันรับ-คืน และผู้เช่า",
  };
  const calendar: Step = {
    href: "/bookings?view=calendar",
    icon: "calendar",
    title: "ดูตารางว่าง",
    desc: "ของแต่ละชิ้นว่างวันไหน",
  };
  const tenant: Step = {
    href: "/tenants/new",
    icon: "tenant",
    title: "เพิ่มผู้เช่าคนแรก",
    desc: "ชื่อ เบอร์โทร และรูปบัตร",
  };
  const contract: Step = {
    href: "/contracts/new",
    icon: "contract",
    title: "ทำสัญญาเช่า",
    desc: "เลือกห้องว่าง ใส่วันเริ่ม",
  };
  const bill: Step = {
    href: "/invoices?tab=due",
    icon: "bill",
    title: "ออกบิลแรก",
    desc: "ถึงรอบแล้วกดออกได้เลย",
  };
  const daily: Step = {
    href: "/daily",
    icon: "daily",
    title: "เก็บค่าที่รายวัน",
    desc: "เลือกแผง ใส่ชื่อคนเช่า รับเงิน ได้ใบเสร็จ",
  };
  const { month, daily: hasDaily, booking } = flows;
  // มีแบบเดียว: ทำตามขั้นของแบบนั้น · มีหลายแบบ: เริ่มอย่างละหนึ่ง (ไม่เกิน 3)
  if (!month && !booking) return [daily];
  if (!month && !hasDaily) return [book, calendar];
  if (!booking && !hasDaily) return [tenant, contract, bill];
  return [...(hasDaily ? [daily] : []), ...(booking ? [book] : []), ...(month ? [contract, bill] : [])].slice(0, 3);
}

/** ตั้งค่าเสร็จ: สรุป + บอกสิ่งที่ต้องทำต่อไปตามลำดับ */
export function Done({ draft, branchId, note }: { draft: Draft; branchId?: string; note?: string }) {
  const total = draft.groups.reduce((a, g) => a + totalCount(g, draft), 0);
  const flows = draftFlows(draft);
  // เลือก "จัดผังเอง" ในขั้นผังสถานที่: จัดผังเป็นอย่างแรก (ระบบไม่จัดให้อัตโนมัติ)
  const plan: Step[] =
    draft.floorPlan === "plan"
      ? [
          {
            href: branchId ? `/branches/${branchId}/floor-plan` : "/branches",
            icon: "plan",
            title: "จัดผังสถานที่",
            desc: (draft.branches ?? []).length > 0 ? `เริ่มที่${draft.branch.name} · สาขาอื่นจัดได้ในหน้าสาขา` : `ลาก${unitWord(draft)}ไปวางตามตำแหน่งจริง`,
          },
        ]
      : [];
  const steps = [...plan, ...nextSteps(flows)].slice(0, 3);
  return (
    <main className="flex min-h-dvh flex-col bg-[#c9ecff] text-ink">
      <header className="relative z-10 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] text-center sm:pt-10">
        <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight text-balance break-words sm:text-4xl">
          {draft.business.name} <span className="whitespace-nowrap">พร้อมใช้งาน</span>
        </h1>
        <p className="mt-1 text-base text-ink-2 sm:text-lg">
          {total} {unitWord(draft)}พร้อมปล่อยเช่า
        </p>
      </header>

      <RentalStreet name={draft.business.name} categories={draft.groups.map((g) => g.category)} />

      <div className="flex-1 border-t-4 border-ink bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pt-7 sm:pb-10">
        <div className="mx-auto max-w-5xl">
          {/* บันทึกได้ไม่ครบ (เช่น ฐานข้อมูลยังไม่ได้อัปเดต): บอกว่าต้องตั้งอะไรต่อ */}
          {note && (
            <p role="status" className="mb-4 rounded-2xl bg-warn-soft px-4 py-3 text-[15px] leading-relaxed font-medium">
              {note}
            </p>
          )}

          <ol className="overflow-hidden rounded-[20px] border-[3px] border-ink md:flex">
            {steps.map(({ href, icon, title, desc }, i) => (
              <li key={title} className="border-line not-first:border-t-2 md:flex-1 md:not-first:border-t-0 md:not-first:border-l-2">
                <Link
                  href={href}
                  className={clsx(
                    "flex h-full min-h-[62px] items-center gap-3 px-3.5 py-2 transition-colors hover:bg-brand-soft focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-ink md:min-h-20 md:px-5",
                    i === 0 && "bg-brand-soft",
                  )}
                >
                  <span className="toon-nod size-11 shrink-0 md:size-13" style={{ "--i": i } as CSSProperties}>
                    <StepToon name={icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-snug font-semibold">{title}</span>
                    <span className="block text-sm text-muted">{desc}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ol>

          <div className="mt-4 flex flex-col items-center gap-1 sm:mt-6 sm:flex-row sm:justify-center sm:gap-4">
            <Link href="/" className="ink-cta w-full sm:w-auto">
              <span>ไปหน้าภาพรวม</span>
              <span aria-hidden className="ink-cta-mark">
                <ArrowRight className="ink-cta-arrow" strokeWidth={2.5} />
                <ArrowRight className="ink-cta-arrow" strokeWidth={2.5} />
              </span>
            </Link>
            {/* บันทึกเข้าระบบแล้ว: แก้ต่อในหน้าตั้งค่า (กลับไปขั้นตั้งค่าเดิมจะบันทึกซ้ำไม่ได้) */}
            <Link href="/settings" className="btn btn-ghost h-12 text-base">
              แก้ข้อมูลในหน้าตั้งค่า
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

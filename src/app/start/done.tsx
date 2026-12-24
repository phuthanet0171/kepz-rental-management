"use client";

import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  FileSignature,
  LayoutGrid,
  ReceiptText,
  Store,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { type Draft, draftFlows, totalCount, unitWord } from "@/lib/onboarding";
import { BusinessTag } from "./preview";

/** สิ่งที่ควรทำต่อ ตามสิ่งที่กิจการปล่อยเช่า (กดไปทำได้เลย) */
function nextSteps(flows: ReturnType<typeof draftFlows>) {
  const book = {
    href: "/bookings/new",
    icon: CalendarPlus,
    title: "รับจองครั้งแรก",
    desc: "เลือกของ วันรับ-คืน และผู้เช่า",
  };
  const calendar = {
    href: "/bookings?view=calendar",
    icon: CalendarDays,
    title: "ดูตารางว่าง",
    desc: "ของแต่ละชิ้นว่างวันไหน",
  };
  const tenant = {
    href: "/tenants/new",
    icon: UserPlus,
    title: "เพิ่มผู้เช่าคนแรก",
    desc: "ชื่อ เบอร์โทร และรูปบัตร",
  };
  const contract = {
    href: "/contracts/new",
    icon: FileSignature,
    title: "ทำสัญญาเช่า",
    desc: "เลือกห้องว่าง ใส่วันเริ่ม",
  };
  const bill = {
    href: "/invoices?tab=due",
    icon: ReceiptText,
    title: "ออกบิลแรก",
    desc: "ถึงรอบแล้วกดออกได้เลย",
  };
  const daily = {
    href: "/daily",
    icon: Store,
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
  const plan =
    draft.floorPlan === "plan"
      ? [
          {
            href: branchId ? `/branches/${branchId}/floor-plan` : "/branches",
            icon: LayoutGrid,
            title: "จัดผังสถานที่",
            desc: (draft.branches ?? []).length > 0 ? `เริ่มที่${draft.branch.name} · สาขาอื่นจัดได้ในหน้าสาขา` : `ลาก${unitWord(draft)}ไปวางตามตำแหน่งจริง`,
          },
        ]
      : [];
  const steps = [...plan, ...nextSteps(flows)].slice(0, 3);
  return (
    <div className="min-h-dvh bg-brand">
      <div className="mx-auto grid max-w-5xl items-center gap-12 px-5 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="step-in">
          <p className="hand text-2xl text-ink/70">เรียบร้อย!</p>
          <h1 className="mt-2 text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
            {draft.business.name} <span className="whitespace-nowrap">พร้อมใช้งาน</span>
          </h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-ink/75">
            ใส่รายการเช่า {total} {unitWord(draft)}
            {flows.month || flows.booking ? " และเตรียมสัญญาไว้ให้แล้ว" : " พร้อมเก็บค่าเช่าแล้ว"}{" "}
            {steps.length <= 2 ? "เริ่มจากตรงนี้ได้เลย" : `เริ่มจาก ${steps.length} อย่างนี้ได้เลย`}
          </p>

          {/* บันทึกได้ไม่ครบ (เช่น ฐานข้อมูลยังไม่ได้อัปเดต): บอกว่าต้องตั้งอะไรต่อ */}
          {note && (
            <p role="status" className="mt-5 max-w-lg rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed font-medium">
              {note}
            </p>
          )}

          <ol className="mt-8 space-y-3">
            {steps.map(({ href, icon: Icon, title, desc }, i) => (
              <li key={title}>
                <Link
                  href={href}
                  className="flex items-center gap-4 rounded-2xl border-2 border-ink bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_var(--color-ink)]"
                >
                  <span className="tabular grid size-10 shrink-0 place-items-center rounded-full bg-ink text-lg font-bold text-brand">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold">{title}</span>
                    <span className="block text-sm text-muted">{desc}</span>
                  </span>
                  <Icon className="size-6 shrink-0 text-ink-2" />
                </Link>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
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
        <div className="hidden lg:block">
          <BusinessTag draft={draft} />
        </div>
      </div>
    </div>
  );
}

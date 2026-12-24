"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArtIcon } from "@/components/art-icon";
import { Sheet } from "@/components/ui/client";
import { flowsOf, words, type Flows, type RentalMode } from "@/lib/nav";

/** งานที่ทำบ่อย ตามสิ่งที่กิจการปล่อยเช่า · มีคำอธิบายสั้นๆ ว่าใช้ตอนไหน (ผู้ใช้ใหม่ไม่ต้องเดา) */
function actionsFor(mode: RentalMode, flows?: Flows) {
  const f = flowsOf({ mode, flows });
  const daily = { href: "/daily", label: "เก็บค่าที่รายวัน", desc: "เลือกแผง ใส่ชื่อคนเช่า รับเงิน ได้ใบเสร็จ", icon: "stall" as const, tint: "#ffd9d3" };
  const book = { href: "/bookings/new", label: "เช่าของรายวัน (จองใหม่)", desc: "จองไว้ แล้วส่งของ รับคืน", icon: "book" as const, tint: "#ffe3c9" };
  const contract = {
    href: "/contracts/new",
    label: f.daily || f.booking ? "เช่ารายเดือน (ทำสัญญา)" : "ทำสัญญาเช่า",
    desc: "ผู้เช่าเข้าอยู่ ระบบออกบิลให้ทุกรอบ",
    icon: "contract" as const, tint: "#e5dafd",
  };
  // ใบเสนอราคาค่าเช่ารายเดือน (ของรายวันใช้การจองแทน)
  const quote = { href: "/quotations", label: "ออกใบเสนอราคา", desc: "เสนอราคาค่าเช่าให้คนที่สนใจ ก่อนทำสัญญา", icon: "quote" as const, tint: "#ffd9e2" };
  const bill = { href: "/invoices?tab=due", label: "ออกใบวางบิล", desc: "บิลของสัญญาที่ถึงรอบแล้ว", icon: "bill" as const, tint: "#fff0b8" };
  const pay = { href: "/invoices?tab=unpaid", label: "รับเงิน", desc: "บันทึกเงินที่ผู้เช่าจ่ายบิลค้าง", icon: "pay" as const, tint: "#c9f2dc" };
  const person = { href: "/tenants/new", label: `เพิ่ม${words(mode).people}`, desc: "ชื่อ เบอร์โทร เลขบัตร", icon: "person" as const, tint: "#cfeaff" };
  return [
    ...(f.daily ? [daily] : []),
    ...(f.month ? [contract, quote] : []),
    ...(f.booking ? [book] : []),
    ...(f.month ? [bill, pay] : []),
    person,
  ];
}

function ActionList({ mode, flows, close }: { mode: RentalMode; flows?: Flows; close: () => void }) {
  return (
    <ul className="-mx-2 space-y-1">
      {actionsFor(mode, flows).map(({ href, label, desc, icon, tint }) => (
        <li key={href}>
          <Link href={href} onClick={close} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-canvas active:bg-canvas">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ background: tint }}>
              <ArtIcon name={icon} className="size-8" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{label}</span>
              <span className="block text-xs text-muted">{desc}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * แสดงปุ่ม + เฉพาะหน้ารายการหลัก (ภาพรวม การเช่า ผู้เช่า การเงิน)
 * หน้ารายละเอียด/ฟอร์ม/ตั้งค่ามีปุ่มของตัวเองแล้ว ปุ่มลอยจะบังยอดเงินหรือปุ่มอื่นเปล่าๆ
 */
const SHOW = [/^\/$/, /^\/bookings$/, /^\/tenants$/, /^\/invoices$/, /^\/contracts$/, /^\/payments$/];

/** ปุ่ม + ลอยมุมขวาล่างบนมือถือ/แท็บเล็ต สำหรับงานที่ทำบ่อย */
export function QuickActions({ mode, flows }: { mode: RentalMode; flows?: Flows }) {
  const pathname = usePathname();
  const hidden = useHideOnScrollDown();
  if (!SHOW.some((r) => r.test(pathname))) return null;
  return (
    <div
      className={clsx(
        "no-print fixed right-4 z-40 transition-[transform,opacity] duration-200 lg:hidden",
        hidden && "pointer-events-none translate-y-24 opacity-0",
      )}
      style={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom))" }}
    >
      <Sheet
        title="ทำรายการใหม่"
        triggerClassName="grid size-14 place-items-center rounded-full bg-brand text-ink shadow-lg ring-1 ring-ink/10 transition active:scale-95"
        trigger={
          <>
            <Plus className="size-7" strokeWidth={2.5} />
            <span className="sr-only">ทำรายการใหม่</span>
          </>
        }
      >
        {(close) => <ActionList mode={mode} flows={flows} close={close} />}
      </Sheet>
    </div>
  );
}

/**
 * ซ่อนปุ่มลอยตอนเลื่อนหน้าลง (กำลังอ่าน ไม่ให้บังตัวเลข) · เลื่อนขึ้นหรือถึงท้ายหน้าแล้วโผล่กลับ
 */
function useHideOnScrollDown() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 8;
      if (Math.abs(y - last) < 6) return;
      setHidden(y > last && y > 80 && !atEnd);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return hidden;
}

/** ปุ่ม "ทำรายการใหม่" บนสุดของแถบซ้ายบนคอม (งานเดียวกับปุ่มลอยบนมือถือ กดได้จากทุกหน้า) */
export function SidebarQuickActions({ mode, flows }: { mode: RentalMode; flows?: Flows }) {
  return (
    <Sheet
      title="ทำรายการใหม่"
      triggerClassName="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-3 py-2.5 text-sm font-bold text-ink transition hover:brightness-95"
      trigger={
        <>
          <Plus className="size-[18px]" strokeWidth={2.5} /> ทำรายการใหม่
        </>
      }
    >
      {(close) => <ActionList mode={mode} flows={flows} close={close} />}
    </Sheet>
  );
}

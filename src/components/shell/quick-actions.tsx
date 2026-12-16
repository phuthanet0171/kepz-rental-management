"use client";

import { CalendarPlus, FilePlus2, FileSignature, HandCoins, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sheet } from "@/components/ui/client";
import { words, type RentalMode } from "@/lib/nav";

/** งานที่ทำบ่อย ตามสิ่งที่กิจการปล่อยเช่า · มีคำอธิบายสั้นๆ ว่าใช้ตอนไหน (ผู้ใช้ใหม่ไม่ต้องเดา) */
function actionsFor(mode: RentalMode) {
  const book = { href: "/bookings/new", label: "เช่ารายวัน (จองใหม่)", desc: "ปล่อยของ/ห้องเป็นวัน แล้วส่งของ รับคืน", icon: CalendarPlus };
  const contract = {
    href: "/contracts/new",
    label: mode === "both" ? "เช่ารายเดือน (ทำสัญญา)" : "ทำสัญญาเช่า",
    desc: "ผู้เช่าเข้าอยู่ ระบบออกบิลให้ทุกรอบ",
    icon: FileSignature,
  };
  const bill = { href: "/invoices?tab=due", label: "ออกใบวางบิล", desc: "บิลของสัญญาที่ถึงรอบแล้ว", icon: FilePlus2 };
  const pay = { href: "/invoices?tab=unpaid", label: "รับเงิน", desc: "บันทึกเงินที่ผู้เช่าจ่ายบิลค้าง", icon: HandCoins };
  const person = { href: "/tenants/new", label: `เพิ่ม${words(mode).people}`, desc: "ชื่อ เบอร์โทร เลขบัตร", icon: UserPlus };
  return mode === "short" ? [book, person] : mode === "month" ? [contract, bill, pay, person] : [contract, book, bill, pay, person];
}

function ActionList({ mode, close }: { mode: RentalMode; close: () => void }) {
  return (
    <ul className="-mx-2 space-y-1">
      {actionsFor(mode).map(({ href, label, desc, icon: Icon }) => (
        <li key={href}>
          <Link href={href} onClick={close} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-canvas active:bg-canvas">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft">
              <Icon className="size-5" />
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
const SHOW = [/^\/$/, /^\/bookings$/, /^\/tenants$/, /^\/invoices$/, /^\/contracts$/];

/** ปุ่ม + ลอยมุมขวาล่างบนมือถือ/แท็บเล็ต สำหรับงานที่ทำบ่อย */
export function QuickActions({ mode }: { mode: RentalMode }) {
  const pathname = usePathname();
  if (!SHOW.some((r) => r.test(pathname))) return null;
  return (
    <div className="no-print fixed right-4 z-40 lg:hidden" style={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom))" }}>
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
        {(close) => <ActionList mode={mode} close={close} />}
      </Sheet>
    </div>
  );
}

/** ปุ่ม "ทำรายการใหม่" บนสุดของแถบซ้ายบนคอม (งานเดียวกับปุ่มลอยบนมือถือ กดได้จากทุกหน้า) */
export function SidebarQuickActions({ mode }: { mode: RentalMode }) {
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
      {(close) => <ActionList mode={mode} close={close} />}
    </Sheet>
  );
}

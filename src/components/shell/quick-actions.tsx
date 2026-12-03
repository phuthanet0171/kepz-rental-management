"use client";

import { CalendarPlus, FilePlus2, FileSignature, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sheet } from "@/components/ui/client";
import { words, type RentalMode } from "@/lib/nav";

/** งานที่ทำบ่อย ตามสิ่งที่กิจการปล่อยเช่า */
function actionsFor(mode: RentalMode) {
  const book = { href: "/bookings/new", label: "จองใหม่", icon: CalendarPlus };
  const contract = { href: "/contracts/new", label: "ทำสัญญาเช่า", icon: FileSignature };
  const bill = { href: "/invoices?tab=due", label: "ออกใบวางบิล", icon: FilePlus2 };
  const person = { href: "/tenants/new", label: `เพิ่ม${words(mode).people}`, icon: UserPlus };
  return mode === "short" ? [book, person] : mode === "month" ? [contract, bill, person] : [book, contract, bill, person];
}

/** หน้าที่ไม่ต้องแสดงปุ่ม + (กำลังกรอกฟอร์มหรือจัดผังอยู่) */
// /units = ผังห้อง ปุ่มลอยจะบังห้อง (ทำสัญญาได้จากแผงข้อมูลห้องอยู่แล้ว)
const HIDDEN = [/^\/contracts\/new/, /^\/tenants\/new/, /^\/invoices\/new/, /^\/bookings\/new/, /\/floor-plan/, /^\/menu/, /^\/units$/];

/** ปุ่ม + ลอยมุมขวาล่างบนมือถือ/แท็บเล็ต สำหรับงานที่ทำบ่อย */
export function QuickActions({ mode }: { mode: RentalMode }) {
  const pathname = usePathname();
  if (HIDDEN.some((r) => r.test(pathname))) return null;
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
        {(close) => (
          <ul className="-mx-2 space-y-1">
            {actionsFor(mode).map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} onClick={close} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 active:bg-canvas">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-semibold">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  );
}

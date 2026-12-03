import clsx from "clsx";
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import type { RentalMode } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";

type Step = { key: string; title: string; href: string; done: boolean };

/** มีข้อมูลในตารางหรือยัง (notNull = นับเฉพาะแถวที่คอลัมน์นั้นมีค่า) · อ่านไม่ได้ = ถือว่ายัง */
async function has(table: string, notNull?: string) {
  try {
    const supabase = await createClient();
    const base = supabase.from(table).select("*", { count: "exact", head: true });
    const { count, error } = await (notNull ? base.not(notNull, "is", null) : base);
    return !error && (count ?? 0) > 0;
  } catch (e) {
    unstable_rethrow(e);
    return false;
  }
}

/**
 * "เริ่มต้นใช้งาน" บนหน้าภาพรวม (เฉพาะเจ้าของ): งานแรกๆ ที่ทำให้ระบบเริ่มมีประโยชน์ ติ๊กเองจากข้อมูลจริง
 * ทำครบแล้วหายไปเอง · รายการเปลี่ยนตามสิ่งที่กิจการปล่อยเช่า
 */
export async function GettingStarted({ mode }: { mode: RentalMode }) {
  const supabase = await createClient();
  const people = mode === "month" ? "ผู้เช่า" : "ลูกค้า";
  const [customer, booking, handedOut, contract, invoice, payment, settings] = await Promise.all([
    has("tenants"),
    mode === "month" ? Promise.resolve(false) : has("bookings"),
    mode === "month" ? Promise.resolve(false) : has("bookings", "picked_up_at"),
    mode === "short" ? Promise.resolve(false) : has("contracts"),
    mode === "short" ? Promise.resolve(false) : has("invoices"),
    mode === "short" ? Promise.resolve(false) : has("payments"),
    supabase.from("settings").select("bank_account, payment_instructions").maybeSingle(),
  ]);
  const s = settings.data as { bank_account: string | null; payment_instructions: string | null } | null;
  const payInfo = Boolean(s?.bank_account || s?.payment_instructions);

  const pay: Step = { key: "pay", title: "ใส่บัญชีรับเงิน (ขึ้นบนเอกสาร)", href: "/settings?section=documents", done: payInfo };
  const steps: Step[] =
    mode === "short"
      ? [
          { key: "customer", title: `เพิ่ม${people}คนแรก`, href: "/tenants/new", done: customer },
          { key: "booking", title: "รับจองครั้งแรก", href: "/bookings/new", done: booking },
          { key: "out", title: "ส่งของให้ลูกค้าครั้งแรก", href: "/bookings", done: handedOut },
          pay,
        ]
      : mode === "month"
        ? [
            { key: "customer", title: `เพิ่ม${people}คนแรก`, href: "/tenants/new", done: customer },
            { key: "contract", title: "ทำสัญญาเช่าครั้งแรก", href: "/contracts/new", done: contract },
            { key: "invoice", title: "ออกบิลแรก", href: "/invoices?tab=due", done: invoice },
            { key: "payment", title: "บันทึกรับเงินครั้งแรก", href: "/invoices?tab=unpaid", done: payment },
            pay,
          ]
        : [
            { key: "customer", title: `เพิ่ม${people}คนแรก`, href: "/tenants/new", done: customer },
            { key: "booking", title: "รับจองครั้งแรก", href: "/bookings/new", done: booking },
            { key: "contract", title: "ทำสัญญาเช่าครั้งแรก", href: "/contracts/new", done: contract },
            pay,
          ];

  const doneCount = steps.filter((x) => x.done).length;
  if (doneCount === steps.length) return null;
  const nextKey = steps.find((x) => !x.done)?.key;

  return (
    <section className="card mb-4 overflow-hidden" aria-label="เริ่มต้นใช้งาน">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <h2 className="font-semibold">เริ่มต้นใช้งาน</h2>
        <span className="tabular text-sm text-muted">
          {doneCount}/{steps.length}
        </span>
      </div>
      <div className="mx-4 mt-2 h-1.5 overflow-hidden rounded-full bg-line sm:mx-5">
        <div className="h-full rounded-full bg-ink transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-2 divide-y divide-line">
        {steps.map((x) => (
          <li key={x.key}>
            <Link
              href={x.href}
              className={clsx("flex items-center gap-3 px-4 py-3 sm:px-5", x.done ? "text-muted" : "hover:bg-canvas/60 active:bg-canvas")}
            >
              <span
                className={clsx(
                  "grid size-6 shrink-0 place-items-center rounded-full border-2",
                  x.done ? "border-ok bg-ok text-white" : x.key === nextKey ? "border-ink" : "border-line",
                )}
              >
                {x.done && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <span className={clsx("flex-1", x.done ? "line-through" : x.key === nextKey && "font-semibold")}>{x.title}</span>
              {!x.done && <ChevronRight className="size-4 text-muted" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

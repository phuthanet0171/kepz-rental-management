import clsx from "clsx";
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import type { RentalMode } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";

/** desc = ทำไปเพื่ออะไร (โชว์ใต้ขั้นที่ยังไม่ได้ทำ) */
type Step = { key: string; title: string; desc: string; href: string; done: boolean };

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
  const people = "ผู้เช่า";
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

  const pay: Step = {
    key: "pay",
    title: "ใส่บัญชีรับเงิน",
    desc: "เลขบัญชี/พร้อมเพย์ขึ้นบนบิลและใบเสร็จ ผู้เช่าโอนได้เลย",
    href: "/settings?section=payment",
    done: payInfo,
  };
  const customerStep: Step = {
    key: "customer",
    title: `เพิ่ม${people}คนแรก`,
    desc: "ชื่อ เบอร์โทร เลขบัตร · ใช้ซ้ำได้ทุกสัญญาและการจอง",
    href: "/tenants/new",
    done: customer,
  };
  const bookingStep: Step = {
    key: "booking",
    title: "เช่าของรายวันครั้งแรก (จอง)",
    desc: "เลือกของ วันรับ-คืน แล้วรับเงินจอง",
    href: "/bookings/new",
    done: booking,
  };
  const contractStep: Step = {
    key: "contract",
    title: "ทำสัญญาเช่าครั้งแรก",
    desc: "ห้อง/ของ ค่าเช่า เงินประกัน วันเริ่ม · พิมพ์ให้เซ็นได้",
    href: "/contracts/new",
    done: contract,
  };
  const steps: Step[] =
    mode === "short"
      ? [
          customerStep,
          bookingStep,
          { key: "out", title: "ส่งของให้ผู้เช่าครั้งแรก", desc: "ถึงวันรับ กด “ส่งของ” ถ่ายรูปสภาพไว้", href: "/bookings", done: handedOut },
          pay,
        ]
      : mode === "month"
        ? [
            customerStep,
            contractStep,
            { key: "invoice", title: "ออกบิลแรก", desc: "ระบบรวมค่าเช่าและค่าน้ำไฟให้ ส่งผู้เช่าได้เลย", href: "/invoices?tab=due", done: invoice },
            { key: "payment", title: "บันทึกรับเงินครั้งแรก", desc: "ระบบออกใบเสร็จให้", href: "/invoices?tab=unpaid", done: payment },
            pay,
          ]
        : [customerStep, contractStep, bookingStep, pay];

  const doneCount = steps.filter((x) => x.done).length;
  if (doneCount === steps.length) return null;
  const nextKey = steps.find((x) => !x.done)?.key;

  return (
    <section className="card mb-4 overflow-hidden" aria-label="เริ่มต้นใช้งาน">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="font-semibold">เริ่มต้นใช้งาน</h2>
          {/* บอกงานที่เหลือเป็นเวลา ไม่ใช่แค่จำนวนข้อ (ราวข้อละ 2 นาที) */}
          <p className="text-xs text-muted">
            เหลืออีก {steps.length - doneCount} ขั้น · ประมาณ {(steps.length - doneCount) * 2} นาที
          </p>
        </div>
        <span className="flex items-center gap-3 text-sm">
          <Link href="/guide" className="font-medium underline underline-offset-2">
            ดูวิธีใช้งาน
          </Link>
          <span className="tabular text-muted">
            {doneCount}/{steps.length}
          </span>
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
              className={clsx(
                "flex items-center gap-3 px-4 py-3 sm:px-5",
                x.done ? "text-muted" : x.key === nextKey ? "bg-brand-soft/60 hover:bg-brand-soft" : "hover:bg-canvas/60 active:bg-canvas",
              )}
            >
              <span
                className={clsx(
                  "grid size-6 shrink-0 place-items-center rounded-full border-2",
                  x.done ? "border-ok bg-ok text-white" : x.key === nextKey ? "border-ink" : "border-line",
                )}
              >
                {x.done && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={clsx("block", x.done ? "line-through" : x.key === nextKey && "font-semibold")}>{x.title}</span>
                {!x.done && <span className="block text-xs text-muted">{x.desc}</span>}
              </span>
              {x.key === nextKey ? (
                <span className="shrink-0 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-brand">ทำเลย</span>
              ) : (
                !x.done && <ChevronRight className="size-4 text-muted" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

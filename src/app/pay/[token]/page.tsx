import clsx from "clsx";
import { connection } from "next/server";
import { AlertTriangle, CheckCircle2, Clock, Store } from "lucide-react";
import { promptpayIdFrom, promptpayQrSvg } from "@/lib/promptpay";
import { money, thDate, thDateLong, todayTH } from "@/lib/format";
import { loadPublicBill } from "./data";
import { CopyText, PayForm } from "./pay-form";

/**
 * หน้าบิลของผู้เช่า (เปิดจากลิงก์ที่ส่งทาง LINE ไม่ต้องเข้าสู่ระบบ)
 * ดูยอด → สแกนพร้อมเพย์ (ยอดขึ้นเอง) → แนบสลิปแจ้งโอน · เจ้าของกดยืนยันในแอปแล้วถึงนับเป็นรับเงิน
 * ข้อมูลเท่าที่อยู่ในใบวางบิลที่ส่งให้ผู้เช่าอยู่แล้ว (ไม่มีเบอร์/เลขบัตรของผู้เช่า)
 */
export default async function PayPage({ params }: PageProps<"/pay/[token]">) {
  const { token } = await params;
  // อ่านข้อมูลสดทุกครั้ง (ไม่ prerender): ใช้วันที่วันนี้และสถานะบิลล่าสุด
  await connection();
  const bill = await loadPublicBill(token);
  if (!bill) return <Shell><Gone /></Shell>;

  const { inv, items, settings, payTo, notices } = bill;
  const due = Number(inv.outstanding);
  const isVoid = inv.status === "void";
  const open = !isVoid && due > 0;
  const ppId = open ? promptpayIdFrom(payTo) : null;
  const qr = ppId ? await promptpayQrSvg(ppId, due) : null;
  const pending = notices.filter((n) => n.status === "pending");
  const overdueDays = open && inv.is_overdue ? Number(inv.days_overdue) || 0 : 0;

  return (
    <Shell business={settings.business_name}>
      {/* ยอดที่ต้องชำระ */}
      <section className="card overflow-hidden">
        <div className="bg-ink px-5 py-4 text-white">
          <div className="text-xs text-white/60">
            ใบวางบิล {inv.invoice_no} · {inv.unit_code}
          </div>
          <div className="mt-0.5 font-semibold">{inv.tenant_name}</div>
          {isVoid ? (
            <div className="mt-3 text-lg font-bold">บิลนี้ถูกยกเลิกแล้ว</div>
          ) : open ? (
            <>
              <div className="mt-3 text-xs text-white/60">{Number(inv.paid_amount) > 0 ? "ยอดคงค้าง" : "ยอดที่ต้องชำระ"}</div>
              <div className="tabular text-[2rem] leading-tight font-bold text-brand">{money(due)} บาท</div>
              <div className={clsx("mt-1 text-sm", overdueDays ? "text-[#ff8a80]" : "text-white/70")}>
                ครบกำหนด {thDateLong(inv.due_date)}
                {overdueDays > 0 && ` · เกินกำหนด ${overdueDays} วัน`}
              </div>
            </>
          ) : (
            <div className="mt-3 flex items-center gap-2 text-lg font-bold text-brand">
              <CheckCircle2 className="size-6" /> ชำระครบแล้ว ขอบคุณครับ
            </div>
          )}
        </div>
        <ul className="divide-y divide-line px-5 text-sm">
          {items.map((it) => (
            <li key={it.id} className="flex items-start justify-between gap-3 py-2.5">
              <span className="min-w-0 text-ink-2">{it.description}</span>
              <span className="tabular shrink-0 font-medium">{money(it.amount)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 py-2.5 font-semibold">
            <span>รวม</span>
            <span className="tabular">{money(inv.total)}</span>
          </li>
          {Number(inv.paid_amount) > 0 && (
            <li className="flex items-center justify-between gap-3 py-2.5 text-ok">
              <span>ชำระแล้ว</span>
              <span className="tabular">−{money(inv.paid_amount)}</span>
            </li>
          )}
        </ul>
      </section>

      {/* แจ้งโอนที่ส่งไปแล้ว */}
      {pending.length > 0 && open && (
        <div role="status" className="flex items-start gap-3 rounded-card border border-brand/40 bg-brand-soft px-4 py-3 text-sm">
          <Clock className="mt-0.5 size-5 shrink-0" />
          <div>
            <div className="font-semibold">ส่งสลิปแล้ว รอผู้ให้เช่าตรวจ</div>
            <div className="text-muted">
              {pending.map((n) => `${money(n.amount)} บาท (โอน ${thDate(n.paid_on)})`).join(" · ")} · ตรวจแล้วจะได้ใบเสร็จ
            </div>
          </div>
        </div>
      )}

      {open && (payTo || qr) && (
        <section className="card p-5">
          <h2 className="font-bold">1. โอนเงิน</h2>
          {qr && (
            <div className="mt-3 flex flex-col items-center">
              <div
                role="img"
                aria-label={`QR พร้อมเพย์ ยอด ${money(due)} บาท`}
                className="size-56 rounded-xl bg-white p-2 ring-1 ring-line [&_svg]:size-full"
                dangerouslySetInnerHTML={{ __html: qr }}
              />
              <p className="mt-2 text-center text-sm text-muted">
                สแกนด้วยแอปธนาคารไหนก็ได้ ยอด <b className="text-ink">{money(due)} บาท</b> ขึ้นให้เอง
                <br />
                <span className="text-xs">ใช้มือถือเครื่องนี้: แคปหน้าจอ แล้วเลือกรูปในแอปธนาคาร</span>
              </p>
            </div>
          )}
          {payTo && (
            <div className={clsx("rounded-xl bg-canvas px-4 py-3", qr && "mt-4")}>
              <div className="text-xs text-muted">บัญชีรับเงิน</div>
              <div className="mt-0.5 font-semibold whitespace-pre-line">{payTo}</div>
              <CopyText text={payTo} />
            </div>
          )}
        </section>
      )}

      {open && (
        <section className="card p-5">
          <h2 className="font-bold">{payTo || qr ? "2. แจ้งโอน" : "แจ้งโอน"}</h2>
          <p className="mt-0.5 text-sm text-muted">แนบรูปสลิป ผู้ให้เช่าตรวจแล้วจะออกใบเสร็จให้</p>
          <PayForm token={token} due={due} today={todayTH()} />
        </section>
      )}

      {inv.is_overdue && open && (
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-bad">
          <AlertTriangle className="size-3.5" /> บิลนี้เกินกำหนดแล้ว อาจมีค่าปรับตามสัญญา
        </p>
      )}
    </Shell>
  );
}

/** กรอบหน้า: ชื่อกิจการด้านบน กว้างเท่ามือถือแม้เปิดบนคอม */
function Shell({ business, children }: { business?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-ink px-4 py-3 text-white">
        <div className="mx-auto flex max-w-md items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-ink">
            <Store className="size-4" />
          </span>
          <span className="truncate font-semibold">{business ?? "บิลค่าเช่า"}</span>
        </div>
      </header>
      <main className="mx-auto max-w-md space-y-4 px-4 py-5 pb-10">{children}</main>
      <footer className="pb-8 text-center text-xs text-muted">ส่งผ่าน Kepz</footer>
    </div>
  );
}

function Gone() {
  return (
    <section className="card p-6 text-center">
      <AlertTriangle className="mx-auto size-8 text-warn" />
      <h1 className="mt-2 font-bold">เปิดบิลนี้ไม่ได้</h1>
      <p className="mt-1 text-sm text-muted">ลิงก์ไม่ครบหรือหมดอายุ กรุณาขอลิงก์ใหม่จากผู้ให้เช่า</p>
    </section>
  );
}

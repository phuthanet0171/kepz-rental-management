"use client";

import clsx from "clsx";
import { Check, Printer, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PayMethodField } from "@/components/pay-method-field";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { bahtTrim } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import { collectDailyFee, voidDailyFee } from "./actions";

export type StallFee = { id: string; receipt_no: string; payer_name: string; payer_phone: string | null; amount: number; method: string; note: string | null };
export type Stall = { id: string; code: string; typeName: string; price: number; fees: StallFee[] };

const METHOD: Record<string, string> = { transfer: "โอน", cash: "เงินสด", credit_card: "บัตร" };
const baht = (n: number) => `฿${n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * ผังแผงของวันนั้น: แผงว่าง (ยังไม่เก็บ) กดแล้วเก็บเงินได้ทันที · แผงที่เก็บแล้วกดดูใบเสร็จ
 * ขั้นตอนเดียวจบ: ชื่อคนเช่า → ยอด → วิธีรับเงิน → บันทึก → พิมพ์/ส่งใบเสร็จ
 */
export function StallGrid({
  stalls,
  date,
  isToday,
  owner,
  names,
  openId,
}: {
  stalls: Stall[];
  date: string;
  isToday: boolean;
  owner: boolean;
  /** ชื่อคนเช่าที่เคยมา (ให้เลือกเร็ว) */
  names: string[];
  /** แผงที่เปิดหน้าต่างให้ทันที (แตะแผงบนผังแล้วมาที่นี่ ?stall=) */
  openId?: string;
}) {
  return (
    <>
      <datalist id="daily-payers">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <ul className="grid grid-cols-3 gap-2 md:grid-cols-6">
        {stalls.map((s) => {
          const paid = s.fees.length > 0;
          const total = s.fees.reduce((a, f) => a + f.amount, 0);
          return (
            <li key={s.id}>
              <Sheet
                triggerClassName={clsx(
                  "flex h-full min-h-20 w-full min-w-0 flex-col items-start justify-between gap-1 rounded-2xl p-2.5 text-left transition active:scale-[0.97]",
                  paid ? "bg-[#bfe3c4] hover:bg-[#afd9b5]" : "bg-canvas hover:bg-line/70",
                )}
                trigger={
                  <>
                    <span className="flex w-full items-center justify-between gap-1">
                      <span className="min-w-0 truncate text-[17px] font-bold tabular-nums">{s.code}</span>
                      {paid && <Check className="size-4 shrink-0" strokeWidth={3} aria-label="เก็บแล้ว" />}
                    </span>
                    {paid ? (
                      <span className="w-full min-w-0">
                        <span className="block truncate text-[13px]">{s.fees[0].payer_name}</span>
                        <span className="block text-[13px] font-semibold tabular-nums">{bahtTrim(total)}</span>
                      </span>
                    ) : (
                      <span className="text-[13px] tabular-nums">
                        <span className="block text-muted">ว่าง</span>
                        {bahtTrim(s.price)}
                      </span>
                    )}
                  </>
                }
                autoOpen={s.id === openId}
                onClose={
                  s.id === openId
                    ? () => {
                        // ปิดแล้วเอา ?stall ออก รีเฟรชหน้าจะไม่เปิดซ้ำ
                        const url = new URL(window.location.href);
                        url.searchParams.delete("stall");
                        window.history.replaceState(window.history.state, "", url);
                      }
                    : undefined
                }
                title={`แผง ${s.code}`}
                description={`${s.typeName} · ${isToday ? "วันนี้" : thaiDate(date)}`}
              >
                {(close) => (paid ? <PaidView stall={s} date={date} owner={owner} close={close} /> : <CollectForm stall={s} date={date} close={close} />)}
              </Sheet>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function thaiDate(d: string) {
  return new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
}

/** เก็บเงิน: ชื่อ → ยอด → วิธีรับเงิน → บันทึก แล้วแสดงปุ่มพิมพ์ใบเสร็จ */
function CollectForm({ stall, date, close, again = false }: { stall: Stall; date: string; close: () => void; again?: boolean }) {
  const [done, setDone] = useState<ActionState>(null);
  if (done?.id) return <Done id={done.id} message={done.message ?? ""} close={close} />;
  return (
    <ActionForm action={collectDailyFee} onSuccess={setDone}>
      <input type="hidden" name="unit_id" value={stall.id} />
      <input type="hidden" name="fee_date" value={date} />
      {again && <input type="hidden" name="again" value="1" />}
      <Field label="ชื่อคนเช่า" required>
        <input name="payer_name" required maxLength={120} list="daily-payers" autoComplete="off" className="input" placeholder="เช่น ป้าแดง ขายผลไม้" autoFocus />
      </Field>
      <Field label="ค่าเช่า (บาท)" required>
        <input name="amount" type="number" inputMode="decimal" min={0.01} step="0.01" required defaultValue={stall.price || undefined} className="input tabular-nums" />
      </Field>
      <PayMethodField defaultValue="cash" />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">เบอร์โทร / หมายเหตุ (ไม่บังคับ)</summary>
        <div className="mt-3 space-y-3">
          <Field label="เบอร์โทร">
            <input name="payer_phone" type="tel" inputMode="tel" maxLength={30} className="input" />
          </Field>
          <Field label="หมายเหตุ">
            <input name="note" maxLength={500} className="input" placeholder="เช่น ขายช่วงเย็น" />
          </Field>
          {!again && (
            <label className="flex items-center gap-2">
              <input type="checkbox" name="again" value="1" className="size-4" /> เก็บเพิ่มอีกรอบ (แผงนี้เก็บวันนี้ไปแล้ว เช่น ตลาดเช้า/เย็น)
            </label>
          )}
        </div>
      </details>
      <SubmitButton className="btn btn-primary w-full">รับเงิน ออกใบเสร็จ</SubmitButton>
    </ActionForm>
  );
}

function Done({ id, message, close }: { id: string; message: string; close: () => void }) {
  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-ok-soft text-ok">
        <Check className="size-7" />
      </div>
      <div>
        <div className="text-lg font-bold">รับเงินแล้ว</div>
        <div className="text-sm text-muted">{message}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/print/daily/${id}`} className="btn btn-outline">
          <Printer className="size-4" /> ใบเสร็จ
        </Link>
        <button type="button" className="btn btn-primary" onClick={close}>
          เก็บแผงถัดไป
        </button>
      </div>
    </div>
  );
}

/** แผงที่เก็บแล้ว: ดูใบเสร็จ · เจ้าของยกเลิกได้ · เก็บเพิ่มอีกรอบได้ */
function PaidView({ stall, date, owner, close }: { stall: Stall; date: string; owner: boolean; close: () => void }) {
  const [more, setMore] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);
  if (more) return <CollectForm stall={stall} date={date} close={close} again />;
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {stall.fees.map((f) => (
          <li key={f.id} className="space-y-2 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{f.payer_name}</div>
                <div className="text-xs text-muted">
                  {f.receipt_no} · {METHOD[f.method] ?? f.method}
                  {f.payer_phone ? ` · ${f.payer_phone}` : ""}
                </div>
                {f.note && <div className="text-xs text-muted">{f.note}</div>}
              </div>
              <div className="font-bold tabular-nums">{baht(f.amount)}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/print/daily/${f.id}`} className="btn btn-outline btn-sm">
                <ReceiptText className="size-4" /> ใบเสร็จ
              </Link>
              {owner && voiding !== f.id && (
                <button type="button" className="btn btn-ghost btn-sm text-bad" onClick={() => setVoiding(f.id)}>
                  ยกเลิกใบเสร็จ
                </button>
              )}
            </div>
            {voiding === f.id && (
              <ActionForm action={voidDailyFee} onSuccess={close} className="rounded-xl bg-bad-soft/50 p-3">
                <input type="hidden" name="id" value={f.id} />
                <Field label="เหตุผลที่ยกเลิก" required>
                  <input name="reason" required maxLength={300} className="input" placeholder="เช่น บันทึกผิดแผง" />
                </Field>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost flex-1" onClick={() => setVoiding(null)}>
                    ไม่ยกเลิก
                  </button>
                  <SubmitButton className="btn btn-danger flex-1" pendingText="กำลังยกเลิก…">
                    ยืนยันยกเลิก
                  </SubmitButton>
                </div>
              </ActionForm>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-outline w-full" onClick={() => setMore(true)}>
        เก็บเพิ่มอีกรอบ
      </button>
    </div>
  );
}

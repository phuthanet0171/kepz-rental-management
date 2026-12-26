"use client";

import { Check, Copy, ExternalLink, Share2, X } from "lucide-react";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { toast } from "@/components/ui/toast";
import { money, thDate, thDateTime } from "@/lib/format";
import { acceptPaymentNotice, rejectPaymentNotice } from "../actions";

type Notice = { id: string; amount: number; paid_on: string; note: string | null; created_at: string; url: string | null };

/** สลิปที่ผู้เช่าแจ้งโอนมาทางลิงก์บิล: ดูรูป แล้วกดยืนยันรับเงิน (ออกใบเสร็จ) หรือไม่รับ */
export function NoticesPanel({ notices, outstanding }: { notices: Notice[]; outstanding: number }) {
  if (!notices.length) return null;
  return (
    <section className="card order-2 overflow-hidden border-brand/50" aria-label="สลิปรอตรวจ">
      <div className="flex items-center gap-2 bg-brand-soft px-4 py-3 sm:px-5">
        <span className="grid size-7 place-items-center rounded-full bg-brand text-sm font-bold">{notices.length}</span>
        <div className="min-w-0">
          <div className="font-semibold">ผู้เช่าแจ้งโอนมา รอคุณตรวจ</div>
          <div className="text-xs text-muted">เทียบยอดกับแอปธนาคารก่อน · ยืนยันแล้วระบบบันทึกรับเงินและออกใบเสร็จให้</div>
        </div>
      </div>
      <ul className="divide-y divide-line">
        {notices.map((n) => {
          const over = Number(n.amount) > outstanding;
          return (
            <li key={n.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
              {n.url ? (
                <a href={n.url} target="_blank" rel="noreferrer" className="group relative block shrink-0 self-start overflow-hidden rounded-xl border border-line bg-canvas">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก storage */}
                  <img src={n.url} alt={`สลิป ${money(n.amount)} บาท`} className="h-32 w-24 object-cover sm:h-44 sm:w-32" />
                  <span className="absolute right-1.5 bottom-1.5 grid size-7 place-items-center rounded-full bg-ink/75 text-white">
                    <ExternalLink className="size-3.5" />
                  </span>
                </a>
              ) : (
                <div className="grid h-32 w-24 shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted sm:h-44 sm:w-32">ไม่มีรูป</div>
              )}
              <div className="min-w-0">
                <div className="tabular text-2xl font-bold">{money(n.amount)} บาท</div>
                <div className="text-sm text-ink-2">โอนวันที่ {thDate(n.paid_on)}</div>
                <div className="text-xs text-muted">ส่งเมื่อ {thDateTime(n.created_at)}</div>
                {n.note && <div className="mt-1.5 rounded-lg bg-canvas px-3 py-2 text-sm">“{n.note}”</div>}
                {over && <div className="mt-1.5 text-sm text-bad">ยอดมากกว่ายอดค้างตอนนี้ ({money(outstanding)}) ยืนยันไม่ได้</div>}
              </div>
              <div className="col-span-2 flex gap-2 max-sm:*:flex-auto">
                {!over && (
                  <ActionForm action={acceptPaymentNotice} className="space-y-2" onSuccess={() => toast("รับเงินแล้ว · กดปุ่ม “ใบเสร็จ” เมื่อต้องการเปิด", { tone: "ok" })}>
                    <input type="hidden" name="id" value={n.id} />
                    <SubmitButton className="btn btn-brand w-full px-3 whitespace-nowrap" pendingText="กำลังบันทึก…">
                      <Check className="size-4" /> ยืนยันรับเงิน
                    </SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={rejectPaymentNotice} className="space-y-2">
                  <input type="hidden" name="id" value={n.id} />
                  <SubmitButton className="btn btn-outline w-full px-3 whitespace-nowrap" pendingText="กำลังบันทึก…">
                    <X className="size-4" /> ยอดไม่เข้า
                  </SubmitButton>
                </ActionForm>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** ส่งลิงก์บิลให้ผู้เช่า (ทาง LINE/แชทผ่านเมนูแชร์ของมือถือ) หรือคัดลอกลิงก์ */
export function ShareBillLink({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(`${text}\n${url}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="card flex items-center gap-2 py-3 pr-3 pl-4">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">ลิงก์ให้ผู้เช่าจ่ายเอง</div>
        <p className="text-xs text-muted">ดูยอด สแกนจ่าย แนบสลิปได้</p>
      </div>
      <button type="button" className="btn btn-outline size-11 shrink-0 p-0" onClick={copy} aria-label={copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"} title="คัดลอกลิงก์">
        {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
      </button>
      <button
        type="button"
        className="btn btn-primary shrink-0"
        onClick={async () => {
          if (navigator.share) {
            await navigator.share({ text, url }).catch(() => {});
          } else {
            await copy();
          }
        }}
      >
        <Share2 className="size-4" /> ส่งลิงก์
      </button>
    </div>
  );
}

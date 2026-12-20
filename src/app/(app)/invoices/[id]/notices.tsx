"use client";

import { Check, Copy, ExternalLink, Link2, Share2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { money, thDate, thDateTime } from "@/lib/format";
import { acceptPaymentNotice, rejectPaymentNotice } from "../actions";

type Notice = { id: string; amount: number; paid_on: string; note: string | null; created_at: string; url: string | null };

/** สลิปที่ผู้เช่าแจ้งโอนมาทางลิงก์บิล: ดูรูป แล้วกดยืนยันรับเงิน (ออกใบเสร็จ) หรือไม่รับ */
export function NoticesPanel({ notices, outstanding }: { notices: Notice[]; outstanding: number }) {
  const router = useRouter();
  if (!notices.length) return null;
  return (
    <section className="card mb-4 overflow-hidden border-brand/50" aria-label="สลิปรอตรวจ">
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
            <li key={n.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:px-5">
              {n.url ? (
                <a href={n.url} target="_blank" rel="noreferrer" className="group relative block shrink-0 self-start overflow-hidden rounded-xl border border-line bg-canvas">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก storage */}
                  <img src={n.url} alt={`สลิป ${money(n.amount)} บาท`} className="h-44 w-32 object-cover" />
                  <span className="absolute right-1.5 bottom-1.5 grid size-7 place-items-center rounded-full bg-ink/75 text-white">
                    <ExternalLink className="size-3.5" />
                  </span>
                </a>
              ) : (
                <div className="grid h-44 w-32 shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted">ไม่มีรูป</div>
              )}
              <div className="min-w-0 flex-1">
                <div className="tabular text-2xl font-bold">{money(n.amount)} บาท</div>
                <div className="text-sm text-ink-2">โอนวันที่ {thDate(n.paid_on)}</div>
                <div className="text-xs text-muted">ส่งเมื่อ {thDateTime(n.created_at)}</div>
                {n.note && <div className="mt-1.5 rounded-lg bg-canvas px-3 py-2 text-sm">“{n.note}”</div>}
                {over && <div className="mt-1.5 text-sm text-bad">ยอดมากกว่ายอดค้างตอนนี้ ({money(outstanding)}) ยืนยันไม่ได้</div>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <ActionForm action={acceptPaymentNotice} className="space-y-2" onSuccess={(s) => s.id && router.push(`/print/receipt/${s.id}`)}>
                    <input type="hidden" name="id" value={n.id} />
                    {!over && (
                      <SubmitButton className="btn btn-brand" pendingText="กำลังบันทึก…">
                        <Check className="size-4" /> ยืนยันรับเงิน
                      </SubmitButton>
                    )}
                  </ActionForm>
                  <ActionForm action={rejectPaymentNotice} className="space-y-2">
                    <input type="hidden" name="id" value={n.id} />
                    <SubmitButton className="btn btn-outline" pendingText="กำลังบันทึก…">
                      <X className="size-4" /> ไม่ใช่ / ยอดไม่เข้า
                    </SubmitButton>
                  </ActionForm>
                </div>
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
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft">
          <Link2 className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="font-semibold">ลิงก์บิลสำหรับผู้เช่า</div>
          <p className="text-xs text-muted">ผู้เช่าเปิดดูยอด สแกนพร้อมเพย์ และแนบสลิปเองได้ ไม่ต้องโหลดแอป</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn btn-primary"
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
        <button type="button" className="btn btn-outline" onClick={copy}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "คัดลอกแล้ว" : "คัดลอก"}
        </button>
      </div>
    </div>
  );
}

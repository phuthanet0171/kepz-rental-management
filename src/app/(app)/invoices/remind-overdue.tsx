"use client";

import clsx from "clsx";
import { Check, Copy, MessageSquareText, Phone, Send } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/ui/client";

/** ผู้เช่าที่ค้างชำระเกินกำหนด 1 ราย (รวมทุกบิลที่ค้าง) พร้อมข้อความเตือนที่เตรียมไว้แล้ว */
export type OverdueTenant = {
  key: string;
  name: string;
  phone: string | null;
  units: string;
  total: string;
  days: number;
  message: string;
};

/**
 * ส่งเตือนค้างชำระหลายรายในครั้งเดียว: เปิดรายการผู้เช่าที่เกินกำหนดทั้งหมด แต่ละรายมีข้อความพร้อมส่ง
 * กด SMS (เปิดแอปข้อความพร้อมข้อความ) หรือคัดลอกไปวางใน LINE แล้วระบบติ๊กว่าส่งแล้ว ไล่ส่งต่อจนครบ
 * (ส่งแยกทีละคน ไม่รวมเป็นข้อความเดียว เพื่อไม่ให้ยอดค้างของคนหนึ่งไปถึงคนอื่น)
 */
export function RemindOverdue({ rows, total }: { rows: OverdueTenant[]; total: string }) {
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const mark = (key: string) => setSent((s) => new Set(s).add(key));

  const copy = async (r: OverdueTenant) => {
    if (!(await writeClipboard(r.message))) return;
    setCopied(r.key);
    setTimeout(() => setCopied((c) => (c === r.key ? null : c)), 2500);
    mark(r.key);
  };

  return (
    <Sheet
      title="ส่งเตือนค้างชำระ"
      description={`${rows.length} ราย · ค้างรวม ${total} บาท · ส่งทีละรายทาง SMS หรือคัดลอกไปวางใน LINE`}
      triggerClassName="btn btn-outline whitespace-nowrap"
      trigger={
        <>
          <Send className="size-4" /> ส่งเตือนค้างชำระ ({rows.length})
        </>
      }
    >
      {() => (
        <div>
          <div className="mb-3 flex items-center justify-between gap-2 text-sm">
            <span className="text-muted">กดส่งแล้วจะติ๊กให้ ไล่ส่งต่อได้จนครบ</span>
            <span className={clsx("tabular font-semibold", sent.size === rows.length && "text-ok")}>
              ส่งแล้ว {sent.size}/{rows.length}
            </span>
          </div>
          <ul className="space-y-3">
            {rows.map((r) => {
              const done = sent.has(r.key);
              return (
                <li key={r.key} className={clsx("rounded-2xl border p-3", done ? "border-ok/40 bg-ok-soft/40" : "border-line")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold">
                        {done && <Check className="size-4 shrink-0 text-ok" aria-label="ส่งแล้ว" />}
                        <span className="truncate">{r.name}</span>
                      </div>
                      <div className="truncate text-xs text-muted">{r.units}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="tabular font-semibold text-bad">{r.total}</div>
                      <div className="text-xs text-muted">เกิน {r.days} วัน</div>
                    </div>
                  </div>
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-muted">ดูข้อความ</summary>
                    <p className="mt-1.5 rounded-xl bg-canvas p-2.5 whitespace-pre-line">{r.message}</p>
                  </details>
                  <div className="mt-2.5 flex flex-wrap gap-2 *:flex-1">
                    {r.phone && (
                      <a
                        href={`sms:${r.phone}?&body=${encodeURIComponent(r.message)}`}
                        onClick={() => mark(r.key)}
                        className="btn btn-brand btn-sm"
                      >
                        <MessageSquareText className="size-4" /> SMS
                      </a>
                    )}
                    <button type="button" onClick={() => copy(r)} className="btn btn-outline btn-sm">
                      {copied === r.key ? <Check className="size-4" /> : <Copy className="size-4" />}
                      {copied === r.key ? "คัดลอกแล้ว" : "คัดลอก (LINE)"}
                    </button>
                    {r.phone && (
                      <a href={`tel:${r.phone}`} className="btn btn-outline btn-sm" aria-label={`โทรหา ${r.name}`}>
                        <Phone className="size-4" /> โทร
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}

/** คัดลอกข้อความ: ใช้ Clipboard API ก่อน ถ้าเครื่อง/เบราว์เซอร์ไม่ยอม ใช้วิธีเลือกข้อความแล้วคัดลอกแบบเดิม */
async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    // วางไว้ในหน้าต่างที่เปิดอยู่ (dialog แบบ modal บล็อกการเลือกข้อความนอกตัวมัน)
    (document.querySelector("dialog[open]") ?? document.body).appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

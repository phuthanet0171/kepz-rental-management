"use client";

import clsx from "clsx";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** คัดลอกข้อความ: ใช้ Clipboard API ก่อน ถ้าเครื่อง/เบราว์เซอร์ไม่ยอม ใช้วิธีเลือกข้อความแล้วคัดลอกแบบเดิม */
export async function writeClipboard(text: string) {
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

/**
 * ปุ่มคัดลอกเล็กๆ ข้างเลขบิล/เลขสัญญา/เบอร์โทร · กดแล้วไอคอนเป็นติ๊กเขียว + "คัดลอกแล้ว" ราว 2 วินาที
 * ปุ่มกว้าง 40px กดด้วยนิ้วได้ง่ายบนมือถือ
 */
export function CopyButton({ text, label = "คัดลอก", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (await writeClipboard(text)) setDone(true);
      }}
      aria-label={done ? "คัดลอกแล้ว" : `${label} ${text}`}
      title={label}
      className={clsx(
        "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full px-2 align-middle text-sm font-medium transition",
        done ? "bg-ok-soft text-ok" : "text-muted hover:bg-ink/5 hover:text-ink",
        className,
      )}
    >
      {done ? <Check className="size-4" strokeWidth={3} /> : <Copy className="size-4" />}
      {done && <span aria-live="polite">คัดลอกแล้ว</span>}
    </button>
  );
}

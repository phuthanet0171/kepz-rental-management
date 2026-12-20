import Link from "next/link";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { SIGNUP_OPEN } from "@/lib/features";
import { Phrases } from "./phrases";

/**
 * คำถามที่พบบ่อย: กดเปิดทีละข้อ (<details> ไม่ใช้ JS)
 * ตอบเฉพาะที่ระบบทำได้จริงตอนนี้ · ราคา: เจ้าของยืนยันว่าใช้ฟรี (21 ธ.ค. 2569)
 * ปิดรับสมัคร (SIGNUP_OPEN = false) ไม่มีข้อเรื่องราคา เพราะบัญชีสร้างโดยผู้ดูแลระบบ
 */
const QA: { q: string; a: ReactNode }[] = [
  ...(SIGNUP_OPEN
    ? [{ q: "ใช้ฟรีจริงไหม", a: "ฟรี ไม่ต้องใส่บัตรเครดิต สมัครด้วยอีเมลก็ใช้ได้เลย" }]
    : []),
  {
    q: "ต้องติดตั้งแอปไหม",
    a: "ไม่ต้อง เปิดผ่านเว็บบนมือถือหรือคอมได้เลย",
  },
  {
    q: "ใช้กับธุรกิจแบบไหนได้บ้าง",
    a: "ห้องเช่า หอพัก ที่จอดรถ แผงตลาด รถ ชุด อุปกรณ์ ทั้งรายเดือน รายวัน และจองเป็นครั้ง",
  },
  {
    q: "ข้อมูลของผู้เช่าปลอดภัยไหม",
    a: (
      <>
        ข้อมูลแต่ละกิจการแยกกัน คนอื่นมองไม่เห็น และเราไม่ขายข้อมูล ดู{" "}
        <Link href="/privacy" className="font-semibold underline underline-offset-4">
          นโยบายความเป็นส่วนตัว
        </Link>
      </>
    ),
  },
];

export function Faq() {
  return (
    <section
      aria-labelledby="faq-title"
      className="relative z-30 -mt-8 rounded-t-[2rem] bg-white sm:rounded-t-[2.75rem]"
    >
      <div className="mx-auto max-w-3xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-28">
        <h2 id="faq-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
          <Phrases text="คำถามที่พบบ่อย" />
        </h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {QA.map((x) => (
            <details key={x.q} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold select-none [&::-webkit-details-marker]:hidden">
                {x.q}
                <Plus className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-45" />
              </summary>
              <p className="-mt-1 pb-5 text-base leading-relaxed text-ink/70">{x.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

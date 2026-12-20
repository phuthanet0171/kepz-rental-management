import clsx from "clsx";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { SIGNUP_OPEN } from "@/lib/features";
import { Phrases } from "./phrases";
import { StartButton } from "./start-button";

/** แต่ละขั้น: สิ่งที่ทำ (ขึ้นต้นด้วยคำกริยา) + 1 บรรทัด · หน้าจอดูได้แล้วในส่วน "ทำอะไรได้บ้าง" จึงไม่มีภาพซ้ำ */
const STEPS: { title: string; body: string }[] = [
  {
    title: SIGNUP_OPEN ? "สมัคร แล้วตั้งชื่อกิจการ" : "เข้าสู่ระบบ แล้วตั้งชื่อกิจการ",
    body: SIGNUP_OPEN
      ? "ใช้แค่อีเมล แล้วใส่ชื่อหอพัก ร้าน หรือตลาดของคุณ"
      : "ใช้บัญชีที่ได้รับจากผู้ดูแลระบบ แล้วใส่ชื่อหอพัก ร้าน หรือตลาดของคุณ",
  },
  {
    title: "วาดผังที่ให้เช่า",
    body: "ลากช่องให้เหมือนสถานที่จริง เช่น ห้องแถว หรือลานจอดรถ",
  },
  {
    title: "ทำสัญญา แล้วได้บิลแรกทันที",
    body: "เลือกห้องว่าง ใส่ชื่อผู้เช่ากับค่าเช่า Kepz ออกบิลแรกให้เลย",
  },
];

/**
 * เริ่มใช้งาน: พื้นเหลือง (คู่กับส่วนบนสุด) ปิดท้ายหน้า
 * - คอม: หัวข้อซ้ายบน · 3 ขั้นตอนฝั่งขวา · ปุ่มซ้ายล่าง (อ่านครบทุกขั้นก่อนถึงปุ่ม)
 * - มือถือ: หัวข้อ → 3 ขั้นตอน → ปุ่ม เรียงลงมาตามลำดับที่อ่าน
 * เส้นทางจบที่ "ส่งบิลแรกได้เลย" ให้เห็นว่าทำครบแล้วได้อะไร
 */
export function StartSteps() {
  return (
    <section
      id="start"
      aria-labelledby="start-title"
      className="relative z-40 -mt-8 scroll-mt-8 rounded-[2rem] bg-brand shadow-[0_-24px_48px_-28px_rgb(0_0_0/0.4)] sm:rounded-[2.75rem]"
    >
      <div className="mx-auto grid max-w-5xl gap-10 px-5 pt-14 pb-16 sm:pt-20 sm:pb-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:grid-rows-[auto_1fr] lg:gap-x-16 lg:gap-y-10">
        <h2 id="start-title" className="text-[clamp(1.75rem,7vw,2.75rem)] leading-[1.2] font-bold tracking-tight lg:col-start-1 lg:row-start-1">
          {SIGNUP_OPEN ? <Phrases text="เริ่มใช้ฟรี ใน 3 ขั้นตอน" /> : <Phrases text="เริ่มใช้ได้ ใน 3 ขั้นตอน" />}
        </h2>

        <ol className="relative space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* เส้นทางที่ร้อยทุกขั้นเข้าด้วยกัน */}
          <span aria-hidden className="absolute top-5 bottom-5 left-[1.375rem] w-[3px] rounded-full bg-ink" />
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4">
              <Node>{i + 1}</Node>
              <div className="pt-1.5">
                <h3 className="text-xl leading-snug font-bold">
                  <Phrases text={s.title} />
                </h3>
                <p className="mt-1 text-base leading-relaxed text-ink/70">{s.body}</p>
              </div>
            </li>
          ))}
          <li className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-4">
            <Node done>
              <Check className="size-5" strokeWidth={3.5} />
            </Node>
            <p className="text-xl font-bold">
              <Phrases text="เสร็จแล้ว ส่งบิลแรกให้ผู้เช่าได้เลย" />
            </p>
          </li>
        </ol>

        {/* ปุ่มอยู่ซ้ายล่าง ตรงกับบรรทัด "เสร็จแล้ว" ของเส้นทาง */}
        <div className="lg:col-start-1 lg:row-start-2 lg:self-end">
          <StartCta />
        </div>
      </div>
    </section>
  );
}

/** วงกลมบนเส้นทาง: ตัวเลขขั้น หรือเครื่องหมายถูกเมื่อจบ */
function Node({ children, done }: { children: ReactNode; done?: boolean }) {
  return (
    <span
      className={clsx(
        "relative z-10 grid size-11 place-items-center rounded-full border-[3px] border-ink text-xl font-bold ring-[5px] ring-brand",
        done ? "bg-white text-ok" : "tabular bg-ink text-brand",
      )}
    >
      {children}
    </span>
  );
}

/** ปุ่มเริ่มใช้งาน + ข้อความที่ช่วยให้กล้ากด */
function StartCta() {
  return (
    <div>
      {/* ข้อความ + ลูกศร อยู่กึ่งกลางเหนือปุ่ม ปลายลูกศรชี้ตรงกลางปุ่มพอดี */}
      <div className="inline-flex w-full max-w-xs flex-col items-center sm:w-auto sm:max-w-none">
        <p className="hand text-lg leading-[1.6]">
          {/* ตัวอักษรไล่สีเป็นประกายวิ่งผ่าน */}
          <span className="shimmer-text">ขั้นที่ 1 เริ่มตรงนี้</span>
        </p>
        <svg aria-hidden viewBox="0 0 24 30" className="point-nudge mt-1 h-7 w-6 overflow-visible">
          <path d="M16 2 C 6 8, 6 18, 12 27" fill="none" stroke="#1b1a17" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M6.5 21.5 L12 27.5 L16.5 21" fill="none" stroke="#1b1a17" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <StartButton className="mt-2 w-full sm:w-auto" block />
      </div>
      <p className="mt-6 flex max-w-sm items-start gap-2 text-[15px] leading-relaxed font-medium text-ink/75">
        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-ink text-brand">
          <Check className="size-3" strokeWidth={3.5} />
        </span>
        <span>
          <Phrases text="ไม่ต้องติดตั้งโปรแกรม ใช้งานผ่านเว็บไซต์ บนแพลตฟอร์มใดก็ได้" />
        </span>
      </p>
    </div>
  );
}

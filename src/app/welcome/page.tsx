import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { DocumentPrinter } from "./document-printer";
import { OpeningScene } from "./opening-scene";
import { OPENING_SCRIPT } from "./opening-script";
import { RentalPicker } from "./rental-picker";
import { RotatingWord } from "./rotating-word";
import { ScrollCue } from "./scroll-cue";
import { ScrollReset } from "./scroll-reset";
import { StartButton } from "./start-button";
import { sriracha } from "@/lib/hand-font";
import { StartSteps } from "./start-steps";
import { TagRiver } from "./tag-river";
import { TopBar } from "./top-bar";

export const metadata: Metadata = {
  title: { absolute: "Kepz — มีอะไรให้เช่า ก็จัดการได้บน Kepz" },
  description: "ระบบจัดการธุรกิจให้เช่า ห้อง ที่จอด แผงตลาด รถ ชุด อุปกรณ์ ทำสัญญา ออกบิล รับเงิน ครบในที่เดียว ใช้บนมือถือได้",
};

/** หน้าแรกสำหรับคนทั่วไป: ชวนมาใช้ Kepz */
export default function WelcomePage() {
  return (
    <div
      className={`${sriracha.variable} min-h-dvh bg-white text-ink`}
    >
      {/* เปิดการเคลื่อนไหวเฉพาะเมื่อ JS พร้อม ถ้าไม่มี JS เนื้อหาแสดงตามปกติ */}
      {/* ไม่ให้เบราว์เซอร์คืนตำแหน่งเลื่อนเดิมตอนรีเฟรช (ตั้งไว้ก่อนหน้าแสดง จะได้ไม่เห็นหน้ากระโดด) */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "document.documentElement.classList.add('motion-ready');try{history.scrollRestoration='manual'}catch(e){}" + OPENING_SCRIPT,
        }}
      />
      <ScrollReset />
      <OpeningScene />
      <TopBar />
      <Hero />
      {/* แค่เลื่อนลงก็เข้าใจครบ: ให้เช่าอะไรก็ได้ (แตะเลือก) → เอกสารที่ออกให้ → เริ่มใช้ (เจ้าของสั่งเอาส่วนเวลาที่ประหยัดและคำถามที่พบบ่อยออก 25 ธ.ค. 2569) */}
      <RentalPicker />
      <DocumentPrinter />
      <StartSteps />
      <footer className="-mt-8 flex flex-wrap items-center justify-between gap-3 bg-ink px-5 pt-16 pb-8 text-sm text-white/55 sm:px-10">
        <span className="text-lg font-bold text-white">
          kepz<span className="text-brand">.</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          มีอะไรให้เช่า ก็จัดการได้บน Kepz
          <Link href="/privacy" className="-my-2 py-2 text-white/75 underline decoration-white/30 underline-offset-4 hover:text-white">
            นโยบายความเป็นส่วนตัว
          </Link>
        </span>
      </footer>
    </div>
  );
}

/**
 * ส่วนบน (หน้าตาตามตัวอย่างที่เจ้าของเลือก 25 ธ.ค. 2569): หัวข้อ 3 บรรทัด ("เช่า" ตัวใหญ่ขีดปากกา · การ์ดคำสลับอยู่บรรทัดกลาง) + คำอธิบาย + ปุ่มแสงรุ้ง อยู่กลางจอ · การ์ดรูปจริงไหลอยู่ด้านล่าง (มือถือแถวเดียว จอกว้าง 2 แถว)
 * - มือถือ: สูงเต็มจอใหญ่ (lvh) + ส่วนโค้งของส่วนถัดไป ส่วนถัดไปจึงไม่โผล่ใต้แถบเครื่องมือโปร่งของ Safari
 *   ระยะใต้การ์ดบวกความสูงแถบเครื่องมือ (lvh − svh) ไว้ด้วย การ์ดจึงอยู่เหนือแถบเสมอ
 * - data-opening = ชิ้นที่ฉากเปิด (opening-scene.tsx) ซ่อนไว้แล้วค่อยให้ขึ้นมา
 */
function Hero() {
  return (
    <section id="top" className="relative flex min-h-[calc(100lvh+2rem)] flex-col overflow-hidden bg-brand pt-[66px] md:min-h-[calc(100svh+2rem)]">
      <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-4 py-8 text-center">
        <h1 className="text-[min(6.4vw,40px,8svh)] leading-[1.5] font-bold whitespace-nowrap">
          <span data-opening="rise" className="intro block" style={intro(0)}>
            ไม่ว่าคุณจะปล่อย
            <span className="relative isolate ml-[0.06em] inline-block text-[1.85em] leading-[1.15] tracking-[-0.02em]">
              เช่า
              <svg aria-hidden viewBox="0 0 100 14" preserveAspectRatio="none" className="pen-line absolute -bottom-[0.08em] left-[-4%] -z-10 h-[0.24em] w-[108%] overflow-visible">
                <path d="M3 9C28 3 62 3 97 6" pathLength={1} fill="none" stroke="#fff" strokeWidth={9} strokeLinecap="round" />
              </svg>
            </span>
            <span className="sr-only">อะไร</span>
          </span>{" "}
          <span data-opening="rise" className="intro block" style={intro(70)}>
            <RotatingWord />
          </span>{" "}
          <span data-opening="rise" className="intro block" style={intro(140)}>
            ก็จัดการได้ในแบบของคุณ
          </span>
        </h1>
        <p data-opening="rise" className="intro text-[clamp(15px,1.6vw,18px)] text-ink/75" style={intro(210)}>
          ระบบจัดการธุรกิจให้เช่าครบวงจร
        </p>
        <div data-opening="rise" className="intro mt-3" style={intro(280)}>
          <StartButton />
        </div>
      </div>
      <div className="intro pb-[calc(100lvh_-_100svh_+_2rem_+_120px)] md:pb-[calc(2rem_+_120px)]" style={intro(320)}>
        <TagRiver />
      </div>
      <ScrollCue />
    </section>
  );
}

function intro(ms: number): CSSProperties {
  return { ["--intro-delay" as string]: `${ms}ms` };
}

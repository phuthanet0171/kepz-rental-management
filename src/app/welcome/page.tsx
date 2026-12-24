import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { SIGNUP_OPEN } from "@/lib/features";
import { Phrases } from "./phrases";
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
            "document.documentElement.classList.add('motion-ready');try{history.scrollRestoration='manual'}catch(e){}",
        }}
      />
      <ScrollReset />
      <TopBar />
      <Hero />
      {/* แค่เลื่อนลงก็เข้าใจครบ: ให้เช่าอะไรก็ได้ (แตะเลือก) → เริ่มใช้ (เจ้าของสั่งเอาส่วนเวลาที่ประหยัดและคำถามที่พบบ่อยออก 25 ธ.ค. 2569) */}
      <RentalPicker />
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
 * ส่วนบน
 * - คอม/แท็บเล็ต: กลุ่มหัวข้ออยู่กึ่งกลางเหนือการ์ด 2 แถว + คำอธิบาย + "เลื่อนลง" · สูงพอดีหนึ่งจอ
 * - มือถือ: การ์ดเล็ก 2 แถวต่อจากปุ่ม ทั้งกลุ่มอยู่กลางจอ · "เลื่อนลง" ตัวเล็กใต้การ์ด
 *   สูงเต็มจอใหญ่ (lvh) + ส่วนโค้งของส่วนถัดไป: ส่วนถัดไปไม่โผล่ใต้แถบเครื่องมือโปร่งของ Safari
 *   ระยะใต้แถวการ์ด = ความสูงแถบเครื่องมือ (lvh − svh) + ส่วนโค้ง + ช่องว่าง การ์ดจึงอยู่เหนือแถบเสมอ
 */
function Hero() {
  return (
    <section id="top" className="relative flex min-h-[calc(100lvh+2rem)] flex-col overflow-hidden bg-brand pt-16 max-md:justify-center md:min-h-[calc(100svh+2rem)] md:pb-8">
      {/* มือถือ: หัวข้อ + แถวการ์ดเป็นกลุ่มเดียวกันกลางจอ (จอสูงไม่เหลือที่ว่างโล่งระหว่างกัน) */}
      <div className="flex items-center justify-center px-5 py-8 md:flex-1 md:py-12">
        <div className="mx-auto max-w-3xl text-center">
          {/* มือถือ: คำที่สลับอยู่บรรทัดของตัวเอง ตัวหนังสือจึงใหญ่ได้ · จอกว้าง: บรรทัดแรกพร้อมคำที่ยาวที่สุด ("เครื่องประดับ") ต้องพอดีบรรทัดเดียวเสมอ */}
          <h1 className="text-[clamp(1.5rem,7.6vw,2.1rem)] sm:text-[clamp(1rem,calc((100vw_-_80px)/14),2.6rem)] leading-[1.35] font-bold tracking-tight">
            <span className="sr-only">ไม่ว่าคุณจะปล่อยเช่าอะไร ก็จัดการได้ในแบบของคุณ</span>
            <span aria-hidden className="intro flex flex-nowrap items-center justify-center gap-2 whitespace-nowrap max-sm:flex-col sm:gap-3" style={intro(0)}>
              <span>ไม่ว่าคุณจะปล่อยเช่า</span>
              <RotatingWord />
            </span>
            <span aria-hidden className="intro mt-2 block whitespace-nowrap sm:mt-4" style={intro(200)}>
              ก็จัดการได้ในแบบของคุณ
            </span>
          </h1>
          <p className="intro mx-auto mt-4 max-w-2xl text-[15px] text-ink/75 sm:text-lg" style={intro(420)}>
            <Phrases text="ระบบจัดการธุรกิจให้เช่าครบวงจร จัดการรายการเช่าได้ในที่เดียว" />
          </p>
          <div className="intro mt-7 flex flex-col items-center sm:mt-8" style={intro(560)}>
            <StartButton />
            <p className="mt-4 text-sm text-ink/65">
              {SIGNUP_OPEN ? "ใช้ฟรี ไม่ต้องติดตั้งแอป" : "ไม่ต้องติดตั้งแอป ใช้ผ่านเว็บได้เลย"}
            </p>
          </div>
        </div>
      </div>

      {/* แถบล่าง: รายการเช่าที่ไหลผ่าน + ที่ว่างให้ "เลื่อนลง" ไม่ทับคำอธิบาย */}
      <div className="mt-[clamp(2.5rem,9svh,5rem)] pb-[calc(100lvh_-_100svh_+_5rem)] md:mt-0 md:pb-20">
        <TagRiver />
      </div>
      <ScrollCue />
    </section>
  );
}

function intro(ms: number): CSSProperties {
  return { ["--intro-delay" as string]: `${ms}ms` };
}

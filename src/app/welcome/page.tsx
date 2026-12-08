import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ShinyButton } from "@/components/ui/shiny-button";
import { START_HREF } from "@/lib/features";
import { CompareStory } from "./compare-story";
import { CycleStory } from "./cycle-story";
import { Phrases } from "./phrases";
import { RotatingWord } from "./rotating-word";
import { ScrollCue } from "./scroll-cue";
import { ScrollReset } from "./scroll-reset";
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
      <CycleStory />
      <CompareStory />
      <StartSteps />
      <footer className="-mt-8 flex flex-wrap items-center justify-between gap-3 bg-ink px-5 pt-16 pb-8 text-sm text-white/55 sm:px-10">
        <span className="text-lg font-bold text-white">
          kepz<span className="text-brand">.</span>
        </span>
        <span>มีอะไรให้เช่า ก็จัดการได้บน Kepz</span>
      </footer>
    </div>
  );
}

/**
 * ส่วนบน
 * - คอม/แท็บเล็ต: สูงพอดีหนึ่งจอ กลุ่มหัวข้ออยู่กึ่งกลางเหนือแถบการ์ดที่ไหลผ่าน + "เลื่อนลง"
 * - มือถือ: เหลือ 4 อย่าง หัวข้อ คำอธิบาย ปุ่ม และจอแอปจริงที่โผล่จากขอบล่าง (บอกเองว่ามีต่อ)
 *   สูงเต็มจอใหญ่ (lvh) + ส่วนโค้งของส่วนถัดไป: ไม่โผล่ใต้แถบเครื่องมือโปร่งของ Safari
 */
function Hero() {
  return (
    <section id="top" className="relative flex min-h-[calc(100lvh+2rem)] flex-col overflow-hidden bg-brand pt-16 md:min-h-[calc(100svh+2rem)] md:pb-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgb(255_255_255/0.55),transparent_60%)] md:hidden" />
      <div className="relative flex justify-center px-5 pt-[clamp(1.75rem,8svh,4.5rem)] md:flex-1 md:items-center md:py-12">
        <div className="mx-auto max-w-3xl text-center">
          {/* ขนาดตัวอักษรตามความกว้างจอ: บรรทัดแรกพร้อมคำที่ยาวที่สุด ("เครื่องประดับ") ต้องพอดีบรรทัดเดียวเสมอ */}
          <h1 className="text-[clamp(1rem,calc((100vw_-_80px)/14),2.6rem)] leading-[1.35] font-bold tracking-tight">
            <span className="sr-only">ไม่ว่าคุณจะปล่อยเช่าอะไร ก็จัดการได้ในแบบของคุณ</span>
            <span aria-hidden className="intro flex flex-nowrap items-center justify-center gap-2 whitespace-nowrap sm:gap-3" style={intro(0)}>
              <span>ไม่ว่าคุณจะปล่อยเช่า</span>
              <RotatingWord />
            </span>
            <span aria-hidden className="intro mt-2.5 block sm:mt-4" style={intro(200)}>
              ก็จัดการได้ในแบบของคุณ
            </span>
          </h1>
          <p className="intro mx-auto mt-4 max-w-2xl text-[15px] text-ink/75 sm:text-lg" style={intro(420)}>
            <Phrases text="ระบบจัดการธุรกิจให้เช่าครบวงจร จัดการรายการเช่าได้ในที่เดียว" />
          </p>
          <div className="intro mt-7 flex flex-col items-center sm:mt-8" style={intro(560)}>
            {/* มือถือ: ปุ่มดำเรียบ (แสงรุ้งและประกายบนจอเล็กดูรก) · คอม: ปุ่มเรืองแสงเดิม */}
            <Link
              href={START_HREF}
              className="inline-flex h-14 items-center gap-2 rounded-full bg-ink pr-6 pl-8 text-[17px] font-bold text-white shadow-[0_18px_32px_-16px_rgb(0_0_0/0.65)] transition active:scale-[0.97] md:hidden"
            >
              เริ่มใช้งาน Kepz
              <ArrowRight className="size-5 text-brand" strokeWidth={2.5} />
            </Link>
            <p className="mt-3 text-sm text-ink/60 md:hidden">ไม่ต้องติดตั้งแอป ใช้ผ่านเว็บได้เลย</p>
            <div className="hidden md:flex">
              <span className="rainbow-glow">
                <ShinyButton href={START_HREF} className="shiny-hero">
                  เริ่มใช้งาน Kepz
                </ShinyButton>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* มือถือ: จอแอปจริง (หน้าภาพรวม) โผล่จากขอบล่าง ส่วนล่างของจอถูกตัดด้วยขอบส่วนนี้ */}
      <div aria-hidden className="intro relative mt-9 min-h-[15rem] flex-1 md:hidden" style={intro(700)}>
        <div className="absolute top-0 left-1/2 w-[min(64vw,17.5rem)] -translate-x-1/2">
          <div className="rounded-[2.4rem] bg-[#1b1a17] p-2 shadow-[0_30px_60px_-24px_rgb(0_0_0/0.55)]">
            <div className="relative aspect-[390/844] overflow-hidden rounded-[1.9rem] bg-canvas">
              <Image src="/screens/home-m.webp" alt="" fill priority sizes="(max-width: 767px) 280px, 1px" className="object-cover object-top" />
            </div>
          </div>
        </div>
      </div>

      {/* คอม: รายการเช่าที่ไหลผ่าน + ที่ว่างให้ "เลื่อนลง" ไม่ทับคำอธิบาย */}
      <div className="hidden pb-20 md:block">
        <TagRiver />
      </div>
      <ScrollCue />
    </section>
  );
}

function intro(ms: number): CSSProperties {
  return { ["--intro-delay" as string]: `${ms}ms` };
}

"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import Image from "next/image";
import type { ArtKey } from "./rental-art";

/** ป้าย = สถานะหรือรอบเช่า (สีเดียวกับผังในแอป) · detail = ราคา เวลา หรือจำนวน */
type Tag = { title: string; badge: string; detail: string; tone: "free" | "busy" | "late" | "info"; art: ArtKey };

const ROW_A: Tag[] = [
  { title: "ห้องเก็บของไซส์ M", badge: "ว่าง", detail: "฿1,600/เดือน", tone: "free", art: "storage" },
  { title: "แผง A12", badge: "รายวัน", detail: "เสาร์–อาทิตย์ ฿250", tone: "info", art: "stall" },
  { title: "Yaris กข 1234", badge: "เช่าอยู่", detail: "คืนวันนี้ 18:00", tone: "busy", art: "car" },
  { title: "ที่จอด P-03", badge: "รายเดือน", detail: "฿990", tone: "info", art: "parking" },
  { title: "ชุดราตรีแดง M", badge: "จองแล้ว", detail: "14–16 ธ.ค.", tone: "busy", art: "dress" },
  { title: "เต็นท์ 3×3 ม.", badge: "ว่าง", detail: "12 จาก 20 หลัง", tone: "free", art: "tent" },
];
const ROW_B: Tag[] = [
  { title: "กล้อง A7 IV", badge: "รายวัน", detail: "฿900 + ประกัน ฿5,000", tone: "info", art: "camera" },
  { title: "ห้องเช่า 4B", badge: "ค้างจ่าย", detail: "เกินกำหนด 5 วัน", tone: "late", art: "dorm" },
  { title: "โกดัง 2", badge: "ว่าง", detail: "40 ตร.ม.", tone: "free", art: "warehouse" },
  { title: "จักรยาน #07", badge: "รายวัน", detail: "฿150/วัน", tone: "info", art: "bike" },
  { title: "โต๊ะจัดเลี้ยง", badge: "ว่าง", detail: "64 จาก 100 ตัว", tone: "free", art: "table" },
  { title: "ห้องประชุม B", badge: "จองแล้ว", detail: "13:00–15:00", tone: "busy", art: "meeting" },
];

/** มือถือ: แถวเดียวรวมทุกป้าย (สลับจากสองแถว) ยังเห็นรายการเช่าครบทุกแบบ */
const ROW_ALL: Tag[] = ROW_A.flatMap((t, i) => [t, ROW_B[i]]);

/**
 * ป้ายเช่าไหลผ่านจอเป็นแนวโค้ง: โค้งเข้ามาจากขอบ แบนราบตรงกลาง แล้วจางหายอีกฝั่ง
 * คอม 2 แถว · มือถือแถวเดียว (แถวที่ซ่อนอยู่หยุดเคลื่อนไหวเอง เพราะมองไม่เห็น)
 */
export function TagRiver() {
  return (
    <section aria-label="ตัวอย่างสิ่งที่จัดการได้บน Kepz" className="overflow-hidden">
      <div className="md:hidden">
        <TagRow tags={ROW_ALL} speed={30} />
      </div>
      <div className="max-md:hidden">
        <TagRow tags={ROW_A} speed={34} />
        <TagRow tags={ROW_B} speed={-28} />
      </div>
    </section>
  );
}

function TagRow({ tags, speed }: { tags: Tag[]; speed: number }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    const track = trackRef.current;
    if (!row || !track) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const items = Array.from(track.children) as HTMLElement[];
    let centers: number[] = [];
    let half = 0;
    let rowW = 0;
    const measure = () => {
      // วัดครั้งเดียว (และตอนขนาดจอเปลี่ยน) ไม่อ่าน layout ทุกเฟรม
      rowW = row.clientWidth;
      half = track.scrollWidth / 2;
      centers = items.map((el) => el.offsetLeft + el.offsetWidth / 2);
    };
    measure();

    let x = speed > 0 ? 0 : -half;
    let last = performance.now();
    let paused = false;
    let visible = true;
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      if (!paused) {
        x -= speed * dt;
        if (x <= -half) x += half;
        if (x > 0) x -= half;
      }
      track.style.transform = `translate3d(${x}px,0,0)`;
      for (let i = 0; i < items.length; i++) {
        // -1 = ขอบซ้าย, 0 = กลางจอ, 1 = ขอบขวา
        const n = Math.max(-1.3, Math.min(1.3, ((centers[i] + x) / rowW) * 2 - 1));
        const curve = Math.sign(n) * Math.pow(Math.abs(n), 1.6);
        const fade = 1 - Math.max(0, Math.abs(n) - 0.75) / 0.45;
        // โค้งพอให้รู้สึกมีมิติ ไม่มากจนการ์ดริมจอบิดเบี้ยว
        items[i].style.transform = `rotateY(${-curve * 36}deg) translateZ(${Math.abs(curve) * 48}px)`;
        items[i].style.opacity = String(Math.max(0, fade));
      }
      if (visible) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(row);
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    const pause = () => (paused = true);
    const play = () => (paused = false);
    row.addEventListener("pointerenter", pause);
    row.addEventListener("pointerleave", play);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      row.removeEventListener("pointerenter", pause);
      row.removeEventListener("pointerleave", play);
    };
  }, [speed]);

  return (
    <div ref={rowRef} className="tag-row py-2.5">
      <div ref={trackRef} className="tag-track" data-overflow-ok>
        {[...tags, ...tags].map((t, i) => (
          <RentTag key={i} tag={t} hidden={i >= tags.length} />
        ))}
      </div>
    </div>
  );
}

/**
 * การ์ดรายการเช่า (แบบ ก เจ้าของเลือก 21 ธ.ค. 2569): การ์ดขาว ขอบบาง เงานุ่มอมเหลือง ไม่เอียง
 * (เดิมขอบดำหนา + เงาทึบเยื้อง + เอียง พอโค้งสามมิติแล้วขอบดูเบี้ยว)
 * รูปจริงทางซ้าย · ชื่อ · จุดสีสถานะ (สีเดียวกับผังในแอป) + ราคา/เวลา
 */
function RentTag({ tag, hidden }: { tag: Tag; hidden: boolean }) {
  return (
    <div aria-hidden={hidden || undefined} className="tag-item shrink-0">
      <div className="flex items-center gap-3 rounded-[1.125rem] border border-ink/[0.08] bg-white py-1.5 pr-4 pl-1.5 text-ink shadow-[0_10px_24px_-12px_rgb(80_60_0/0.45)] sm:pr-5">
        <Image
          src={`/rentals/${tag.art}.webp`}
          alt=""
          width={56}
          height={56}
          draggable={false}
          loading="eager"
          unoptimized
          className="size-11 shrink-0 rounded-[0.7rem] object-cover sm:size-12"
        />
        <div className="whitespace-nowrap">
          <div className="text-[13px] leading-tight font-bold sm:text-sm">{tag.title}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] sm:text-xs">
            <span aria-hidden className={clsx("size-[7px] shrink-0 rounded-full", DOT[tag.tone])} />
            <span className={clsx("font-semibold", WORD[tag.tone])}>{tag.badge}</span>
            <span className="tabular text-ink/55">· {tag.detail}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** สีสถานะ (ชุดเดียวกับผังในแอป): ว่าง = เขียว, เช่าอยู่/จองแล้ว = ดำ, ค้างจ่าย = แดง, รอบเช่า = ดำ */
const DOT: Record<Tag["tone"], string> = {
  free: "bg-ok",
  busy: "bg-ink",
  late: "bg-bad",
  info: "bg-ink",
};
const WORD: Record<Tag["tone"], string> = {
  free: "text-ok",
  busy: "text-ink",
  late: "text-bad",
  info: "text-ink",
};

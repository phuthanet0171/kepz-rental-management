import Image from "next/image";
import type { ArtKey } from "./rental-art";

/** การ์ดตัวอย่างใต้ปุ่มเริ่มใช้ฟรี: รูปจริง + ชื่อ + สถานะหรือราคา (แถวเดียว อยู่นิ่ง ตามแบบที่เจ้าของเลือก) */
const CARDS: { art: ArtKey; title: string; note: string }[] = [
  { art: "dorm", title: "ห้องเช่า 4B", note: "ว่าง" },
  { art: "car", title: "Yaris กข 1234", note: "เช่าอยู่" },
  { art: "dress", title: "ชุดราตรีแดง", note: "จองแล้ว" },
  { art: "stall", title: "แผง A12", note: "รายวัน ฿250" },
  { art: "camera", title: "กล้อง A7 IV", note: "รายวัน ฿900" },
  { art: "bike", title: "จักรยาน #07", note: "฿150/วัน" },
];

/** จอแคบ: แถวอยู่กลางจอ ใบริมๆ เลยขอบจอไป · data-land = ที่ให้รูปจากฉากเปิดบินมาลง (opening-scene.tsx) */
export function HeroCards() {
  return (
    <ul aria-label="ตัวอย่างสิ่งที่จัดการได้บน Kepz" data-overflow-ok className="flex justify-center gap-2.5">
      {CARDS.map((c) => (
        <li
          key={c.art}
          data-opening="card"
          className="flex shrink-0 items-center gap-[9px] rounded-[14px] bg-white py-[7px] pr-4 pl-2 text-[13px] leading-[1.35] whitespace-nowrap text-ink"
        >
          <Image
            src={`/rentals/${c.art}.webp`}
            alt=""
            width={38}
            height={38}
            draggable={false}
            loading="eager"
            unoptimized
            data-land={c.art}
            className="size-[38px] rounded-[9px] object-cover"
          />
          <span>
            <b className="block">{c.title}</b>
            {c.note}
          </span>
        </li>
      ))}
    </ul>
  );
}

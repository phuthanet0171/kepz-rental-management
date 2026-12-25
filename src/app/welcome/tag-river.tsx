import clsx from "clsx";
import Image from "next/image";
import type { ArtKey } from "./rental-art";

/** note = สถานะ หรือรอบเช่ากับราคา */
type Tag = { title: string; note: string; art: ArtKey };

/** แถวแรกเห็นทุกขนาดจอ จึงคละทั้งสถานที่และสิ่งของ */
const ROW_A: Tag[] = [
  { title: "ห้องเช่า 4B", note: "ว่าง", art: "dorm" },
  { title: "Yaris กข 1234", note: "เช่าอยู่", art: "car" },
  { title: "ชุดราตรีแดง", note: "จองแล้ว", art: "dress" },
  { title: "แผง A12", note: "รายวัน ฿250", art: "stall" },
  { title: "กล้อง A7 IV", note: "รายวัน ฿900", art: "camera" },
  { title: "ที่จอด P-03", note: "รายเดือน ฿990", art: "parking" },
];
const ROW_B: Tag[] = [
  { title: "ห้องเก็บของไซส์ M", note: "฿1,600/เดือน", art: "storage" },
  { title: "จักรยาน #07", note: "฿150/วัน", art: "bike" },
  { title: "ห้องประชุม B", note: "จอง 13:00–15:00", art: "meeting" },
  { title: "เต็นท์ 3×3 ม.", note: "ว่าง 12 หลัง", art: "tent" },
  { title: "โกดัง 2", note: "ว่าง 40 ตร.ม.", art: "warehouse" },
  { title: "โต๊ะจัดเลี้ยง", note: "ว่าง 64 ตัว", art: "table" },
];

/** แต่ละแถววางซ้ำ 4 ชุด ไหลไปทีละ 1 ชุดแล้ววนกลับ จอกว้างแค่ไหนก็ไม่เห็นช่องว่าง (.river-track ใน globals.css) */
const COPIES = [0, 1, 2, 3];

/**
 * การ์ดตัวอย่างใต้ปุ่มเริ่มใช้ฟรี ไหลช้าๆ: มือถือแถวเดียว จอกว้าง 2 แถวสวนทางกัน (เจ้าของสั่ง 25 ธ.ค. 2569)
 * หน้าตาการ์ดตามตัวอย่างที่เจ้าของเลือก (รูปจริง + ชื่อ + สถานะหรือราคา) · ระหว่างฉากเปิดแถวหยุดรอให้รูปบินมาลง (data-land)
 */
export function TagRiver() {
  return (
    <section aria-label="ตัวอย่างสิ่งที่จัดการได้บน Kepz" data-opening="card" className="space-y-2.5">
      <TagRow tags={ROW_A} />
      <TagRow tags={ROW_B} className="river-back max-md:hidden" />
    </section>
  );
}

function TagRow({ tags, className }: { tags: Tag[]; className?: string }) {
  return (
    <div className={clsx("river overflow-hidden", className)}>
      <div className="river-track flex w-max" data-overflow-ok>
        {COPIES.map((n) => tags.map((t) => <RentTag key={`${n}-${t.art}`} tag={t} hidden={n > 0} />))}
      </div>
    </div>
  );
}

function RentTag({ tag, hidden }: { tag: Tag; hidden: boolean }) {
  return (
    <div aria-hidden={hidden || undefined} className="shrink-0 pr-2.5">
      <div className="flex items-center gap-2.5 rounded-[14px] bg-white py-[7px] pr-4 pl-2 text-[13px] leading-[1.35] whitespace-nowrap text-ink">
        <Image
          src={`/rentals/${tag.art}.webp`}
          alt=""
          width={38}
          height={38}
          draggable={false}
          loading="eager"
          unoptimized
          data-land={tag.art}
          className="size-[38px] shrink-0 rounded-[9px] object-cover"
        />
        <span>
          <b className="block">{tag.title}</b>
          {tag.note}
        </span>
      </div>
    </div>
  );
}

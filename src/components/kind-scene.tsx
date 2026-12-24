import type { ReactNode } from "react";
import type { RentKind } from "@/lib/categories";
import { CatFace, Cheeks, DogFace, Eyes, Mouth, Paw } from "./pets";

/** ตัวการ์ตูน 1 ตัวในช่อง 100×92 เหมือนหมาแมว (ยืนบนเคาน์เตอร์) */
function House() {
  return (
    <>
      <path d="M70 12h11v24H70z" fill="#d9604f" />
      <rect x="13" y="40" width="74" height="52" rx="8" fill="#fff3dc" />
      <path d="M44 7q6-6 12 0l39 34q6 7-3 8H8q-9-1-3-8z" fill="#ff7f6b" />
      <Cheeks x1={24} x2={76} y={72} />
      <Eyes x1={35} x2={65} y={61} />
      <g transform="translate(0 6)">
        <Mouth />
      </g>
    </>
  );
}

function Tower() {
  return (
    <>
      <path d="M47 0h6v12h-6z" fill="#2f8fc4" />
      <rect x="17" y="8" width="66" height="84" rx="10" fill="#5fbbee" />
      <g fill="#fff6cc">
        <rect x="27" y="18" width="12" height="13" rx="3" />
        <rect x="44" y="18" width="12" height="13" rx="3" />
        <rect x="61" y="18" width="12" height="13" rx="3" />
      </g>
      <Cheeks x1={27} x2={73} y={66} />
      <Eyes x1={37} x2={63} y={53} />
      <Mouth />
    </>
  );
}

function Dress() {
  return (
    <>
      <path d="M33 4q3-5 7-1l10 11L60 3q4-4 7 1l3 13-7 19 28 47q3 6-4 7-37 6-74 0-7-1-4-7l28-47-7-19z" fill="#ff8fc0" />
      <path d="M37 34h26l3 7H34z" fill="#e0559a" />
      <Cheeks x1={27} x2={73} y={71} />
      <Eyes x1={38} x2={62} y={59} />
      <g transform="translate(0 3)">
        <Mouth />
      </g>
    </>
  );
}

function Car() {
  return (
    <>
      <rect x="11" y="72" width="17" height="20" rx="6" fill="#33302c" />
      <rect x="72" y="72" width="17" height="20" rx="6" fill="#33302c" />
      <path d="M31 14h38q7 0 9 7l8 25H14l8-25q2-7 9-7z" fill="#25a98c" />
      <path d="M34 21h32q4 0 5 4l5 17H24l5-17q1-4 5-4z" fill="#dff5ff" />
      <rect x="4" y="40" width="92" height="42" rx="15" fill="#37c9a7" />
      <Cheeks x1={16} x2={84} y={70} />
      <Eyes x1={29} x2={71} y={59} />
      <g transform="translate(0 -4)">
        <Mouth />
      </g>
    </>
  );
}

const SCENE: Record<RentKind, { sky: string; left: ReactNode; right: ReactNode }> = {
  place: { sky: "from-[#c5ebcf] to-[#effaf1]", left: <House />, right: <Tower /> },
  thing: { sky: "from-[#ffd0df] to-[#fff1f5]", left: <Dress />, right: <Car /> },
  misc: { sky: "from-[#c4e7fa] to-[#eff8fe]", left: <CatFace />, right: <DogFace /> },
};

/**
 * ภาพของกลุ่มที่ให้เช่า ทุกกลุ่มองค์ประกอบเดียวกัน ขนาดเท่ากัน: ตัวการ์ตูน 2 ตัวบนเคาน์เตอร์เหลือง
 * สถานที่ = บ้านกับตึก · สิ่งของ = ชุดกับรถ · อื่นๆ = แมวกับหมาโหม่งจุดเหลือง · เต็มกล่องแม่ (ต้องเป็น relative)
 */
export function KindScene({ kind }: { kind: RentKind }) {
  const { sky, left, right } = SCENE[kind];
  const pets = kind === "misc";
  return (
    <div aria-hidden className={`absolute inset-0 overflow-hidden bg-linear-to-b ${sky}`}>
      <svg viewBox="14 4 172 112" preserveAspectRatio="xMidYMid meet" className="size-full max-sm:translate-y-[12%]">
        {/* เมฆและพื้นเคาน์เตอร์ยาวเลยกรอบ: การ์ดทรงสูงบนมือถือเห็นเต็ม ไม่เหลือที่ว่าง */}
        <g fill="#fff" opacity="0.9">
          <path d="M34 -14a9 9 0 0 1 3-17 13 13 0 0 1 24-2 10 10 0 0 1 13 9 6 6 0 0 1-1 10z" />
          <path d="M128 2a7 7 0 0 1 2-13 10 10 0 0 1 18-2 8 8 0 0 1 11 7 5 5 0 0 1-1 8z" />
        </g>
        {/* หมาแมวเกาะขอบเคาน์เตอร์ (ตัวจมหลังขอบนิดหน่อย) · ของอื่นตั้งบนเคาน์เตอร์ */}
        <g transform={`translate(20 ${pets ? 36 : 32}) scale(.74)`}>
          <g className="toon-nod">{left}</g>
        </g>
        <g transform={`translate(106 ${pets ? 36 : 32}) scale(.74)`}>
          <g className="toon-nod toon-late">{right}</g>
        </g>
        <path d="M-300 98h800v300h-800z" fill="var(--color-brand)" />
        {pets && (
          <>
            {([["cat", 23], ["cat", 76], ["dog", 109], ["dog", 160]] as const).map(([pet, x]) => (
              <svg key={x} x={x} y="90" width="18" height="15" viewBox="0 0 24 20">
                <Paw pet={pet} />
              </svg>
            ))}
            <g className="pet-ball-x">
              <circle className="pet-ball-y" cx="100" cy="29" r="8" fill="var(--color-brand)" />
            </g>
          </>
        )}
      </svg>
    </div>
  );
}

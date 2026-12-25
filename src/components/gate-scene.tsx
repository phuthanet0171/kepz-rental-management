import { CatFace, DogFace, Paw } from "@/components/pets";

const INK = "#111";

/**
 * ภาพหน้าเข้าสู่ระบบ / ลืมรหัสผ่าน / ตั้งรหัสผ่านใหม่: อาคาร Kepz ที่ค่อยๆ เปิดตามสิ่งที่กรอก
 * การขยับทั้งหมดอยู่ใน app/gate-scene.css (คลาส gate-*) ดูจากช่องอีเมล ช่องรหัสผ่าน และปุ่มส่งในหน้าเดียวกัน
 * open = เปิดหน้าต่างรอไว้เลย (หน้าที่ไม่มีช่องอีเมล)
 */
export function GateScene({ open = false }: { open?: boolean }) {
  return (
    <div aria-hidden className={`relative mt-2 -mb-1 lg:mt-auto lg:mb-0 lg:px-6 lg:pb-5 ${open ? "gate-ready" : ""}`}>
      <Cloud className="top-[2%] right-[2%] w-14 [animation-delay:-3s] lg:-top-[12%] lg:w-24" />
      <Cloud className="top-[14%] left-[2%] w-[4.6rem] lg:-top-[2%] lg:w-32" />
      <svg viewBox="0 0 340 236" className="relative mx-auto block w-[min(20rem,88vw,46dvh)] overflow-visible lg:w-[min(96%,84dvh,56rem)]">
        <defs>
          <clipPath id="gate-window">
            <rect x="68" y="110" width="116" height="76" rx="7" />
          </clipPath>
        </defs>
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <rect x="50" y="48" width="220" height="180" rx="6" fill="#fff1d6" />
          <g clipPath="url(#gate-window)">
            <rect className="gate-lit" x="66" y="108" width="120" height="80" stroke="none" />
            <g stroke="none">
              <g className="gate-pet">
                <g transform="translate(74 128) scale(.5)">
                  <CatFace line={3} />
                </g>
                <PawUp pet="cat" x={80} y={147} />
                <PawUp pet="cat" x={99.5} y={147} />
              </g>
              <g className="gate-pet">
                <g transform="translate(127 128) scale(.5)">
                  <DogFace line={3} />
                </g>
                <PawUp pet="dog" x={134} y={145.5} />
                <PawUp pet="dog" x={151.5} y={145.5} />
              </g>
            </g>
            <g className="gate-shutter">
              <rect x="66" y="106" width="120" height="82" fill="#d5dade" stroke="none" />
              <path d="M66 122h120M66 138h120M66 154h120M66 170h120" strokeWidth="2.5" stroke="#8d959c" />
            </g>
          </g>
          <rect x="68" y="110" width="116" height="76" rx="7" fill="none" />
          <path d="M60 190h132" />

          <rect className="gate-lit" x="204" y="116" width="50" height="112" />
          <g className="gate-door">
            <rect x="204" y="116" width="50" height="112" fill="#4aa3f0" />
            <circle cx="245" cy="176" r="3" fill="#ffd21f" strokeWidth="2.5" />
            <g className="gate-tag">
              <rect x="211" y="132" width="36" height="20" rx="5" fill="#fff" strokeWidth="2.5" />
              <text x="229" y="146.5" textAnchor="middle" fontSize="13" fontWeight="700" fill={INK} stroke="none">
                ปิด
              </text>
            </g>
          </g>

          {/* กันสาด 8 ช่อง */}
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={`M${40 + i * 30} 66h30v22a15 13 0 0 1-30 0z`} fill={i % 2 ? "#fff" : "#f2555a"} />
          ))}

          <path d="M36 228h290" />
          {/* ตู้จดหมาย */}
          <path d="M299 228v-40" strokeWidth="5" />
          <path d="M282 190v-14a12 12 0 0 1 12-12h14a12 12 0 0 1 12 12v14z" fill="#f2555a" />
          <path d="M289 177h14" strokeWidth="3.5" />
          <path className="gate-flag" d="M314 178v-20h10v8h-10" fill="#ffd21f" strokeWidth="3" />
        </g>

        <rect x="42" y="9" width="238" height="46" rx="13" fill={INK} />
        <text x="161" y="41" textAnchor="middle" fontSize="28" fontWeight="700" letterSpacing="-.6" fill="#fff">
          kepz<tspan fill="#ffd21f">.</tspan>
        </text>

        <g className="gate-spark" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M22 96q2 8 10 10-8 2-10 10-2-8-10-10 8-2 10-10z" />
          <path d="M300 92q2 8 10 10-8 2-10 10-2-8-10-10 8-2 10-10z" />
          <path d="M24 34q1.5 6.5 8 8-6.5 1.5-8 8-1.5-6.5-8-8 6.5-1.5 8-8z" />
        </g>
      </svg>
    </div>
  );
}

function PawUp({ pet, x, y }: { pet: "cat" | "dog"; x: number; y: number }) {
  return (
    <g className="gate-paw">
      <g transform={`translate(${x} ${y}) scale(.76)`}>
        <rect x="1" y="1" width="22" height="18" rx="9" fill="none" stroke={INK} strokeWidth="5" />
        <Paw pet={pet} />
      </g>
    </g>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 80 40" className={`gate-cloud absolute opacity-90 ${className}`}>
      <path d="M10 34a14 14 0 0 1 4-27 20 20 0 0 1 36-3 15 15 0 0 1 20 14 9 9 0 0 1-2 16z" fill="#fff" />
    </svg>
  );
}

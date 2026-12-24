/**
 * แมวกับหมาของ Kepz: ใช้ที่โลโก้มุมบน (เล่นโหม่งจุดเหลือง) และเป็นรูปของหมวด "อื่นๆ"
 * หน้าละ 1 ช่อง 100×92 · line = วาดเส้นขอบหนาเท่านี้ (การ์ตูนบนหน้าตั้งค่าเสร็จ)
 * ตาลืม (pet-open) / ตายิ้ม (pet-happy) สลับกันด้วย CSS · ตามองตามจุด = pet-look
 */
const INK = "#2b1b12";

/** สีหน้า: ปกติตาโต · happy = ตายิ้ม · sleep = หลับ */
type Mood = "happy" | "sleep";

export function Eyes({ x1, x2, y, mood }: { x1: number; x2: number; y: number; mood?: Mood }) {
  if (mood) {
    const curve = mood === "happy" ? "q8-11 16 0" : "q8 8 16 0";
    const top = mood === "happy" ? y + 3 : y;
    return (
      <path d={`M${x1 - 8} ${top}${curve}M${x2 - 8} ${top}${curve}`} fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
    );
  }
  return (
    <>
      <g className="pet-look">
        <g className="pet-open">
          <g className="toon-blink">
            {[x1, x2].map((x) => (
              <g key={x}>
                <ellipse cx={x} cy={y} rx="8.5" ry="10" fill={INK} />
                <circle cx={x + 2.6} cy={y - 3.8} r="3.4" fill="#fff" />
                <circle cx={x - 2.8} cy={y + 4} r="1.7" fill="#fff" />
              </g>
            ))}
          </g>
        </g>
      </g>
      <path
        className="pet-happy"
        d={`M${x1 - 8} ${y + 3}q8-11 16 0M${x2 - 8} ${y + 3}q8-11 16 0`}
        fill="none"
        stroke={INK}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    </>
  );
}

export function Mouth() {
  return <path d="M41 70q4.5 5 9 0 4.5 5 9 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />;
}

export function Cheeks({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return (
    <g fill="#ff8a7a" opacity="0.7">
      <ellipse cx={x1} cy={y} rx="7.5" ry="5" />
      <ellipse cx={x2} cy={y} rx="7.5" ry="5" />
    </g>
  );
}

export function CatFace({ line = 0, mood }: { line?: number; mood?: Mood }) {
  const shape = (
    <>
      <path d="M11 50L13 13q1-9 9-4l22 14h12L78 9q8-5 9 4l2 37z" />
      <ellipse cx="50" cy="56" rx="43" ry="35" />
    </>
  );
  return (
    <>
      {line > 0 && (
        <g stroke="#111" strokeWidth={line * 2} strokeLinejoin="round">
          {shape}
        </g>
      )}
      <g fill="#ffa53a">{shape}</g>
      <path d="M20 32l1-15 14 10zM80 32l-1-15-14 10z" fill="#ffc9bd" />
      <path d="M50 23v11M39 25l2 8M61 25l-2 8" stroke="#e27a1c" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 58c-7 0-24 6-24 18 0 9 12 15 24 15s24-6 24-15c0-12-17-18-24-18z" fill="#fff4e2" />
      <Cheeks x1={17} x2={83} y={66} />
      <Eyes x1={31} x2={69} y={53} mood={mood} />
      <path d="M46 63h8l-4 4.5z" fill="#f0705f" stroke="#f0705f" strokeWidth="2" strokeLinejoin="round" />
      <Mouth />
    </>
  );
}

const EARS = [
  "M25 15C10 13 0 28 2 46c1 13 9 20 16 16 8-5 6-20 9-29 2-7 5-16-2-18z",
  "M75 15c15-2 25 13 23 31-1 13-9 20-16 16-8-5-6-20-9-29-2-7-5-16 2-18z",
];

export function DogFace({ line = 0, mood }: { line?: number; mood?: Mood }) {
  return (
    <>
      {line > 0 && (
        <g stroke="#111" strokeWidth={line * 2} strokeLinejoin="round">
          <ellipse cx="50" cy="51" rx="38" ry="39" />
          {EARS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      )}
      <ellipse cx="50" cy="51" rx="38" ry="39" fill="#f6c98f" />
      <path d="M50 12c-6 8-8 22-9 34-1 6-17 12-17 25 0 11 12 19 26 19s26-8 26-19c0-13-16-19-17-25-1-12-3-26-9-34z" fill="#fff8ee" />
      {EARS.map((d) => (
        <path key={d} d={d} fill="#a8622f" />
      ))}
      <Cheeks x1={23} x2={77} y={67} />
      <Eyes x1={33} x2={67} y={50} mood={mood} />
      <path d="M45 73h10v6a5 5 0 0 1-10 0z" fill="#ff7f86" />
      <Mouth />
      <ellipse cx="50" cy="62.5" rx="6.5" ry="4.8" fill={INK} />
      <ellipse cx="48" cy="61" rx="2" ry="1.2" fill="#fff" opacity="0.8" />
    </>
  );
}

/** อุ้งเท้า 1 ข้าง ช่อง 24×20 */
export function Paw({ pet }: { pet: "cat" | "dog" }) {
  return (
    <>
      <rect x="1" y="1" width="22" height="18" rx="9" fill={pet === "cat" ? "#ffb85c" : "#fff1dc"} />
      <path d="M9 11v7M15 11v7" stroke={pet === "cat" ? "#e27a1c" : "#d39a5c"} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
}

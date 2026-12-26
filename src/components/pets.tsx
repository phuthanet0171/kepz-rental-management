import { useId } from "react";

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

/**
 * แมวขาวดำลายวัว (แมวจริงของเจ้าของ) ใช้ที่ภาพหน้าเข้าสู่ระบบและโลโก้แบบที่ 2: หูและรอบตาดำ แถบขาวกลางหน้าลงมาถึงปาก ตาเหลืองอมเขียว
 * วาดตาเอง เพราะตาดำของ Eyes จมหายไปกับขนดำ (ตายิ้มจึงเป็นเส้นสีครีม)
 */
export function CowCatFace({ line = 0, outline = "#111" }: { line?: number; outline?: string }) {
  const clip = useId();
  const head = <ellipse cx="50" cy="56" rx="43" ry="35" />;
  const ears = <path d="M11 50L13 13q1-9 9-4l22 14h12L78 9q8-5 9 4l2 37z" />;
  return (
    <>
      <clipPath id={clip}>{head}</clipPath>
      {line > 0 && (
        <g stroke={outline} strokeWidth={line * 2} strokeLinejoin="round">
          {ears}
          {head}
        </g>
      )}
      {/* พื้นดำทั้งหัว แล้วทาส่วนขาวทับ (กลับกันจะเห็นเส้นขาวบางๆ ระหว่างหูกับหัว) */}
      <g fill="#26232a">
        {ears}
        {head}
      </g>
      <path d="M20 32l1-15 14 10zM80 32l-1-15-14 10z" fill="#ffb9b3" />
      <path
        clipPath={`url(#${clip})`}
        d="M49 0h2C51.5 30 54 41 56.5 48 59 57 61 66 73 67 83 67.5 89 63 100 66v34H0V66C11 63 17 67.5 27 67 39 66 41 57 43.5 48 46 41 48.5 30 49 0z"
        fill="#fffdf8"
      />
      <g stroke="#26232a" strokeWidth="1.7" strokeLinecap="round" opacity="0.55">
        <path d="M17 74L1 71M18 79L3 82M83 74l16-3M82 79l15 3" />
      </g>
      <Cheeks x1={24} x2={76} y={74} />
      <g className="pet-look">
        <g className="pet-open">
          <g className="toon-blink">
            {[31, 69].map((x) => (
              <g key={x}>
                <ellipse cx={x} cy="53" rx="10" ry="10.5" fill="#d9dc52" />
                <ellipse cx={x} cy="53" rx="6.8" ry="8.6" fill="#111" />
                <circle cx={x + 2.4} cy="49.2" r="3" fill="#fff" />
                <circle cx={x - 2.4} cy="57" r="1.5" fill="#fff" />
              </g>
            ))}
          </g>
        </g>
      </g>
      <path className="pet-happy" d="M23 56q8-11 16 0M61 56q8-11 16 0" fill="none" stroke="#fff3c4" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M45.5 63h9l-4.5 5z" fill="#f08a86" stroke="#f08a86" strokeWidth="2" strokeLinejoin="round" />
      <Mouth />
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

const CURLS = [
  [33, 21, 15],
  [50, 14, 16],
  [67, 21, 15],
  [20, 34, 12],
  [80, 34, 12],
];
const CURLY_EARS = [
  [13, 46, 13],
  [9, 60, 13],
  [15, 73, 12],
  [87, 46, 13],
  [91, 60, 13],
  [85, 73, 12],
];

/** พุดเดิ้ลสีน้ำตาลหัวฟู คู่กับแมวขาวดำในโลโก้แบบที่ 2 */
export function PoodleFace({ line = 0, outline = "#111" }: { line?: number; outline?: string }) {
  const curls = (list: number[][]) => list.map(([x, y, r]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} />);
  const head = <ellipse cx="50" cy="54" rx="34" ry="36" />;
  return (
    <>
      {line > 0 && (
        <g stroke={outline} strokeWidth={line * 2}>
          {head}
          {curls(CURLS)}
          {curls(CURLY_EARS)}
        </g>
      )}
      <g fill="#d9935a">
        {head}
        {curls(CURLS)}
      </g>
      <g fill="#b06a37">{curls(CURLY_EARS)}</g>
      <path
        d="M27 24q3-9 11-7M44 14q5-8 12-2M63 19q8-3 11 5M8 47q5-5 10 0M5 62q5-5 10 0M82 47q5-5 10 0M85 62q5-5 10 0"
        fill="none"
        stroke="#8a4d22"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M50 57c-9-7-23 0-23 13 0 11 11 19 23 19s23-8 23-19c0-13-14-20-23-13z" fill="#f8dcb8" />
      <Cheeks x1={27} x2={73} y={66} />
      <Eyes x1={36} x2={64} y={49} />
      <path d="M45 73h10v7a5 5 0 0 1-10 0z" fill="#ff7f86" />
      <Mouth />
      <ellipse cx="50" cy="63" rx="7" ry="5" fill={INK} />
      <ellipse cx="48" cy="61.5" rx="2" ry="1.2" fill="#fff" opacity="0.8" />
    </>
  );
}

const PAW = { poodle: ["#f8dcb8", "#d39a5c"], cat: ["#ffb85c", "#e27a1c"], cow: ["#fffdf8", "#a9a4ab"], dog: ["#fff1dc", "#d39a5c"] };

/** อุ้งเท้า 1 ข้าง ช่อง 24×20 · cow = แมวขาวดำ · poodle = พุดเดิ้ล */
export function Paw({ pet }: { pet: keyof typeof PAW }) {
  const [fur, toe] = PAW[pet];
  return (
    <>
      <rect x="1" y="1" width="22" height="18" rx="9" fill={fur} />
      <path d="M9 11v7M15 11v7" stroke={toe} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
}

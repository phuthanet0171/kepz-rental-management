/**
 * ข้อมูลตั้งต้นกิจการ (ขั้นตอนเริ่มใช้งาน)
 * ร่างเก็บไว้ในเครื่อง (localStorage แยกตามบัญชี) จนกดเสร็จ แล้วบันทึกลงฐานข้อมูลของกิจการนั้น
 */
import { type Category, categoryInfo, categoryOf, kindOf, type RentFlow, type RentKind } from "./categories";

export type Period = "month" | "day";

/** ประเภทกิจการที่เลือกตอนตั้งค่า = หมวดรายการเช่า */
export type BusinessType = Category;

export type RentalGroup = {
  id: string;
  /** หมวด (หอพัก ที่จอดรถ ชุด...) รายการเช่าแต่ละหมวดแยกหน้า แยกผัง และแยกสัญญา */
  category: BusinessType;
  name: string;
  /** อักษรหน้ารหัส เช่น S → S-01, S-02 */
  prefix: string;
  count: number;
  price: number;
  period: Period;
  size: string;
  /** เฉพาะสิ่งของรายวัน: มัดจำต่อชิ้น และค่าปรับคืนช้าต่อวัน (สถานที่รายวันไม่มี) */
  deposit?: number;
  lateFee?: number;
  /** หลายสาขา: จำนวนที่สาขาอื่น (กุญแจ = id ใน draft.branches) · count = จำนวนที่สาขาแรก */
  split?: Record<string, number>;
};

/** สาขาที่ 2 ขึ้นไป (สาขาแรกคือ draft.branch) */
export type BranchDraft = { id: string; name: string; address: string };

export type Draft = {
  /** รุ่นของร่าง: 2 = ขั้นตั้งค่า 3 ขั้น (รุ่นก่อนมี 4 ขั้น ขั้นที่ 2 เป็นสาขา) */
  v?: number;
  step: number;
  owner: { name: string; email: string };
  business: { name: string; types: BusinessType[]; phone: string };
  /** สาขาแรก · ชื่อสาขาเจ้าของต้องพิมพ์เอง (ไม่ตั้งให้) · ที่อยู่ใช้เป็นที่อยู่บนเอกสารด้วย */
  branch: { name: string; address: string };
  /** สาขาอื่น (ถ้ามี) · รายการเช่าแบบเดียวกันทุกสาขา ใส่จำนวนแยกสาขาได้ */
  branches?: BranchDraft[];
  groups: RentalGroup[];
  billing: {
    /** "start" = ตามวันเริ่มสัญญาของแต่ละคน, ตัวเลข = ทุกวันที่นั้นของเดือน */
    billDay: "start" | number;
    dueDays: number;
    depositMonths: number;
    promptpay: string;
    bank: string;
    bankAccount: string;
    taxId: string;
  };
  /** สัญญาและการแจ้งเตือน (ขั้นสุดท้าย) */
  contract: {
    /** ชื่อผู้ลงนามฝั่งผู้ให้เช่าในสัญญา (ว่าง = ใช้ชื่อกิจการ) */
    lessor: string;
    lateFee: number;
    reclaimDay: number;
    overstayFee: number;
    dueSoonDays: number;
    expiringSoonDays: number;
  };
  /** เนื้อหาสัญญาที่แก้เองตอนตั้งค่า (กุญแจ "หมวด:month|short") ไม่มี = ใช้แม่แบบตั้งต้นของหมวด */
  templates?: Record<string, string>;
  /** ขั้น "ผังสถานที่" (เฉพาะกิจการที่มีสถานที่): plan = จัดผังเอง (หน้าเสร็จพาไปหน้าจัดผัง) · list = ใช้แบบรายการ · ไม่มี = ยังไม่เลือก */
  floorPlan?: "plan" | "list";
  updatedAt: number;
};

/** วิธีเช่าของแบบนี้: month = ทำสัญญา · daily = สถานที่รายวัน (เก็บค่าเช่ารายวัน) · booking = สิ่งของรายวัน (จอง ส่ง คืน) */
export function groupFlow(g: Pick<RentalGroup, "period" | "category">): RentFlow {
  if (g.period === "month") return "month";
  return kindOf(g.category) === "thing" ? "booking" : "daily";
}

/** มีของแต่ละวิธีเช่าไหม */
export function draftFlows(d: Pick<Draft, "groups">): Record<RentFlow, boolean> {
  const has = (f: RentFlow) => d.groups.some((g) => groupFlow(g) === f);
  return { month: has("month"), daily: has("daily"), booking: has("booking") };
}

/**
 * กิจการนี้เช่าแบบไหน (ดูจากของที่ใส่ไว้): month / short / both · ยังไม่มีของ = month
 * short = มีสิ่งของที่จอง-ส่ง-คืน · สถานที่รายวัน (แผงตลาด) ไม่นับเป็น short (ไม่มีจอง/มัดจำ/ค่าปรับ)
 */
export function draftMode(
  d: Pick<Draft, "groups">,
): "month" | "short" | "both" {
  const f = draftFlows(d);
  return f.booking ? (f.month ? "both" : "short") : "month";
}

/** โลโก้/ลายน้ำที่เลือกตอนตั้งค่า (ไม่เก็บในร่าง เพราะรูปใหญ่เกินพื้นที่เก็บในเครื่อง) */
export type LogoDraft = {
  image: string | null;
  opacity: number;
  size: number;
  x: number;
  y: number;
};
export const EMPTY_LOGO: LogoDraft = {
  image: null,
  opacity: 10,
  size: 55,
  x: 50,
  y: 50,
};

/** ลักษณนามของรายการเช่าทั้งหมด: หมวดเดียวใช้ของหมวดนั้น (ห้อง/ช่อง/ชิ้น) หลายหมวดใช้ "รายการ" */
export function unitWord(d: Pick<Draft, "groups">) {
  const cats = new Set(d.groups.map((g) => g.category));
  return cats.size === 1 ? categoryInfo([...cats][0]).unit : "รายการ";
}

export const PERIOD_LABEL: Record<Period, string> = {
  month: "ต่อเดือน",
  day: "ต่อวัน",
};

export const BUSINESS_TYPES: {
  key: BusinessType;
  label: string;
  hint: string;
  /** สถานที่ / สิ่งของ (ถามก่อนเลือกหมวด) */
  kind: RentKind;
}[] = [
  { key: "dorm", label: "หอพัก ห้องเช่า", hint: "อพาร์ตเมนต์ บ้านเช่า", kind: "place" },
  { key: "storage", label: "ห้องเก็บของ", hint: "มินิสโตเรจ โกดัง", kind: "place" },
  { key: "parking", label: "ที่จอดรถ", hint: "รายเดือน รายวัน", kind: "place" },
  { key: "market", label: "แผงตลาด", hint: "แผง บูธ เก็บค่าเช่ารายวัน", kind: "place" },
  { key: "other", label: "พื้นที่อื่นๆ", hint: "ตั้งชื่อเองได้", kind: "place" },
  { key: "vehicle", label: "รถเช่า", hint: "รถยนต์ มอเตอร์ไซค์ จักรยาน", kind: "thing" },
  { key: "clothing", label: "เสื้อผ้า / ชุด", hint: "ชุดราตรี ชุดไทย ชุดแต่งงาน", kind: "thing" },
  { key: "jewelry", label: "เครื่องประดับ", hint: "สร้อย แหวน ต่างหู มงกุฎ", kind: "thing" },
  { key: "equipment", label: "อุปกรณ์", hint: "กล้อง เต็นท์ โต๊ะ เครื่องมือ", kind: "thing" },
];

/** คำอธิบายของแต่ละกลุ่ม (หน้าตั้งค่ากิจการ) */
export const KIND_INFO: Record<RentKind, { label: string; hint: string; how: string }> = {
  place: {
    label: "สถานที่",
    hint: "หอพัก ห้องเก็บของ ที่จอดรถ แผงตลาด",
    how: "รายเดือน: ทำสัญญา ออกบิลทุกเดือน · รายวัน: เก็บค่าเช่ารายวัน ได้ใบเสร็จทันที",
  },
  thing: {
    label: "สิ่งของ",
    hint: "รถ เสื้อผ้า/ชุด เครื่องประดับ อุปกรณ์",
    how: "จองไว้ → ส่งของให้ลูกค้า → รับคืน (มีมัดจำ ค่าปรับคืนช้า)",
  },
};

/** รายการเช่าที่แนะนำตามประเภทกิจการ (ผู้ใช้แก้ได้ทั้งหมด) */
const PRESET: Record<BusinessType, Omit<RentalGroup, "id" | "category">[]> = {
  storage: [
    {
      name: "ห้องเก็บของเล็ก",
      prefix: "S",
      count: 10,
      price: 1600,
      period: "month",
      size: "1.5 × 1 ม.",
    },
    {
      name: "ห้องเก็บของกลาง",
      prefix: "M",
      count: 6,
      price: 2500,
      period: "month",
      size: "2 × 2 ม.",
    },
  ],
  dorm: [
    {
      name: "ห้องพัดลม",
      prefix: "A",
      count: 8,
      price: 3000,
      period: "month",
      size: "",
    },
    {
      name: "ห้องแอร์",
      prefix: "B",
      count: 8,
      price: 4500,
      period: "month",
      size: "",
    },
  ],
  parking: [
    {
      name: "ที่จอดรถยนต์",
      prefix: "P",
      count: 12,
      price: 990,
      period: "month",
      size: "",
    },
  ],
  market: [
    {
      name: "แผงขายของ",
      prefix: "K",
      count: 20,
      price: 250,
      period: "day",
      size: "2 × 2 ม.",
    },
  ],
  vehicle: [
    {
      name: "รถยนต์",
      prefix: "CAR",
      count: 3,
      price: 1200,
      period: "day",
      size: "",
    },
  ],
  clothing: [
    {
      name: "ชุดให้เช่า",
      prefix: "D",
      count: 10,
      price: 500,
      period: "day",
      size: "",
    },
  ],
  jewelry: [
    {
      name: "เครื่องประดับ",
      prefix: "J",
      count: 10,
      price: 300,
      period: "day",
      size: "",
    },
  ],
  equipment: [
    {
      name: "อุปกรณ์ให้เช่า",
      prefix: "E",
      count: 10,
      price: 300,
      period: "day",
      size: "",
    },
  ],
  other: [
    {
      name: "พื้นที่เช่า",
      prefix: "R",
      count: 5,
      price: 1000,
      period: "month",
      size: "",
    },
  ],
};

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

/** อุปกรณ์: ตั้งชื่อตัวอย่างตามชื่อร้าน (ร้านเช่ากล้องได้ "กล้องให้เช่า" ไม่ใช่ "อุปกรณ์ให้เช่า") */
function tailorPreset(
  t: BusinessType,
  g: Omit<RentalGroup, "id" | "category">,
  bizName: string,
): Omit<RentalGroup, "id" | "category"> {
  if (t !== "equipment") return g;
  if (/กล้อง|เลนส์|camera|lens/i.test(bizName))
    return { ...g, name: "กล้องให้เช่า", prefix: "CAM", count: 5, price: 500 };
  if (/เต็นท์|เต้นท์|โต๊ะ|เก้าอี้|จัดงาน|tent/i.test(bizName))
    return { ...g, name: "เต็นท์ โต๊ะ เก้าอี้", prefix: "T", price: 300 };
  return g;
}

/**
 * แบบแรกของแต่ละหมวดที่เลือก: ชื่อ จำนวน และราคา ว่างไว้ให้เจ้าของกรอกเอง (ไม่ใส่ค่าแทน กันเข้าใจผิด)
 * ตั้งให้เฉพาะอักษรหน้ารหัส และรายเดือน/รายวัน ตามที่หมวดนั้นใช้กันส่วนใหญ่ (แก้ได้)
 * ตัวอย่างของหมวดแสดงเป็นคำแนะนำจางๆ ในช่อง (presetHint)
 */
export function presetGroups(
  types: BusinessType[],
  used: Set<string> = new Set(),
  bizName = "",
): RentalGroup[] {
  const out: RentalGroup[] = [];
  for (const t of types.length ? types : (["other"] as BusinessType[])) {
    const g = tailorPreset(t, PRESET[t][0], bizName);
    // อักษรหน้ารหัสห้ามซ้ำกับแบบที่มีอยู่แล้ว
    let prefix = g.prefix;
    for (let n = 2; used.has(prefix); n++) prefix = `${g.prefix}${n}`;
    used.add(prefix);
    out.push({ id: uid(), category: t, name: "", prefix, count: 0, price: 0, period: g.period, size: "" });
  }
  return out;
}

/** คำแนะนำจางๆ ในช่อง (placeholder) ของหมวดนี้ เช่น "เช่น ห้องพัดลม, ห้องแอร์" */
export function presetHint(category: BusinessType, bizName = "") {
  const list = PRESET[category].map((g) => tailorPreset(category, g, bizName));
  const first = list[0];
  return {
    name: `เช่น ${list.map((g) => g.name).join(", ")}`,
    count: `เช่น ${first.count}`,
    price: `เช่น ${first.price.toLocaleString("th-TH")}`,
    size: first.size ? `เช่น ${first.size}` : "เช่น 2 × 2 ม.",
  };
}

/** จำนวนของแบบนี้ที่แต่ละสาขา [สาขาแรก, ...สาขาอื่นตามลำดับ] */
export function branchCounts(g: RentalGroup, d: Pick<Draft, "branches">): number[] {
  return [g.count, ...(d.branches ?? []).map((b) => g.split?.[b.id] ?? 0)];
}

/** จำนวนรวมทุกสาขา */
export function totalCount(g: RentalGroup, d: Pick<Draft, "branches">) {
  return branchCounts(g, d).reduce((a, n) => a + n, 0);
}

/** ชื่อสาขาทั้งหมด [สาขาแรก, ...สาขาอื่น] */
export function branchNames(d: Pick<Draft, "branch" | "branches">) {
  return [d.branch.name, ...(d.branches ?? []).map((b) => b.name)];
}

/** เลือกประเภทกิจการเพิ่มทีหลัง: เติมตัวอย่างของหมวดที่ยังไม่มี ไม่แตะของเดิม */
export function addMissingGroups(d: Draft): RentalGroup[] {
  const have = new Set(d.groups.map((g) => g.category));
  const missing = d.business.types.filter((t) => !have.has(t));
  if (!missing.length) return d.groups;
  return [
    ...d.groups,
    ...presetGroups(
      missing,
      new Set(d.groups.map((g) => g.prefix)),
      d.business.name,
    ),
  ];
}

export function unitCodes(g: RentalGroup, limit = Infinity) {
  const n = Math.min(g.count, limit);
  const width = Math.max(2, String(g.count).length);
  return Array.from(
    { length: n },
    (_, i) => `${g.prefix || "?"}-${String(i + 1).padStart(width, "0")}`,
  );
}

export function emptyDraft(): Draft {
  return {
    v: 2,
    step: 0,
    owner: { name: "", email: "" },
    business: { name: "", types: [], phone: "" },
    branch: { name: "", address: "" },
    branches: [],
    groups: [],
    billing: {
      billDay: 1,
      dueDays: 5,
      depositMonths: 1,
      promptpay: "",
      bank: "",
      bankAccount: "",
      taxId: "",
    },
    contract: {
      lessor: "",
      lateFee: 50,
      reclaimDay: 15,
      overstayFee: 200,
      dueSoonDays: 5,
      expiringSoonDays: 30,
    },
    updatedAt: 0,
  };
}

/**
 * ร่างเก็บแยกตามบัญชี (kepz:onboarding:<user id>) ไม่ให้บัญชีอื่นที่ใช้เครื่องเดียวกันเห็น
 * ก่อนมีบัญชี (หน้าสมัคร) ใช้ร่างกลาง แล้วย้ายเข้าร่างของบัญชีตอนเปิดขั้นตั้งค่าครั้งแรก
 */
const KEY = "kepz:onboarding";
const keyOf = (owner?: string) => (owner ? `${KEY}:${owner}` : KEY);

export function loadDraft(owner?: string): Draft | null {
  try {
    let raw = localStorage.getItem(keyOf(owner));
    if (!raw && owner) {
      raw = localStorage.getItem(KEY);
      if (raw) {
        localStorage.setItem(keyOf(owner), raw);
        localStorage.removeItem(KEY);
      }
    }
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    // ร่างจากรุ่น 4 ขั้น: ขั้นสาขารวมเข้าขั้นแรกแล้ว เลื่อนขั้นลง 1
    if (!d.v) d.step = Math.max(0, (d.step ?? 0) - 1);
    const base = emptyDraft();
    return {
      ...base,
      ...d,
      // ร่างรุ่นก่อนยังไม่มีหมวด/ข้อมูลสัญญา: เติมให้
      groups: (d.groups ?? []).map((g) => ({
        ...g,
        // ร่างก่อนตัดรายชั่วโมง: เปลี่ยนเป็นรายวัน
        period: (g.period as string) === "hour" ? "day" : g.period,
        category:
          g.category ?? categoryOf({ name: g.name, rate_period: g.period }),
      })),
      contract: { ...base.contract, ...d.contract },
      // ร่างรุ่นก่อนตั้งชื่อสาขาให้เอง ("สาขาหลัก"): ล้างออก ให้เจ้าของพิมพ์ชื่อสาขาเอง
      branch: { ...base.branch, ...d.branch, name: d.branch?.name === "สาขาหลัก" ? "" : (d.branch?.name ?? "") },
      branches: d.branches ?? [],
      v: 2,
    };
  } catch {
    return null;
  }
}

export function saveDraft(d: Draft, owner?: string) {
  try {
    localStorage.setItem(
      keyOf(owner),
      JSON.stringify({ ...d, updatedAt: Date.now() }),
    );
  } catch {
    /* เก็บร่างไม่ได้ (โหมดส่วนตัว) ก็ยังใช้งานต่อได้ */
  }
}

export function clearDraft(owner?: string) {
  try {
    localStorage.removeItem(keyOf(owner));
    localStorage.removeItem(KEY);
    localStorage.removeItem(logoKeyOf(owner));
  } catch {
    /* ไม่เป็นไร */
  }
}

/** โลโก้เก็บแยกจากร่าง (รูปใหญ่) รีโหลดหน้าแล้วไม่หาย · เก็บไม่ได้ (เต็ม/โหมดส่วนตัว) = ใช้ได้เฉพาะหน้านี้ */
const LOGO_KEY = "kepz:onboarding-logo";
const logoKeyOf = (owner?: string) => (owner ? `${LOGO_KEY}:${owner}` : LOGO_KEY);

export function loadLogo(owner?: string): LogoDraft | null {
  try {
    const raw = localStorage.getItem(logoKeyOf(owner));
    if (!raw) return null;
    const l = JSON.parse(raw) as Partial<LogoDraft>;
    if (typeof l?.image !== "string" || !l.image.startsWith("data:image/")) return null;
    return { ...EMPTY_LOGO, ...l };
  } catch {
    return null;
  }
}

export function saveLogo(l: LogoDraft, owner?: string): boolean {
  try {
    if (!l.image) localStorage.removeItem(logoKeyOf(owner));
    else localStorage.setItem(logoKeyOf(owner), JSON.stringify(l));
    return true;
  } catch {
    return false;
  }
}

export function money(n: number) {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

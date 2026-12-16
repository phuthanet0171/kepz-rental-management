/**
 * เมนูของแอป: เปลี่ยนตามสิ่งที่กิจการปล่อยเช่า (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มี import ฝั่งเซิร์ฟเวอร์)
 *
 * - month = เช่ารายเดือนอย่างเดียว (หอพัก ห้องเก็บของ ที่จอด): สัญญา บิล ไม่มีการจอง
 * - short = เช่ารายวันอย่างเดียว (ชุด อุปกรณ์ รถ): การจองเป็นหลัก ไม่มีสัญญา/บิล
 * - both  = มีทั้งสองแบบ: สัญญากับเช่ารายวันรวมเป็นเมนู "การเช่า" เดียว (สลับด้วยแท็บในหน้า)
 * เมนูที่ซ่อนยังเปิดได้จาก "เมนูอื่น" ในหน้าเมนู
 *
 * เมนูแบ่ง 2 กลุ่ม: "งานประจำ" (ใช้ทุกวัน ทั้งเจ้าของและพนักงาน) กับ "หลังบ้าน" (เจ้าของ: สาขา รายงาน ทีมงาน ตั้งค่า)
 */

export type RentalMode = "month" | "short" | "both";
export type Role = "owner" | "staff";
export type NavContext = {
  role: Role;
  mode: RentalMode;
  /** สาขาที่เปิดใช้งาน */
  branchCount: number;
  /** ตั้งค่ากิจการครั้งแรกเสร็จแล้ว (มีสาขาอย่างน้อย 1) · false = ยังไม่ผ่านขั้นตั้งค่า */
  setupDone: boolean;
};

/** ชื่อไอคอน (แปลงเป็นไอคอนจริงในฝั่งเบราว์เซอร์) */
export type IconKey =
  | "home"
  | "today"
  | "book"
  | "units"
  | "people"
  | "contract"
  | "money"
  | "quote"
  | "report"
  | "branch"
  | "expense"
  | "staff"
  | "users"
  | "settings"
  | "history"
  | "account"
  | "guide"
  | "menu";

export type NavItem = {
  href: string;
  label: string;
  icon: IconKey;
  /** หน้าอื่นที่นับเป็นเมนูนี้ด้วย (เช่น "การเช่า" รวมหน้าเช่ารายวัน) */
  also?: string[];
};
export type Nav = {
  /** แถบข้างบนคอมและหน้าเมนู: กลุ่ม "งานประจำ" */
  work: NavItem[];
  /** กลุ่ม "หลังบ้าน" (เจ้าของเท่านั้น) */
  manage: NavItem[];
  /** แถบล่างบนมือถือ (ไม่เกิน 5 ปุ่ม รวม "เมนู") */
  bottom: NavItem[];
  /** เมนูที่ไม่เกี่ยวกับกิจการนี้ (เปิดได้จากหน้าเมนู) */
  more: NavItem[];
};

/** ชื่อเมนูของหน้าสัญญา: มีทั้งรายเดือนและรายวัน = "การเช่า" (ใช้กับปุ่มย้อนกลับให้ตรงกับเมนู) */
export function rentalsLabel(mode: RentalMode) {
  return mode === "both" ? "การเช่า" : "สัญญาเช่า";
}

/** ชื่อกลุ่มเมนู (แถบข้างบนคอม + หน้าเมนูบนมือถือ) */
export const NAV_GROUP_LABEL = { work: "งานประจำ", manage: "หลังบ้าน" } as const;

/**
 * คำเรียกตามประเภทกิจการ
 * ไม่ใช้คำว่า "รายการเช่า" กับของ/ห้อง เพราะฟังเหมือนรายการที่มีคนมาเช่า (ซ้อนกับการจอง/สัญญา)
 */
export function words(mode: RentalMode) {
  return mode === "month"
    ? { units: "ห้องและที่จอด", unitsShort: "ห้อง", people: "ผู้เช่า" }
    : mode === "short"
      ? { units: "ของให้เช่า", unitsShort: "ของเช่า", people: "ผู้เช่า" }
      : { units: "ห้องและของเช่า", unitsShort: "ห้อง/ของ", people: "ผู้เช่า" };
}

export function buildNav({ role, mode }: NavContext): Nav {
  const owner = role === "owner";
  const w = words(mode);
  const I = {
    home: { href: "/", label: "ภาพรวม", icon: "home" },
    // เช่ารายวัน: จอง → ส่งของ → รับคืน (แต่ละรายการยังเรียกว่า "การจอง")
    today: { href: "/bookings", label: "เช่ารายวัน", icon: "today" },
    units: { href: "/units", label: w.units, icon: "units" },
    people: { href: "/tenants", label: w.people, icon: "people" },
    contracts: { href: "/contracts", label: "สัญญาเช่า", icon: "contract" },
    // มีทั้งรายเดือนและรายวัน: เมนูเดียว แท็บ "รายเดือน (สัญญา)" / "รายวัน"
    rentals: { href: "/contracts", label: "การเช่า", icon: "contract", also: ["/bookings"] },
    money: { href: "/invoices", label: "การเงิน", icon: "money" },
    reports: { href: "/reports", label: "รายงาน", icon: "report" },
    branches: { href: "/branches", label: "สาขา", icon: "branch" },
    expenses: { href: "/expenses", label: "รายจ่าย", icon: "expense" },
    // พนักงาน + บัญชีผู้ใช้ รวมเป็นเมนูเดียว (สลับด้วยแท็บในหน้า)
    team: { href: "/staff", label: "ทีมงาน", icon: "staff" },
    settings: { href: "/settings", label: "ตั้งค่า", icon: "settings" },
  } satisfies Record<string, NavItem>;
  const menu: NavItem = { href: "/menu", label: "เมนู", icon: "menu" };
  const short = (it: NavItem, label: string): NavItem => ({ ...it, label });

  // งานประจำ: เรียงตามที่ใช้บ่อย · ใบเสนอราคาเป็นปุ่มในหน้าสัญญา/ผู้เช่า (ใช้ไม่บ่อย ไม่มีเมนูของตัวเอง)
  const work: NavItem[] =
    mode === "short"
      ? [I.home, I.today, I.people, I.units]
      : mode === "month"
        ? [I.home, I.contracts, I.money, I.people, I.units]
        : [I.home, I.rentals, I.money, I.people, I.units];

  // หลังบ้าน (เจ้าของ): รายจ่ายของกิจการรายเดือนเป็นแท็บใน "การเงิน" · เช่ารายวันอย่างเดียวไม่มีหน้าการเงิน จึงอยู่ตรงนี้
  // ประวัติการแก้ไข: เปิดจากหน้าตั้งค่า
  const manage: NavItem[] = owner
    ? mode === "short"
      ? [I.branches, I.expenses, I.reports, I.team, I.settings]
      : [I.branches, I.reports, I.team, I.settings]
    : [];

  const bottom: NavItem[] =
    mode === "short"
      ? [I.home, I.today, short(I.units, w.unitsShort), I.people, menu]
      : mode === "month"
        ? [I.home, short(I.units, w.unitsShort), I.people, I.money, menu]
        : [I.home, I.rentals, short(I.units, w.unitsShort), I.money, menu];

  const shown = new Set([...work, ...manage].flatMap((i) => [i.href, ...(i.also ?? [])]));
  const all = [I.home, I.today, I.units, I.people, I.contracts, I.money, ...(owner ? [I.reports, I.branches] : [])];
  const more = all.filter((i) => !shown.has(i.href));

  return { work, manage, bottom, more };
}

/** href ที่ตรงกับหน้าปัจจุบันที่สุด (ยาวที่สุด) ในรายการ · ใบเสร็จและรายจ่ายนับเป็นส่วนของ "การเงิน" */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  const has = (href: string) => items.some((i) => i.href === href);
  let path = pathname.startsWith("/payments") ? "/invoices" : pathname;
  // รายจ่ายอยู่ใต้ "การเงิน" เมื่อไม่มีเมนูรายจ่ายแยก
  if (path.startsWith("/expenses") && !has("/expenses")) path = "/invoices";
  // บัญชีผู้ใช้อยู่ใต้ "ทีมงาน" · ใบเสนอราคาเปิดจากหน้าผู้เช่า
  if (path.startsWith("/users") && has("/staff")) path = "/staff";
  if (path.startsWith("/quotations") && has("/tenants")) path = "/tenants";
  let best: { href: string; len: number } | null = null;
  const under = (base: string) => (base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`));
  for (const { href, also } of items) {
    // ความยาวของ path ที่ตรง (ใช้เลือกเมนูที่เจาะจงที่สุด)
    const len = Math.max(...[href, ...(also ?? [])].map((b) => (under(b) ? b.length : -1)));
    if (len >= 0 && (!best || len > best.len)) best = { href, len };
  }
  return best?.href ?? null;
}

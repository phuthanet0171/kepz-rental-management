/**
 * เมนูของแอป: เปลี่ยนตามสิ่งที่กิจการปล่อยเช่า (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มี import ฝั่งเซิร์ฟเวอร์)
 *
 * - month = เช่ารายเดือนอย่างเดียว (หอพัก ห้องเก็บของ ที่จอด): สัญญา บิล ไม่มีการจอง
 * - short = เช่ารายวัน/ชั่วโมงอย่างเดียว (ชุด อุปกรณ์ รถ): การจองเป็นหลัก ไม่มีสัญญา/บิล
 * - both  = มีทั้งสองแบบ
 * เมนูที่ซ่อนยังเปิดได้จาก "เมนูอื่น" ในหน้าเมนู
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
  | "account"
  | "menu";

export type NavItem = { href: string; label: string; icon: IconKey };
export type Nav = {
  /** แถบข้างบนคอมและหน้าเมนู: กลุ่ม "งาน" */
  work: NavItem[];
  /** กลุ่ม "ตั้งค่ากิจการ" */
  manage: NavItem[];
  /** แถบล่างบนมือถือ (ไม่เกิน 5 ปุ่ม รวม "เมนู") */
  bottom: NavItem[];
  /** เมนูที่ไม่เกี่ยวกับกิจการนี้ (เปิดได้จากหน้าเมนู) */
  more: NavItem[];
};

/** คำเรียกตามประเภทกิจการ */
export function words(mode: RentalMode) {
  return mode === "month"
    ? { units: "ห้องและที่จอด", unitsShort: "ห้อง", people: "ผู้เช่า" }
    : { units: "รายการเช่า", unitsShort: "รายการเช่า", people: "ผู้เช่า" };
}

export function buildNav({ role, mode }: NavContext): Nav {
  const owner = role === "owner";
  const w = words(mode);
  const I = {
    home: { href: "/", label: "ภาพรวม", icon: "home" },
    today: { href: "/bookings", label: "การจอง", icon: "today" },
    units: { href: "/units", label: w.units, icon: "units" },
    people: { href: "/tenants", label: w.people, icon: "people" },
    contracts: { href: "/contracts", label: "สัญญาเช่า", icon: "contract" },
    money: { href: "/invoices", label: "รายรับรายจ่าย", icon: "money" },
    quotes: { href: "/quotations", label: "ใบเสนอราคา", icon: "quote" },
    reports: { href: "/reports", label: "รายงาน", icon: "report" },
    branches: { href: "/branches", label: "สาขา", icon: "branch" },
    expenses: { href: "/expenses", label: "รายจ่าย", icon: "expense" },
    staff: { href: "/staff", label: "พนักงาน", icon: "staff" },
    users: { href: "/users", label: "ผู้ใช้งาน", icon: "users" },
    settings: { href: "/settings", label: "ตั้งค่า", icon: "settings" },
  } satisfies Record<string, NavItem>;
  const menu: NavItem = { href: "/menu", label: "เมนู", icon: "menu" };
  const short = (it: NavItem, label: string): NavItem => ({ ...it, label });

  // เจ้าของ: "สาขา" อยู่ในงานประจำเสมอ (เข้าไปจัดการทุกอย่างของสาขานั้นได้ รวมถึงรายจ่าย)
  // รายจ่าย: รายเดือนเปิดจาก "รายรับรายจ่าย" (ใบวางบิล / ใบเสร็จ / รายจ่าย) · เช่าระยะสั้นไม่มีหน้านั้น จึงมีเมนูของตัวเอง
  const ownerWork: NavItem[] = owner ? (mode === "short" ? [I.expenses, I.branches] : [I.branches]) : [];
  const work: NavItem[] =
    mode === "short"
      ? [I.home, I.today, I.units, I.people, ...ownerWork]
      : mode === "month"
        ? [I.home, I.units, I.people, I.contracts, I.money, I.quotes, ...ownerWork]
        : [I.home, I.today, I.units, I.people, I.contracts, I.money, I.quotes, ...ownerWork];

  const manage: NavItem[] = owner ? [...(mode === "short" ? [] : [I.reports]), I.staff, I.users, I.settings] : [];

  const bottom: NavItem[] =
    mode === "short"
      ? [I.home, I.today, short(I.units, w.unitsShort), I.people, menu]
      : mode === "month"
        ? [I.home, short(I.units, w.unitsShort), I.people, I.money, menu]
        : [I.home, I.today, short(I.units, w.unitsShort), I.money, menu];

  const shown = new Set([...work, ...manage].map((i) => i.href));
  const all = [I.home, I.today, I.units, I.people, I.contracts, I.money, I.quotes, ...(owner ? [I.reports, I.branches] : [])];
  const more = all.filter((i) => !shown.has(i.href));

  return { work, manage, bottom, more };
}

/** href ที่ตรงกับหน้าปัจจุบันที่สุด (ยาวที่สุด) ในรายการ · ใบเสร็จและรายจ่ายนับเป็นส่วนของ "รายรับรายจ่าย" */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  let path = pathname.startsWith("/payments") ? "/invoices" : pathname;
  // รายจ่ายอยู่ใต้ "รายรับรายจ่าย" เมื่อไม่มีเมนูรายจ่ายแยก
  if (path.startsWith("/expenses") && !items.some((i) => i.href === "/expenses")) path = "/invoices";
  let best: string | null = null;
  for (const { href } of items) {
    const hit = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
    if (hit && (!best || href.length > best.length)) best = href;
  }
  return best;
}

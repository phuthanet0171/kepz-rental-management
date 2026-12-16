/**
 * เมนูของแอป: เปลี่ยนตามสิ่งที่กิจการปล่อยเช่า (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มี import ฝั่งเซิร์ฟเวอร์)
 *
 * - month = เช่ารายเดือนอย่างเดียว (หอพัก ห้องเก็บของ ที่จอด): สัญญา บิล ไม่มีการจอง
 * - short = เช่ารายวันอย่างเดียว (ชุด อุปกรณ์ รถ): การจองเป็นหลัก ไม่มีสัญญา/บิล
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
  | "history"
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
    money: { href: "/invoices", label: "การเงิน", icon: "money" },
    reports: { href: "/reports", label: "รายงาน", icon: "report" },
    branches: { href: "/branches", label: "สาขา", icon: "branch" },
    expenses: { href: "/expenses", label: "รายจ่าย", icon: "expense" },
    // พนักงาน + บัญชีผู้ใช้ รวมเป็นเมนูเดียว (สลับด้วยแท็บในหน้า)
    team: { href: "/staff", label: "ทีมงาน", icon: "staff" },
    settings: { href: "/settings", label: "ตั้งค่า", icon: "settings" },
    // ใครแก้อะไรเมื่อไร (เจ้าของเท่านั้น)
    audit: { href: "/settings/audit", label: "ประวัติการแก้ไข", icon: "history" },
  } satisfies Record<string, NavItem>;
  const menu: NavItem = { href: "/menu", label: "เมนู", icon: "menu" };
  const short = (it: NavItem, label: string): NavItem => ({ ...it, label });

  // เจ้าของ: "สาขา" อยู่ในงานประจำเสมอ (เข้าไปจัดการทุกอย่างของสาขานั้นได้ รวมถึงรายจ่าย)
  // รายจ่าย + รายงาน: รายเดือนเปิดจาก "การเงิน" (ใบวางบิล / ใบเสร็จ / รายจ่าย / รายงาน) · เช่าระยะสั้นไม่มีหน้านั้น จึงมีเมนูรายจ่ายของตัวเอง
  // ใบเสนอราคา: ปุ่มในหน้าผู้เช่า (ใช้ไม่บ่อย ไม่ต้องมีเมนูของตัวเอง)
  const ownerWork: NavItem[] = owner ? (mode === "short" ? [I.expenses, I.branches] : [I.branches]) : [];
  const work: NavItem[] =
    mode === "short"
      ? [I.home, I.today, I.units, I.people, ...ownerWork]
      : mode === "month"
        ? [I.home, I.units, I.people, I.contracts, I.money, ...ownerWork]
        : [I.home, I.today, I.units, I.people, I.contracts, I.money, ...ownerWork];

  const manage: NavItem[] = owner ? [I.team, I.settings, I.audit] : [];

  const bottom: NavItem[] =
    mode === "short"
      ? [I.home, I.today, short(I.units, w.unitsShort), I.people, menu]
      : mode === "month"
        ? [I.home, short(I.units, w.unitsShort), I.people, I.money, menu]
        : [I.home, I.today, short(I.units, w.unitsShort), I.money, menu];

  const shown = new Set([...work, ...manage].map((i) => i.href));
  // รายงานอยู่ในแท็บของ "การเงิน" แล้ว (ไม่ต้องขึ้นซ้ำใน "เมนูอื่น")
  if (shown.has(I.money.href)) shown.add(I.reports.href);
  const all = [I.home, I.today, I.units, I.people, I.contracts, I.money, ...(owner ? [I.reports, I.branches] : [])];
  const more = all.filter((i) => !shown.has(i.href));

  return { work, manage, bottom, more };
}

/** href ที่ตรงกับหน้าปัจจุบันที่สุด (ยาวที่สุด) ในรายการ · ใบเสร็จ รายจ่าย และรายงานนับเป็นส่วนของ "การเงิน" */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  const has = (href: string) => items.some((i) => i.href === href);
  let path = pathname.startsWith("/payments") ? "/invoices" : pathname;
  // รายจ่ายอยู่ใต้ "การเงิน" เมื่อไม่มีเมนูรายจ่ายแยก
  if (path.startsWith("/expenses") && !has("/expenses")) path = "/invoices";
  if (path.startsWith("/reports") && has("/invoices")) path = "/invoices";
  // บัญชีผู้ใช้อยู่ใต้ "ทีมงาน" · ใบเสนอราคาเปิดจากหน้าผู้เช่า
  if (path.startsWith("/users") && has("/staff")) path = "/staff";
  if (path.startsWith("/quotations") && has("/tenants")) path = "/tenants";
  let best: string | null = null;
  for (const { href } of items) {
    const hit = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
    if (hit && (!best || href.length > best.length)) best = href;
  }
  return best;
}

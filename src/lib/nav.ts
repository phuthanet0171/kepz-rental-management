/**
 * เมนูของแอป: เปลี่ยนตามสิ่งที่กิจการปล่อยเช่า (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มี import ฝั่งเซิร์ฟเวอร์)
 *
 * - month = เช่ารายเดือนอย่างเดียว (หอพัก ห้องเก็บของ ที่จอด): สัญญา บิล ไม่มีการจอง
 * - short = เช่ารายวันอย่างเดียว (ชุด อุปกรณ์ รถ): การจองเป็นหลัก ไม่มีสัญญา/บิล
 * - both  = มีทั้งสองแบบ: สัญญากับเช่ารายวันรวมเป็นเมนู "การเช่า" เดียว (สลับด้วยแท็บในหน้า)
 * เมนูที่ซ่อนยังเปิดได้จาก "เมนูอื่น" ในหน้าเมนู
 *
 * เมนูแบ่ง 2 กลุ่ม:
 * - งานของสาขา (ใช้ทุกวัน): ภาพรวม การเช่า ห้อง/ของ ผู้เช่า การเงิน พนักงาน · แสดงเฉพาะสาขาที่เลือกด้านบน
 * - ทั้งกิจการ: ภาพรวมทุกสาขา รายงาน ตั้งค่า
 * กิจการหลายสาขาที่ยังไม่เลือกสาขา (ดูภาพรวมทุกสาขา) เห็นแค่กลุ่ม "ทั้งกิจการ" แล้วกดเข้าสาขาจากหน้าภาพรวม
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
  /** มีหลายสาขา = มีตัวเลือกสาขาด้านบน */
  multi?: boolean;
  /** ชื่อสาขาที่เลือกทำงานอยู่ · null = ภาพรวมทุกสาขา */
  branchName?: string | null;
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
  /** ชื่อกลุ่ม: งานของสาขา (ชื่อสาขาที่เลือก) / ทั้งกิจการ */
  labels: { work: string; manage: string };
  /** แถบข้างบนคอมและหน้าเมนู: งานของสาขา */
  work: NavItem[];
  /** กลุ่ม "ทั้งกิจการ" (เจ้าของเท่านั้น) */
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
export const NAV_GROUP_LABEL = { work: "งานประจำ", manage: "ทั้งกิจการ" } as const;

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

export function buildNav({ role, mode, multi = false, branchName = null }: NavContext): Nav {
  const owner = role === "owner";
  // หลายสาขาแต่ยังไม่เลือก = หน้าภาพรวมทุกสาขา (เลือกสาขาก่อนถึงจะเห็นงานของสาขา)
  const overview = multi && !branchName;
  const w = words(mode);
  const I = {
    home: { href: "/", label: overview ? "ภาพรวมทุกสาขา" : multi ? "ภาพรวมสาขา" : "ภาพรวม", icon: "home" },
    // ออกจากสาขาไปดูภาพรวมทุกสาขา (ผ่าน /branch/all ที่ล้างสาขาที่เลือก)
    allBranches: { href: "/branch/all", label: "ภาพรวมทุกสาขา", icon: "branch" },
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
    // ข้อมูลพนักงาน (ประวัติ เงินเดือน OT) ของสาขา
    team: { href: "/staff", label: "พนักงาน", icon: "staff" },
    settings: { href: "/settings", label: "ตั้งค่า", icon: "settings" },
  } satisfies Record<string, NavItem>;
  const menu: NavItem = { href: "/menu", label: "เมนู", icon: "menu" };
  const short = (it: NavItem, label: string): NavItem => ({ ...it, label });

  // งานของสาขา: เรียงตามที่ใช้บ่อย · ใบเสนอราคาเป็นปุ่มในหน้าสัญญา/ผู้เช่า · เช่ารายวันอย่างเดียวไม่มีบิล: รายจ่ายอยู่ตรงนี้แทนการเงิน
  const rent = mode === "short" ? I.today : mode === "month" ? I.contracts : I.rentals;
  const work: NavItem[] = overview
    ? []
    : [I.home, rent, I.units, I.people, mode === "short" ? I.expenses : I.money, ...(owner ? [I.team] : [])];

  // ทั้งกิจการ (เจ้าของ): จัดการสาขาอยู่ในตัวเลือกสาขาด้านบน + หน้าตั้งค่า · ประวัติการแก้ไขเปิดจากหน้าตั้งค่า
  const manage: NavItem[] = owner ? [...(overview ? [I.home] : multi ? [I.allBranches] : []), I.reports, I.settings] : [];

  // แถบล่างมือถือที่แคบ: ใช้คำสั้น "ภาพรวม"
  const homeShort = short(I.home, "ภาพรวม");
  const bottom: NavItem[] = overview
    ? [homeShort, I.reports, I.settings, menu]
    : mode === "short"
      ? [homeShort, I.today, short(I.units, w.unitsShort), I.people, menu]
      : mode === "month"
        ? [homeShort, short(I.units, w.unitsShort), I.people, I.money, menu]
        : [homeShort, I.rentals, short(I.units, w.unitsShort), I.money, menu];

  const shown = new Set([...work, ...manage].flatMap((i) => [i.href, ...(i.also ?? [])]));
  const all = overview ? [] : [I.home, I.today, I.units, I.people, I.contracts, I.money];
  const more = all.filter((i) => !shown.has(i.href));

  const labels = { work: multi && branchName ? branchName : NAV_GROUP_LABEL.work, manage: NAV_GROUP_LABEL.manage };
  return { labels, work, manage, bottom, more };
}

/** href ที่ตรงกับหน้าปัจจุบันที่สุด (ยาวที่สุด) ในรายการ · ใบเสร็จและรายจ่ายนับเป็นส่วนของ "การเงิน" */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  const has = (href: string) => items.some((i) => i.href === href);
  let path = pathname.startsWith("/payments") ? "/invoices" : pathname;
  // รายจ่ายอยู่ใต้ "การเงิน" เมื่อไม่มีเมนูรายจ่ายแยก
  if (path.startsWith("/expenses") && !has("/expenses")) path = "/invoices";
  // บัญชีผู้ใช้อยู่ใต้ "พนักงาน" · ใบเสนอราคาเปิดจากหน้าผู้เช่า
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

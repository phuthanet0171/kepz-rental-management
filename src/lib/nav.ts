/**
 * เมนูของแอป: เปลี่ยนตามสิ่งที่กิจการปล่อยเช่า (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มี import ฝั่งเซิร์ฟเวอร์)
 *
 * วิธีเช่า (flows) มี 3 แบบ แบ่งตาม สถานที่ / สิ่งของ:
 * - month   = สถานที่รายเดือน (หอพัก ห้องเก็บของ ที่จอด): สัญญา บิล
 * - daily   = สถานที่รายวัน (แผงตลาด): เก็บค่าเช่ารายวัน ได้ใบเสร็จทันที
 * - booking = สิ่งของ (รถ ชุด เครื่องประดับ อุปกรณ์): จอง ส่งของ รับคืน
 * มีแบบเดียว = เมนูตรงไปหน้านั้น · หลายแบบ = เมนู "การเช่า" เดียว สลับด้วยแท็บ สถานที่ / สิ่งของ ในหน้า
 * mode (เดิม) ยังใช้กับคำเรียกและหน้าภาพรวม: short = จองสิ่งของอย่างเดียว · both = มีการจองและอย่างอื่น
 * เมนูที่ซ่อนยังเปิดได้จาก "เมนูอื่น" ในหน้าเมนู
 *
 * เมนูแบ่ง 2 กลุ่ม:
 * - งานของสาขา (ใช้ทุกวัน): ภาพรวม การเช่า ห้อง/ของ ผู้เช่า การเงิน รายจ่าย พนักงาน · แสดงเฉพาะสาขาที่เลือกด้านบน
 * - ทั้งกิจการ: ภาพรวมทุกสาขา (+ รายจ่ายรวมทุกสาขา) รายงาน ตั้งค่า
 * กิจการหลายสาขาที่ยังไม่เลือกสาขา (ดูภาพรวมทุกสาขา) เห็นแค่กลุ่ม "ทั้งกิจการ" แล้วกดเข้าสาขาจากหน้าภาพรวม
 */

export type RentalMode = "month" | "short" | "both";
export type Role = "owner" | "staff";
/** month = สัญญารายเดือน · daily = เก็บค่าเช่ารายวันของสถานที่ · booking = จองสิ่งของ */
export type Flows = { month: boolean; daily: boolean; booking: boolean };
/** มีสถานที่ / สิ่งของ ให้เช่าไหม */
export type Kinds = { place: boolean; thing: boolean };
export type NavContext = {
  role: Role;
  mode: RentalMode;
  /** วิธีเช่าที่กิจการนี้มี (ไม่ระบุ = เดาจาก mode แบบเดิม) */
  flows?: Flows;
  kinds?: Kinds;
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

/** วิธีเช่าที่มี: ใช้ค่าจากฐานข้อมูล ไม่มี = เดาจาก mode แบบเดิม */
export function flowsOf(ctx: Pick<NavContext, "mode" | "flows">): Flows {
  return ctx.flows ?? { month: ctx.mode !== "short", daily: false, booking: ctx.mode !== "month" };
}

/**
 * คำเรียกตามประเภทกิจการ
 * ไม่ใช้คำว่า "รายการเช่า" กับของ/ห้อง เพราะฟังเหมือนรายการที่มีคนมาเช่า (ซ้อนกับการจอง/สัญญา)
 * ระบุ kinds = เรียกตามกลุ่ม สถานที่ / สิ่งของ
 */
export function words(mode: RentalMode, kinds?: Kinds) {
  // ชื่อเมนูเดียวกันทั้งแถบข้างบนคอม แถบล่างบนมือถือ และหัวหน้า (สั้นพอสำหรับแถบล่าง)
  const w = (units: string) => ({ units, unitsShort: units, people: "ผู้เช่า" });
  // เจ้าของเลือก 20 ธ.ค. 2569: สถานที่อย่างเดียว = "ผังสถานที่" · สิ่งของอย่างเดียว = "คลังของเช่า" · มีทั้งสองแบบ = "ผังและของ"
  if (kinds) return w(kinds.place && kinds.thing ? "ผังและของ" : kinds.thing ? "คลังของเช่า" : "ผังสถานที่");
  return w(mode === "month" ? "ผังสถานที่" : mode === "short" ? "คลังของเช่า" : "ผังและของ");
}

/** คำเรียกตามสิ่งที่กิจการนี้ปล่อยเช่า (สถานที่ / สิ่งของ) */
export function wordsOf(ctx: Pick<NavContext, "mode" | "kinds">) {
  return words(ctx.mode, ctx.kinds);
}

export function buildNav({ role, mode, flows, kinds, multi = false, branchName = null }: NavContext): Nav {
  const owner = role === "owner";
  // หลายสาขาแต่ยังไม่เลือก = หน้าภาพรวมทุกสาขา (เลือกสาขาก่อนถึงจะเห็นงานของสาขา)
  const overview = multi && !branchName;
  const w = words(mode, kinds);
  const f = flowsOf({ mode, flows });
  const many = [f.month, f.daily, f.booking].filter(Boolean).length > 1;
  const I = {
    home: { href: "/", label: overview ? "ภาพรวมทุกสาขา" : multi ? "ภาพรวมสาขา" : "ภาพรวม", icon: "home" },
    // ออกจากสาขาไปดูภาพรวมทุกสาขา (ผ่าน /branch/all ที่ล้างสาขาที่เลือก)
    allBranches: { href: "/branch/all", label: "ภาพรวมทุกสาขา", icon: "branch" },
    // เช่ารายวัน: จอง → ส่งของ → รับคืน (แต่ละรายการยังเรียกว่า "การจอง")
    // ชื่อไม่ซ้ำกับ "เก็บค่าที่รายวัน" (เจ้าของเลือก 18 ธ.ค. 2569)
    today: { href: "/bookings", label: "เช่าของรายวัน", icon: "today" },
    units: { href: "/units", label: w.units, icon: "units" },
    people: { href: "/tenants", label: w.people, icon: "people" },
    contracts: { href: "/contracts", label: "สัญญาเช่า", icon: "contract" },
    // สถานที่รายวัน (แผงตลาด): เลือกแผง → ชื่อ → รับเงิน → ใบเสร็จ
    daily: { href: "/daily", label: "เก็บค่าที่รายวัน", icon: "today" },
    // มีหลายแบบ: เมนูเดียว แท็บ สถานที่ / สิ่งของ ในหน้า
    rentals: {
      href: f.month ? "/contracts" : f.daily ? "/daily" : "/bookings",
      label: "การเช่า",
      icon: "contract",
      also: ["/contracts", "/daily", "/bookings"],
    },
    // ไม่มีสัญญารายเดือน = ไม่มีบิล: การเงินเปิดที่ใบเสร็จ
    money: { href: f.month ? "/invoices" : "/payments", label: "การเงิน", icon: "money" },
    reports: { href: "/reports", label: "รายงาน", icon: "report" },
    branches: { href: "/branches", label: "สาขา", icon: "branch" },
    expenses: { href: "/expenses", label: "รายจ่าย", icon: "expense" },
    // ข้อมูลพนักงาน (ประวัติ เงินเดือน OT) ของสาขา
    team: { href: "/staff", label: "พนักงาน", icon: "staff" },
    settings: { href: "/settings", label: "ตั้งค่า", icon: "settings" },
  } satisfies Record<string, NavItem>;
  const menu: NavItem = { href: "/menu", label: "เมนู", icon: "menu" };
  const short = (it: NavItem, label: string): NavItem => ({ ...it, label });

  // งานของสาขา: เรียงตามที่ใช้บ่อย · ใบเสนอราคาเป็นปุ่มในหน้าสัญญา/ผู้เช่า · จองสิ่งของอย่างเดียวไม่มีบิล: ไม่มีเมนูการเงิน
  // รายจ่าย (รวมเงินเดือนพนักงาน) เป็นเมนูของตัวเองเสมอ (เจ้าของเท่านั้น) ไม่ซ่อนเป็นแท็บใต้การเงิน
  const rent = many ? I.rentals : f.booking ? I.today : f.daily ? I.daily : I.contracts;
  const onlyBooking = f.booking && !many;
  const onlyMonth = f.month && !many;
  const work: NavItem[] = overview
    ? []
    : [I.home, rent, I.units, I.people, ...(onlyBooking ? [] : [I.money]), ...(owner ? [I.expenses, I.team] : [])];

  // ทั้งกิจการ (เจ้าของ): จัดการสาขาอยู่ในตัวเลือกสาขาด้านบน + หน้าตั้งค่า · ประวัติการแก้ไขเปิดจากหน้าตั้งค่า
  // ภาพรวมทุกสาขา: เปิดรายจ่ายรวมได้ (ในหน้ามีปุ่มกรองทีละสาขา)
  const manage: NavItem[] = owner
    ? [...(overview ? [I.home, I.expenses] : multi ? [I.allBranches] : []), I.reports, I.settings]
    : [];

  // แถบล่างมือถือที่แคบ: ใช้คำสั้น "ภาพรวม"
  const homeShort = short(I.home, "ภาพรวม");
  const bottom: NavItem[] = overview
    ? [homeShort, I.reports, I.settings, menu]
    : onlyBooking
      ? [homeShort, short(I.today, "เช่าของ"), short(I.units, w.unitsShort), I.people, menu]
      : onlyMonth
        ? [homeShort, short(I.units, w.unitsShort), I.people, I.money, menu]
        : // ไม่เกิน 5 ช่อง (ตัวหนังสืออ่านง่ายบนจอ 320–375px) · ผู้เช่าไปอยู่หน้าเมนู
          // ค้นหาผู้เช่าได้จากปุ่มค้นหาด้านบน ยอดค้างดูที่การเงิน (20 ธ.ค. 2569 ชุด B)
          [homeShort, short(rent, rent === I.daily ? "เก็บค่าที่" : rent.label), short(I.units, w.unitsShort), I.money, menu];

  const shown = new Set([...work, ...manage].flatMap((i) => [i.href, ...(i.also ?? [])]));
  const all = overview ? [] : [I.home, ...(f.booking ? [I.today] : []), ...(f.daily ? [I.daily] : []), I.units, I.people, I.contracts, I.money];
  const more = all.filter((i) => !shown.has(i.href));

  const labels = { work: multi && branchName ? branchName : NAV_GROUP_LABEL.work, manage: NAV_GROUP_LABEL.manage };
  return { labels, work, manage, bottom, more };
}

/** href ที่ตรงกับหน้าปัจจุบันที่สุด (ยาวที่สุด) ในรายการ · ใบเสร็จและรายจ่ายนับเป็นส่วนของ "การเงิน" */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  const has = (href: string) => items.some((i) => i.href === href);
  let path = pathname.startsWith("/payments") && has("/invoices") ? "/invoices" : pathname;
  // ใบวางบิล/รายจ่ายอยู่ใต้ "การเงิน" ที่เปิดหน้าใบเสร็จ (กิจการที่ไม่มีสัญญารายเดือน)
  if ((path.startsWith("/invoices") || path.startsWith("/expenses")) && has("/payments") && !has("/expenses")) path = "/payments";
  // รายจ่ายอยู่ใต้ "การเงิน" เมื่อไม่มีเมนูรายจ่ายแยก
  if (path.startsWith("/expenses") && !has("/expenses") && has("/invoices")) path = "/invoices";
  // บัญชีผู้ใช้อยู่ใต้ "พนักงาน" · ใบเสนอราคาเปิดจากหน้าการเช่า/สัญญา
  if (path.startsWith("/users") && has("/staff")) path = "/staff";
  if (path.startsWith("/quotations")) path = "/contracts";
  let best: { href: string; len: number } | null = null;
  const under = (base: string) => (base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`));
  for (const { href, also } of items) {
    // ความยาวของ path ที่ตรง (ใช้เลือกเมนูที่เจาะจงที่สุด)
    const len = Math.max(...[href, ...(also ?? [])].map((b) => (under(b) ? b.length : -1)));
    if (len >= 0 && (!best || len > best.len)) best = { href, len };
  }
  return best?.href ?? null;
}

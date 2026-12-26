/**
 * ข้อมูลพนักงาน: ใช้งานจริงเก็บในฐานข้อมูล (ตาราง staff_members แยกตามกิจการ, 0024)
 * โหมดทดลองใช้ข้อมูลตัวอย่างในเครื่อง · ข้อมูลส่วนบุคคล หน้าที่ใช้ต้องเปิดได้เฉพาะเจ้าของ
 */
import { roundMoney } from "./money";

export type WorkHistory = { place: string; role: string; period: string };
export type OtEntry = { id: string; date: string; hours: number; rate: number; note: string };
export type Advance = { id: string; date: string; amount: number; reason: string; deductMonth: string };
export type AttendanceType = "absent" | "sick" | "personal" | "vacation" | "late";
export type Attendance = { id: string; date: string; type: AttendanceType; minutes: number; note: string };
export type Evaluation = { id: string; date: string; period: string; scores: Record<string, number>; comment: string };

export type Employee = {
  id: string;
  photo: string | null;
  firstName: string;
  lastName: string;
  nickname: string;
  position: string;
  nationality: string;
  age: number | null;
  address: string;
  idCardPhoto: string | null;
  history: WorkHistory[];
  startDate: string;
  /** สาขาที่ประจำ (null = ยังไม่ระบุ) · เงินเดือนที่กดจ่ายแล้วนับเป็นรายจ่ายของสาขานี้ */
  branchId?: string | null;
  salary: number;
  ot: OtEntry[];
  advances: Advance[];
  attendance: Attendance[];
  evaluations: Evaluation[];
  /** เดือนที่จ่ายเงินเดือนแล้ว เช่น "2026-11" */
  paidMonths: string[];
};

export const NATIONALITIES = ["ไทย", "เมียนมา", "ลาว", "กัมพูชา", "เวียดนาม"];

export const ATTENDANCE_LABEL: Record<AttendanceType, string> = {
  absent: "ขาดงาน",
  sick: "ลาป่วย",
  personal: "ลากิจ",
  vacation: "ลาพักร้อน",
  late: "มาสาย",
};

/** หัวข้อในแบบฟอร์มประเมิน (คะแนน 1–5) */
export const EVAL_CRITERIA = [
  { key: "responsibility", label: "ความรับผิดชอบต่องาน" },
  { key: "punctuality", label: "ความตรงต่อเวลา" },
  { key: "quality", label: "คุณภาพของงาน" },
  { key: "service", label: "การบริการผู้เช่า" },
  { key: "teamwork", label: "การทำงานร่วมกับผู้อื่น" },
  { key: "honesty", label: "ความซื่อสัตย์ ดูแลทรัพย์สิน" },
];

export const SCORE_LABEL = ["", "ต้องปรับปรุง", "พอใช้", "ดี", "ดีมาก", "ดีเยี่ยม"];

export const uid = () => Math.random().toString(36).slice(2, 10);

export function emptyEmployee(): Employee {
  return {
    id: uid(),
    photo: null,
    firstName: "",
    lastName: "",
    nickname: "",
    position: "",
    nationality: "ไทย",
    age: null,
    address: "",
    idCardPhoto: null,
    history: [
      { place: "", role: "", period: "" },
      { place: "", role: "", period: "" },
      { place: "", role: "", period: "" },
    ],
    startDate: "",
    branchId: null,
    salary: 0,
    ot: [],
    advances: [],
    attendance: [],
    evaluations: [],
    paidMonths: [],
  };
}

/** ค่าแรง OT ต่อชั่วโมงตั้งต้น: (เงินเดือน ÷ 30 ÷ 8) × 1.5 */
export function defaultOtRate(salary: number) {
  return roundMoney((salary / 30 / 8) * 1.5);
}

export const monthOf = (date: string) => date.slice(0, 7);

/**
 * สรุปเงินเดือนของเดือนหนึ่ง: เงินเดือน + OT − เบิกล่วงหน้าที่หักเดือนนี้
 * cost = ค่าจ้างทั้งเดือน (เงินเดือน + OT) ที่นับเป็นรายจ่ายของสาขา (เงินเบิกล่วงหน้าคือค่าจ้างส่วนที่จ่ายไปก่อน)
 */
export function payroll(e: Employee, month: string) {
  const ot = e.ot.filter((o) => monthOf(o.date) === month);
  const otHours = ot.reduce((a, o) => a + o.hours, 0);
  const otPay = ot.reduce((a, o) => a + o.hours * o.rate, 0);
  const advances = e.advances.filter((a) => a.deductMonth === month).reduce((a, x) => a + x.amount, 0);
  return {
    base: e.salary,
    otHours,
    otPay,
    advances,
    net: e.salary + otPay - advances,
    cost: roundMoney(e.salary + otPay),
    paid: e.paidMonths.includes(month),
  };
}

/** สาขาเดียวที่เปิดใช้งานอยู่ · มีหลายสาขาหรือไม่มีเลย = null (เดาแทนไม่ได้) */
export function onlyBranch(branches: { id: string; is_active: boolean }[]): string | null {
  const open = branches.filter((b) => b.is_active);
  return open.length === 1 ? open[0].id : null;
}

/**
 * พนักงานที่ยังไม่ระบุสาขา (หรือสาขาถูกลบไปแล้ว) = อยู่สาขาเดียวที่มี
 * ทุกหน้าต้องผ่านตัวนี้ ไม่งั้นเมนูพนักงานเห็น แต่หน้าสาขาไม่เห็น และค่าจ้างที่กดจ่ายไม่ลงรายจ่าย
 */
export function withBranch<T extends Pick<Employee, "branchId">>(e: T, branches: { id: string; is_active: boolean }[]): T {
  if (branches.some((b) => b.id === e.branchId)) return e;
  const only = onlyBranch(branches);
  return only ? { ...e, branchId: only } : e;
}

/** เริ่มงานแล้วในเดือนนั้น (ยังไม่เริ่มงาน = ยังไม่มีค่าจ้างของเดือนนั้น) */
export const employedIn = (e: Pick<Employee, "startDate">, month: string) => !e.startDate || e.startDate.slice(0, 7) <= month;

/** บันทึก/ยกเลิกว่าจ่ายค่าจ้างเดือนนั้นแล้ว */
export function withPaid(e: Employee, month: string, paid: boolean): Employee {
  const rest = e.paidMonths.filter((m) => m !== month);
  return { ...e, paidMonths: paid ? [...rest, month] : rest };
}

/**
 * ค่าจ้างทั้งทีมของเดือน: ใครได้เท่าไหร่ จ่ายแล้วหรือยัง
 * cost = ยอดที่ลงเป็นรายจ่าย (เงินเดือน + OT) · net = ยอดที่ต้องจ่ายจริงหลังหักเบิกล่วงหน้า
 */
export function teamPayroll(list: Employee[], month: string) {
  const rows = list.filter((e) => employedIn(e, month)).map((e) => ({ e, p: payroll(e, month) }));
  const paid = rows.filter((r) => r.p.paid);
  const sum = (xs: typeof rows, k: "cost" | "net") => roundMoney(xs.reduce((a, r) => a + r.p[k], 0));
  return {
    rows,
    cost: sum(rows, "cost"),
    paidCost: sum(paid, "cost"),
    /** ยังต้องจ่ายจริง (หักเบิกแล้ว) */
    dueNet: sum(rows.filter((r) => !r.p.paid), "net"),
    paidN: paid.length,
    n: rows.length,
  };
}

export function attendanceCount(e: Employee, month?: string) {
  const list = month ? e.attendance.filter((a) => monthOf(a.date) === month) : e.attendance;
  const c: Record<AttendanceType, number> = { absent: 0, sick: 0, personal: 0, vacation: 0, late: 0 };
  for (const a of list) c[a.type]++;
  return c;
}

export function fullName(e: Pick<Employee, "firstName" | "lastName">) {
  return `${e.firstName} ${e.lastName}`.trim();
}

/** ชื่อเล่นสั้นๆ ในวงกลม: เต็มคำถ้าไม่เกิน 4 ตัว ไม่งั้นตัวแรก (ข้ามสระหน้า เช่น เ แ โ) */
export function initials(name: string) {
  return name.length <= 4 ? name : (name.match(/[ก-ฮA-Za-z0-9]/)?.[0] ?? name[0]);
}

/* ===== เก็บในเครื่อง ===== */

const KEY = "kepz:staff";

/** สาขาตัวอย่างของโหมดทดลอง (รหัสคงที่ ตรงกับข้อมูลตัวอย่าง) */
const DEMO_BRANCHES = ["b0000001-0000-4000-8000-000000000001", "b0000001-0000-4000-8000-000000000002"];

/** ตัวอย่างสมมติ (ไม่ใช่ข้อมูลคนจริง) ใช้เฉพาะโหมดทดลอง */
export function sampleStaff(): Employee[] {
  return seed();
}

function seed(): Employee[] {
  const a = emptyEmployee();
  // รหัสคงที่: หน้าสาขา (เซิร์ฟเวอร์) กับหน้าพนักงาน (ในเครื่อง) อ้างถึงคนเดียวกันได้
  Object.assign(a, {
    id: "demo-1",
    firstName: "สมศรี",
    lastName: "ตัวอย่าง",
    nickname: "ศรี",
    position: "ผู้ดูแลหอพัก",
    age: 38,
    address: "99/1 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ",
    history: [
      { place: "อพาร์ตเมนต์ตัวอย่าง", role: "แม่บ้าน", period: "2560–2564" },
      { place: "ร้านอาหารตัวอย่าง", role: "พนักงานเสิร์ฟ", period: "2557–2560" },
      { place: "", role: "", period: "" },
    ],
    startDate: "2024-03-01",
    branchId: DEMO_BRANCHES[0],
    salary: 15000,
    ot: [
      { id: uid(), date: "2026-11-08", hours: 3, rate: defaultOtRate(15000), note: "ซ่อมท่อน้ำตึก A" },
      { id: uid(), date: "2026-11-22", hours: 2, rate: defaultOtRate(15000), note: "ตรวจห้องผู้เช่าย้ายออก" },
    ],
    advances: [{ id: uid(), date: "2026-11-15", amount: 2000, reason: "ค่ารักษาพยาบาล", deductMonth: "2026-11" }],
    attendance: [
      { id: uid(), date: "2026-11-04", type: "late", minutes: 20, note: "รถติด" },
      { id: uid(), date: "2026-11-18", type: "sick", minutes: 0, note: "มีใบรับรองแพทย์" },
    ],
    evaluations: [
      {
        id: uid(),
        date: "2026-06-30",
        period: "ครึ่งปีแรก 2569",
        scores: { responsibility: 5, punctuality: 4, quality: 4, service: 5, teamwork: 4, honesty: 5 },
        comment: "ดูแลผู้เช่าดีมาก ควรระวังเรื่องมาสาย",
      },
    ],
    paidMonths: ["2026-10"],
  });
  const b = emptyEmployee();
  Object.assign(b, {
    id: "demo-2",
    firstName: "ชาย",
    lastName: "ตัวอย่าง",
    nickname: "ชาย",
    position: "ช่างซ่อมบำรุง",
    nationality: "ลาว",
    age: 29,
    address: "12 หมู่ 3 ตำบลตัวอย่าง อำเภอตัวอย่าง นนทบุรี",
    startDate: "2025-07-15",
    branchId: DEMO_BRANCHES[1],
    salary: 13000,
    ot: [{ id: uid(), date: "2026-11-12", hours: 4, rate: defaultOtRate(13000), note: "เปลี่ยนสายไฟลานจอด" }],
    attendance: [{ id: uid(), date: "2026-11-25", type: "personal", minutes: 0, note: "ต่อวีซ่า" }],
  });
  return [a, b];
}

/** พนักงานตัวอย่าง 2 คนที่รุ่นก่อนใส่ให้ (อาจถูกบันทึกติดเครื่องไว้แล้วถ้าเคยแก้ข้อมูล) */
function isSample(e: Employee) {
  return e.lastName === "ตัวอย่าง" && (e.firstName === "สมศรี" || e.firstName === "ชาย") && /ตัวอย่าง/.test(e.address ?? "");
}

/** ใช้งานจริงเริ่มจากรายการว่าง · โหมดทดลองแสดงตัวอย่าง */
export function loadStaff({ demo = false } = {}): Employee[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw) as Employee[];
      if (demo) return list;
      const own = list.filter((e) => !isSample(e));
      if (own.length !== list.length) saveStaff(own);
      return own;
    }
  } catch {}
  return demo ? seed() : [];
}

/** ข้อมูลที่รุ่นก่อนเก็บไว้ในเบราว์เซอร์ (ไม่รวมตัวอย่าง) สำหรับให้เจ้าของเลือกนำเข้าบัญชี */
export function readLegacyStaff(): Employee[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = (JSON.parse(raw) as Employee[]).filter((e) => e && typeof e.id === "string" && !isSample(e));
    if (!list.length) localStorage.removeItem(KEY);
    return list;
  } catch {
    return [];
  }
}

export function clearLegacyStaff() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** บันทึกลงเครื่อง (โหมดทดลอง) คืน false เมื่อพื้นที่เต็ม (รูปใหญ่เกิน) */
export function saveStaff(list: Employee[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export { shrinkImage } from "./image";

import { classify, EXPLAIN } from "./app-errors";

type PgError = { message?: string; code?: string; details?: string | null; hint?: string | null; status?: number } | null | undefined;

/** "ทำรายการไม่สำเร็จ: <สาเหตุ> · <ทำอะไรต่อ>" */
function explained(fallback: string, code: Exclude<ReturnType<typeof classify>, "UNKNOWN">) {
  const e = EXPLAIN[code];
  return `${fallback}: ${e.title} — ${e.action}`;
}

/**
 * แปลงข้อผิดพลาดจาก Supabase / PostgreSQL เป็นข้อความภาษาไทยที่บอกว่าเกิดอะไรขึ้นและต้องทำอะไรต่อ
 * fallback = สิ่งที่กำลังทำ เช่น "บันทึกการจองไม่สำเร็จ" (ใช้นำหน้าคำอธิบาย)
 */
export function thaiError(err: PgError, fallback = "ทำรายการไม่สำเร็จ"): string {
  if (!err) return fallback;
  const msg = err.message ?? "";

  // ข้อความที่ฟังก์ชันในฐานข้อมูลส่งมาเป็นภาษาไทยอยู่แล้ว
  if (/[฀-๿]/.test(msg)) return msg;

  // ปัญหาระดับระบบ (สิทธิ์ตาราง ฐานข้อมูลเก่า เน็ต การเข้าสู่ระบบ Supabase ล่ม)
  const kind = classify(err);
  if (kind !== "UNKNOWN") return explained(fallback, kind);

  switch (err.code) {
    case "23505":
      if (msg.includes("branches_name_key")) return "มีสาขาชื่อนี้อยู่แล้ว ตั้งชื่ออื่น";
      if (msg.includes("units_branch_code_key")) return "รหัสห้องนี้มีอยู่แล้วในสาขานี้ ใช้รหัสอื่น";
      if (msg.includes("contracts_one_active_per_unit")) return "ห้องนี้มีสัญญาที่ใช้งานอยู่แล้ว สิ้นสุดสัญญาเดิมก่อน หรือเลือกห้องอื่น";
      if (msg.includes("unit_types_pkey")) return "อักษรหน้ารหัสนี้ถูกใช้กับของประเภทอื่นแล้ว ใช้อักษรอื่น";
      return `${fallback}: ข้อมูลนี้มีอยู่แล้วในระบบ (ซ้ำกับรายการเดิม)`;
    case "23P01":
      return "ช่วงเวลานี้ถูกจองไปแล้ว เลือกเวลาอื่นหรือของชิ้นอื่น";
    case "23503":
      return msg.includes("delete") || msg.includes("update")
        ? `${fallback}: ลบไม่ได้ เพราะข้อมูลนี้ถูกใช้อยู่ (เช่น มีสัญญา บิล หรือการจองที่อ้างถึง) ปิดใช้งานแทนการลบ`
        : `${fallback}: ไม่พบข้อมูลที่อ้างถึง อาจถูกลบไปแล้ว รีเฟรชหน้าแล้วลองใหม่`;
    case "23514":
      return `${fallback}: ข้อมูลไม่ถูกต้องตามเงื่อนไขของระบบ (เช่น ตัวเลขติดลบ วันสิ้นสุดก่อนวันเริ่ม) ตรวจสอบแล้วลองใหม่`;
    case "23502":
      return `${fallback}: กรอกข้อมูลไม่ครบ ตรวจช่องที่ต้องกรอกแล้วลองใหม่`;
    case "22P02":
    case "22003":
    case "22007":
    case "22008":
      return `${fallback}: รูปแบบข้อมูลไม่ถูกต้อง (ตัวเลขหรือวันที่) ตรวจสอบแล้วลองใหม่`;
    case "42501":
      // ถูกกฎ RLS ปฏิเสธ (มีสิทธิ์ตาราง แต่แถวนี้/การกระทำนี้ไม่อนุญาต)
      return `${fallback}: บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้ (บางอย่างทำได้เฉพาะ Owner หรือข้อมูลไม่ใช่ของกิจการคุณ)`;
    case "PGRST116":
      return `${fallback}: ไม่พบข้อมูล อาจถูกลบไปแล้ว รีเฟรชหน้าแล้วลองใหม่`;
    case "57014":
      return `${fallback}: ฐานข้อมูลใช้เวลานานเกินไป ลองใหม่อีกครั้ง`;
  }
  if (msg.includes("row-level security")) {
    return `${fallback}: บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้ (บางอย่างทำได้เฉพาะ Owner หรือข้อมูลไม่ใช่ของกิจการคุณ)`;
  }
  if (msg.includes("Invalid login credentials")) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (msg.includes("Email not confirmed")) return "บัญชีนี้ยังไม่ได้ยืนยันอีเมล เปิดอีเมลแล้วกดลิงก์ยืนยันก่อน";
  if (msg.includes("User is banned")) return "บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อเจ้าของกิจการ";
  if (/User already registered|already been registered/i.test(msg)) return "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบแทน หรือใช้อีเมลอื่น";
  if (/rate limit|too many requests/i.test(msg)) return "ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่";
  if (/Password should be/i.test(msg)) return "รหัสผ่านสั้นหรือง่ายเกินไป ใช้อย่างน้อย 8 ตัวอักษร";

  // ไม่รู้จัก: บอกรหัสไว้ให้ผู้ดูแลค้นสาเหตุ
  return `${fallback}: เกิดข้อผิดพลาดที่ไม่คาดคิด ลองใหม่อีกครั้ง${err.code ? ` (รหัส ${err.code})` : ""}`;
}

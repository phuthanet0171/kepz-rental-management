/**
 * แยกประเภทปัญหาแล้วอธิบายเป็นภาษาไทย ให้ผู้ใช้รู้ว่าเกิดอะไรขึ้นและต้องทำอะไรต่อ
 *
 * ฝั่งเซิร์ฟเวอร์: loadError() สร้าง error ที่มี digest แบบ "KEPZ:<รหัส>:<สุ่ม>"
 *   Next ส่ง digest นี้ไปถึงหน้า error (ข้อความ error จริงถูกซ่อนใน production)
 * หน้า error: explainDigest() แปลง digest กลับเป็นคำอธิบาย
 * Server Action: thaiError() ใน errors.ts ใช้ classify() ชุดเดียวกัน
 */

export type ErrorCode =
  | "DB_PERMISSION"
  | "DB_OUTDATED"
  | "NETWORK"
  | "SESSION"
  | "SERVICE_DOWN"
  | "CONFIG"
  | "UNKNOWN";

export type Explanation = {
  /** เกิดอะไรขึ้น (สั้น) */
  title: string;
  /** สาเหตุและผลที่ผู้ใช้เห็น */
  detail: string;
  /** ทำอะไรต่อ */
  action: string;
};

export const EXPLAIN: Record<ErrorCode, Explanation> = {
  DB_PERMISSION: {
    title: "ฐานข้อมูลยังตั้งค่าสิทธิ์ไม่ครบ",
    detail: "ระบบเชื่อมต่อฐานข้อมูลได้ แต่ฐานข้อมูลไม่อนุญาตให้อ่านหรือบันทึกข้อมูล ข้อมูลของคุณไม่ได้หาย",
    action: "แจ้งผู้ดูแลระบบ: เปิด Supabase > SQL Editor แล้วรันไฟล์ล่าสุดใน supabase/migrations (0022_explicit_grants.sql)",
  },
  DB_OUTDATED: {
    title: "ฐานข้อมูลยังไม่ได้อัปเดต",
    detail: "เว็บเป็นรุ่นใหม่ที่ต้องใช้ตารางหรือฟังก์ชันที่ฐานข้อมูลยังไม่มี ข้อมูลของคุณไม่ได้หาย",
    action: "แจ้งผู้ดูแลระบบ: รันไฟล์ SQL ล่าสุดใน supabase/migrations ที่ยังไม่ได้รัน ใน Supabase > SQL Editor",
  },
  NETWORK: {
    title: "เชื่อมต่อฐานข้อมูลไม่ได้",
    detail: "สัญญาณอินเทอร์เน็ตหรือการเชื่อมต่อไปยังเซิร์ฟเวอร์สะดุดชั่วคราว",
    action: "รอสักครู่แล้วกดลองใหม่ ถ้ายังไม่ได้ ตรวจสอบอินเทอร์เน็ต",
  },
  SESSION: {
    title: "การเข้าสู่ระบบหมดอายุ",
    detail: "ระบบยืนยันตัวตนของคุณไม่ได้ อาจเพราะเข้าสู่ระบบไว้นานเกินไปหรือออกจากระบบจากอีกเครื่อง",
    action: "ออกจากระบบแล้วเข้าสู่ระบบใหม่",
  },
  SERVICE_DOWN: {
    title: "ฐานข้อมูลไม่ตอบสนอง",
    detail: "Supabase (ที่เก็บข้อมูล) ไม่ตอบ อาจถูกหยุดชั่วคราวเพราะไม่มีการใช้งาน กำลังปรับปรุง หรือใช้งานเกินโควตา",
    action: "แจ้งผู้ดูแลระบบ: เปิดหน้า Dashboard ของ project ใน Supabase ถ้าขึ้น Paused ให้กด Restore",
  },
  CONFIG: {
    title: "ระบบยังตั้งค่าไม่ครบ",
    detail: "ค่าการเชื่อมต่อของเว็บ (Environment Variables) ไม่ครบหรือไม่ถูกต้อง",
    action: "แจ้งผู้ดูแลระบบ: ตรวจค่า SUPABASE ใน Vercel > Settings > Environment Variables แล้ว Redeploy",
  },
  UNKNOWN: {
    title: "เกิดข้อผิดพลาดที่ไม่คาดคิด",
    detail: "ระบบทำรายการนี้ไม่สำเร็จ และยังไม่รู้สาเหตุแน่ชัด",
    action: "กดลองใหม่ ถ้ายังเป็นอยู่ ส่งรหัสอ้างอิงด้านล่างให้ผู้ดูแลระบบ",
  },
};

type ErrLike = { message?: string; code?: string; status?: number; details?: string | null; hint?: string | null } | null | undefined;

/** แยกประเภทจาก error ของ Supabase / PostgreSQL / fetch */
export function classify(err: unknown): ErrorCode {
  const e = (err ?? {}) as ErrLike & { cause?: unknown; name?: string };
  const msg = `${e?.message ?? ""} ${e?.details ?? ""} ${e?.hint ?? ""} ${e?.name ?? ""}`;
  const code = e?.code ?? "";

  // ไม่มีสิทธิ์ระดับตาราง/ฟังก์ชัน (ยังไม่ได้ GRANT) ต่างจากถูกกฎ RLS ปฏิเสธ
  // Supabase เชื่อมต่อฐานข้อมูลไม่ได้ (ต้องเช็กก่อน "schema cache" ด้านล่าง)
  if (code === "PGRST002" || code === "PGRST000" || code === "PGRST001" || e?.status === 503 || e?.status === 540 || e?.status === 520) {
    return "SERVICE_DOWN";
  }
  if (/permission denied for (table|view|function|schema|sequence)/i.test(msg)) return "DB_PERMISSION";
  if (["PGRST204", "PGRST202", "PGRST205", "42P01", "42703", "42883"].includes(code) || /schema cache|does not exist/i.test(msg)) {
    return "DB_OUTDATED";
  }
  if (["PGRST301", "PGRST302", "PGRST303"].includes(code) || /JWT|jwt expired|invalid claim|refresh token/i.test(msg)) return "SESSION";
  if (/fetch failed|Failed to fetch|Load failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|network|timeout|socket/i.test(msg)) return "NETWORK";
  if (e?.cause) return classify(e.cause);
  return "UNKNOWN";
}

const PREFIX = "KEPZ:";

/**
 * error สำหรับโยนในหน้า/ส่วนประกอบฝั่งเซิร์ฟเวอร์เมื่อโหลดข้อมูลไม่สำเร็จ
 * ข้อความ (ภาษาไทย) อยู่ใน log ของเซิร์ฟเวอร์ · digest พาประเภทปัญหาไปถึงหน้า error
 */
export function loadError(what: string, cause: unknown): Error & { digest: string } {
  const code = classify(cause);
  const raw = cause && typeof cause === "object" ? JSON.stringify(cause) : String(cause);
  const err = new Error(`${what}ไม่สำเร็จ: ${EXPLAIN[code].title} · ${raw}`) as Error & { digest: string };
  err.digest = `${PREFIX}${code}:${Math.random().toString(36).slice(2, 10)}`;
  return err;
}

/**
 * error ที่หน้า error ได้รับ → คำอธิบาย
 * - มี digest ของเรา (KEPZ:...) = เซิร์ฟเวอร์แยกประเภทไว้แล้ว
 * - มี digest อื่น = เซิร์ฟเวอร์พัง (ข้อความถูกซ่อน) ใช้ digest ค้น log
 * - ไม่มี digest = พังในเบราว์เซอร์ ข้อความจริงอ่านได้ ใช้แยกประเภทและแสดงเป็นรายละเอียด
 */
export function explainError(error: unknown): Explanation & { code: ErrorCode; ref: string; technical: string } {
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  if (digest) return { ...explainDigest(digest), technical: "" };
  const code = classify(error);
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return { ...EXPLAIN[code], code, ref: "", technical: message.slice(0, 300) };
}

/** digest จากหน้า error → คำอธิบาย และรหัสอ้างอิงที่ใช้ค้น log */
export function explainDigest(digest: string | undefined): Explanation & { code: ErrorCode; ref: string } {
  if (digest?.startsWith(PREFIX)) {
    const [, code] = digest.split(":");
    if (code in EXPLAIN) return { ...EXPLAIN[code as ErrorCode], code: code as ErrorCode, ref: digest.split(":")[2] ?? "" };
  }
  return { ...EXPLAIN.UNKNOWN, code: "UNKNOWN", ref: digest ?? "" };
}

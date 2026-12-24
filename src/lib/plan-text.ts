/**
 * ขนาดตัวหนังสือบนช่องของผัง: คิดจากขนาดช่องจริงบนจอ (px) และความยาวข้อความ
 * กติกา: อ่านออกเท่านั้นถึงแสดง · รหัสสำคัญสุด ชื่อผู้เช่าและวันหมดสัญญาขึ้นเมื่อช่องใหญ่พอ
 * ช่องเล็กมาก (ย่อดูทั้งผัง) = ไม่แสดงข้อความ เหลือสีบอกสถานะ ไม่ใช่ตัวหนังสือจิ๋วที่ถูกตัด
 */

/** เล็กสุดที่ยอมให้แสดง */
export const MIN_CODE = 11;
/** ช่องแคบตอนดูทั้งผังบนมือถือ: รหัสสั้นยอมลงถึงขนาดนี้ ดีกว่าช่องเปล่าไม่รู้ว่าห้องไหน (กด "ขยาย" ได้) */
export const MIN_TIGHT = 10;
/** ชื่อผู้เช่า / วันหมดสัญญา */
const SUB = 12;
const LINE = 1.2;
/** กว้างเฉลี่ยของตัวหนังสือหนา 1 ตัว เทียบกับขนาดตัวหนังสือ */
const CHAR = 0.64;

/** จำนวนตัวที่กินความกว้างจริง (ไม่นับสระบน/ล่างและวรรณยุกต์) */
export const visibleLength = (s: string) => s.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, "").length;

/**
 * ตัวหนังสือใหญ่สุดที่ลงในกล่อง w×h ได้ (ไม่เกิน max) · ยาวเกินบรรทัดเดียว = ขึ้นหลายบรรทัดที่ขนาดอ่านออก
 * ลงไม่ได้เลย = null
 */
export function fitFont(text: string, w: number, h: number, max: number): number | null {
  const n = visibleLength(text.trim());
  if (!n || w <= 0) return null;
  const one = Math.floor(Math.min(max, w / (n * CHAR), h / LINE) * 2) / 2;
  // รหัสสั้นบรรทัดเดียวพออ่านแล้ว
  if (one >= Math.min(13, max)) return one;
  // รหัสยาว: ลองขึ้นหลายบรรทัด (คำที่ยาวสุดต้องไม่ถูกหั่นกลางคำ)
  const word = Math.max(...text.trim().split(/\s+/).map(visibleLength));
  for (const f of [13, 12, MIN_CODE]) {
    if (f > max || word * CHAR * f > w) continue;
    if (Math.ceil((n * CHAR * f) / w) * f * LINE <= h) return Math.max(f, one);
  }
  return one >= MIN_CODE ? one : null;
}

/** ตัวหนังสือรหัสใหญ่สุดของช่องขนาดนี้ */
export const codeMax = (w: number, h: number) => Math.max(MIN_CODE, Math.min(18, Math.min(w, h) * 0.36));

export type TileText = { code: number | null; name: number | null; exp: number | null };

/** ช่องแคบ (ย่อดูทั้งผังบนมือถือ): ขอบบางลงและไม่เว้นข้าง ให้รหัสยังอ่านได้ */
export const isTight = (w: number) => w < 34;
/** ความกว้างที่เหลือให้ตัวหนังสือ หลังหักขอบช่องและที่ว่างข้าง */
export const textRoom = (w: number) => w - (isTight(w) ? 2 : 8);

/** ข้อความที่ลงในช่องได้ (w×h = ขนาดช่องรวมขอบ) */
export function tileText(code: string, w: number, h: number, has: { name: boolean; exp: boolean }): TileText {
  const iw = textRoom(w);
  const ih = h - 6;
  const sub = SUB * 1.4;
  // ชื่อ: กว้างพออ่านได้อย่างน้อยชื่อหน้า · วันหมดสัญญา: "Exp 20 ต.ค. 70" ต้องไม่ถูกตัด
  const name = has.name && iw >= 72 && ih >= 13 * LINE + sub;
  const exp = has.exp && iw >= 84 && ih >= 13 * LINE + sub * (name ? 2 : 1);
  // ช่องเล็กบนคอม: รหัสไม่ชิดขอบเกินไป
  const max = codeMax(w, h);
  const full = fitFont(code, iw, ih - (name ? sub : 0) - (exp ? sub : 0), max);
  if (full) return { code: full, name: name ? SUB : null, exp: exp ? SUB : null };
  // รหัสยาวจนไม่เหลือที่ให้ชื่อ: รหัสมาก่อนเสมอ
  const code1 = fitFont(code, iw, ih, max);
  if (code1 || !isTight(w)) return { code: code1, name: null, exp: null };
  const tiny = Math.floor(Math.min(MIN_CODE, iw / (visibleLength(code.trim()) * CHAR), ih / LINE) * 2) / 2;
  return { code: tiny >= MIN_TIGHT ? tiny : null, name: null, exp: null };
}

/** ชื่อบนช่องแคบ: ตัดคำนำหน้า "คุณ" ออก เหลือที่ให้ชื่อจริง */
export const tileName = (s: string) => s.replace(/^คุณ\s*(?=\S{2})/, "");

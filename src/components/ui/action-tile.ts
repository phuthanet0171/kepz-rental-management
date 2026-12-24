/**
 * ปุ่มรองที่เรียงเท่ากันเป็นแถว: มือถือไอคอนอยู่บนชื่อสั้นๆ (4 ปุ่มพอดีจอแคบ) · จอกว้างเป็นปุ่มแนวนอน
 * ใช้คู่กับ ACTION_TILES ที่ห่อข้างนอก (แบ่งช่องเท่ากันตามจำนวนปุ่ม)
 */
export const ACTION_TILE =
  "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-1 text-center text-xs font-semibold text-ink transition hover:border-ink/30 hover:bg-canvas active:scale-[0.98] sm:min-h-11 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm [&_svg]:size-5 [&_svg]:shrink-0 sm:[&_svg]:size-4";
export const ACTION_TILES = "grid auto-cols-fr grid-flow-col gap-2";

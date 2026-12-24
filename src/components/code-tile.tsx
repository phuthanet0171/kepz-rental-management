import clsx from "clsx";

/** รหัสที่ยาวเกินช่อง (ร้านที่ตั้งเป็นรุ่น + ทะเบียน) ใช้คำแรกแทน · รหัสเต็มต้องแสดงที่อื่นในแถว */
export const isLongCode = (code: string) => code.length > 7;

/** ช่องรหัสหน้าแถวรายการ: กว้างเท่ากันทุกแถว ตัวหนังสือไม่ล้นไม่ว่ารหัสยาวแค่ไหน */
export function CodeTile({ code, className }: { code: string; className?: string }) {
  const first = code.split(/\s+/)[0];
  const text = isLongCode(code) ? (first.length > 6 ? `${first.slice(0, 5)}…` : first) : code;
  return (
    <span
      title={code}
      className={clsx(
        "grid h-11 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-soft px-1 font-bold whitespace-nowrap",
        text.length <= 4 ? "text-[15px]" : "text-xs tracking-tight",
        className,
      )}
    >
      {text}
    </span>
  );
}

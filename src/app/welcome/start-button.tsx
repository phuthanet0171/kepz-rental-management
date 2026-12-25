import clsx from "clsx";
import { ShinyButton } from "@/components/ui/shiny-button";
import { SIGNUP_OPEN, START_HREF } from "@/lib/features";

/**
 * ปุ่มเริ่มใช้งานของหน้าแรก (ส่วนบนสุดและท้ายหน้าใช้ตัวเดียวกัน)
 * ปุ่มดำเรียบ + เส้นแสงสีรุ้งบางๆ วิ่งรอบขอบ เหมือนกันทุกแพลตฟอร์ม (ดู .shiny-hero และ .rainbow-glow ใน globals.css)
 * block = ปุ่มกว้างเต็มกล่อง (ท้ายหน้าบนมือถือ)
 */
export function StartButton({ className, block }: { className?: string; block?: boolean }) {
  return (
    <span className={clsx("rainbow-glow", className)}>
      <ShinyButton href={START_HREF} className={clsx("shiny-hero", block && "w-full")}>
        {SIGNUP_OPEN ? "เริ่มใช้ฟรี" : "เริ่มใช้งาน Kepz"}
      </ShinyButton>
    </span>
  );
}

import clsx from "clsx";
import { ShinyButton } from "@/components/ui/shiny-button";
import { START_HREF } from "@/lib/features";

/**
 * ปุ่ม "เริ่มใช้งาน" ของหน้าแรก ใช้ได้ทั้งคนใหม่และคนที่มีบัญชีแล้ว (ส่วนบนสุดและท้ายหน้าใช้ตัวเดียวกัน)
 * ปุ่มดำเรียบ + เส้นแสงสีรุ้งบางๆ วิ่งรอบขอบ เหมือนกันทุกแพลตฟอร์ม (ดู .shiny-hero และ .rainbow-glow ใน globals.css)
 * block = ปุ่มกว้างเต็มกล่อง (ท้ายหน้าบนมือถือ)
 */
export function StartButton({ className, block }: { className?: string; block?: boolean }) {
  return (
    <span className={clsx("rainbow-glow", className)}>
      <ShinyButton href={START_HREF} className={clsx("shiny-hero", block && "w-full")}>
        เริ่มใช้งาน
      </ShinyButton>
    </span>
  );
}

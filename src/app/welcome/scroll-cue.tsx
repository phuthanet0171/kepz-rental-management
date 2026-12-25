"use client";

import clsx from "clsx";
import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";

/** "เลื่อนลง" ตัวเล็กบรรทัดเดียวติดขอบล่างจอ (เจ้าของขอให้เล็กและไม่เกะกะ) เห็นได้โดยไม่ต้องเลื่อน แล้วค่อยๆ หายเมื่อเริ่มเลื่อน */
export function ScrollCue() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onScroll = () => setHidden(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <a
      href="#how"
      data-opening="cue"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      className={clsx(
        // จอเตี้ยมาก (มือถือแนวนอน): ซ่อน เพราะการ์ดเลยขอบล่างอยู่แล้ว จะทับกัน
        "fixed bottom-1.5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 px-4 py-2.5 text-[11px] leading-none font-medium text-ink/55 transition-[opacity,translate] duration-500 hover:text-ink [@media(max-height:480px)]:hidden",
        hidden && "pointer-events-none translate-y-4 opacity-0",
      )}
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      เลื่อนลง
      <ArrowDown className="nudge-down size-3" strokeWidth={2.25} />
    </a>
  );
}

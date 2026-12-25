import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Cloud } from "@/components/gate-scene";

/**
 * โครงหน้าลืมรหัสผ่าน / ตั้งรหัสผ่านใหม่: ฟอร์มเป็นจดหมายในซอง พื้นเหลือง (เจ้าของเลือก 25 ธ.ค. 2569 ให้ต่างจากหน้าเข้าสู่ระบบ และไม่ใส่หมาแมว มีแค่ก้อนเมฆ)
 * data-letter ในฟอร์ม (forgot-form.tsx) สั่งซองบินออกและบินกลับ · ภาพเคลื่อนไหวอยู่ใน app/letter.css
 */
export function LetterShell({ children }: { children: ReactNode }) {
  return (
    // overflow-clip: ตอนซองบินออกนอกจอ เบราว์เซอร์เลื่อนตามช่องที่โฟกัสไม่ได้
    <div className="flex min-h-dvh flex-col overflow-clip bg-brand">
      <header className="flex items-center justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:px-11 lg:pt-8">
        <Link href="/welcome" className="-my-2 py-2 text-2xl font-bold tracking-tight lg:text-[1.7rem]" aria-label="Kepz หน้าแรก">
          kepz<span className="text-white">.</span>
        </Link>
        <Link
          href="/welcome"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ink/[0.07] px-3.5 text-sm font-semibold text-ink/75 transition hover:bg-ink hover:text-brand"
        >
          <ArrowLeft className="size-4" /> หน้าแรก
        </Link>
      </header>

      <main className="relative grid flex-1 grid-cols-[minmax(0,1fr)] place-items-center px-4 py-6">
        <div aria-hidden>
          <Cloud className="top-1 left-[52%] w-20 lg:top-[16%] lg:left-[9%] lg:w-40" />
          <Cloud className="right-[2%] bottom-0 w-24 [animation-delay:-3s] lg:right-[8%] lg:bottom-[24%] lg:w-52" />
        </div>
        <div className="letter relative w-full max-w-[26rem] px-3 pb-11 lg:max-w-[30rem]">
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-56 rounded-[1.4rem] border-4 border-ink bg-[#f0dc94]" />
          <div className="relative rounded-t-[1.2rem] border-4 border-b-0 border-ink bg-white px-5 pt-6 pb-24 lg:px-8 lg:pt-8">{children}</div>
          {/* ด้านหน้าซอง: ยืดตามความกว้าง เส้นขอบหนาเท่าเดิม */}
          <svg aria-hidden viewBox="0 0 400 104" preserveAspectRatio="none" className="pointer-events-none absolute bottom-0 left-0 h-30 w-full overflow-visible">
            <path
              d="M2 2L186 66q14 5 28 0L398 2V84q0 18-18 18H20Q2 102 2 84z"
              fill="#fff6cc"
              stroke="#111"
              strokeWidth="4"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span aria-hidden className="absolute bottom-3.5 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full bg-ink text-2xl leading-none font-bold text-white">
            <span>
              k<span className="text-brand">.</span>
            </span>
          </span>
        </div>
      </main>

      <p className="pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm text-ink/75">
        <Link href="/privacy" className="inline-flex min-h-11 items-center underline decoration-ink/30 decoration-2 underline-offset-4 hover:text-ink">
          นโยบายความเป็นส่วนตัว
        </Link>
      </p>
    </div>
  );
}

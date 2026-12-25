"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { PrivacyContent } from "./privacy-content";
import { Sheet } from "./ui/client";

/** ช่องยอมรับนโยบาย (name="accept_privacy"): อ่านได้ในหน้าต่าง ไม่ต้องออกจากหน้า (ที่กรอกไว้ไม่หาย) */
export function PrivacyAccept({ accepted, onChange, missing }: { accepted: boolean; onChange: (v: boolean) => void; missing: boolean }) {
  return (
    <div
      className={clsx(
        "flex items-start gap-3 rounded-2xl py-2 transition",
        missing && "bg-bad-soft px-3.5 ring-1 ring-bad/40",
      )}
    >
      {/* พื้นที่แตะรอบช่องติ๊ก 44px */}
      <label className="-m-3 grid size-11 shrink-0 cursor-pointer place-items-center">
      <input
        id="accept-privacy"
        name="accept_privacy"
        type="checkbox"
        checked={accepted}
        onChange={(e) => onChange(e.target.checked)}
        aria-label="ยอมรับนโยบายความเป็นส่วนตัว"
        className="size-5.5 shrink-0 accent-ink"
      />
      </label>
      <p className="text-sm leading-relaxed">
        <label htmlFor="accept-privacy" className="cursor-pointer">
          ฉันอ่านและยอมรับ
        </label>{" "}
        <Sheet
          trigger="นโยบายความเป็นส่วนตัว"
          triggerClassName="-my-1 inline py-1 font-semibold text-ink underline decoration-brand decoration-2 underline-offset-4"
          title="นโยบายความเป็นส่วนตัว"
          description="Kepz เก็บและดูแลข้อมูลของคุณอย่างไร"
        >
          {(close) => (
            <>
              <PrivacyContent compact />
              <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-surface px-5 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    onChange(true);
                    close();
                  }}
                  className="btn btn-primary h-12 w-full text-base"
                >
                  <Check className="size-5" /> อ่านแล้ว ยอมรับ
                </button>
              </div>
            </>
          )}
        </Sheet>
        {missing && <span className="mt-1 block text-bad">ติ๊กยอมรับก่อนไปต่อ</span>}
      </p>
    </div>
  );
}

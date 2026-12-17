"use client";

import clsx from "clsx";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

/** ความแข็งของรหัสผ่าน 0–3 (บอกระหว่างพิมพ์ ไม่ต้องรอกดบันทึก) */
export function passwordScore(pw: string): 0 | 1 | 2 | 3 {
  if (pw.length < 8) return 0;
  let s = 1;
  if (/\d/.test(pw) && /[a-zA-Zก-๙]/.test(pw)) s++;
  if (pw.length >= 12 || /[^a-zA-Z0-9ก-๙]/.test(pw)) s++;
  return Math.min(s, 3) as 1 | 2 | 3;
}

const LEVEL = [
  { text: "สั้นไป ต้องอย่างน้อย 8 ตัว", bar: "bg-bad", color: "text-bad" },
  { text: "พอใช้ · ใส่ตัวเลขผสมตัวอักษรจะดีขึ้น", bar: "bg-warn", color: "text-warn" },
  { text: "ดี", bar: "bg-ok", color: "text-ok" },
  { text: "แข็งแรงมาก", bar: "bg-ok", color: "text-ok" },
];

/**
 * ช่องตั้งรหัสผ่านใหม่ + ยืนยัน: ปุ่มตา (เริ่มที่ซ่อน) · แถบความแข็งระหว่างพิมพ์ · บอกทันทีว่ารหัสสองช่องตรงกันไหม
 */
export function NewPasswordFields({ name = "password", confirmName = "confirm" }: { name?: string; confirmName?: string }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const score = passwordScore(pw);
  const lv = LEVEL[score];
  const type = show ? "text" : "password";
  const common = { autoComplete: "new-password", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="label">รหัสผ่านใหม่</span>
        <span className="relative block">
          <input
            {...common}
            name={name}
            type={type}
            minLength={8}
            required
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            aria-describedby="pw-strength"
            className="input pr-12"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted hover:text-ink"
            aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            aria-pressed={show}
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </span>
        {pw.length > 0 && (
          <span id="pw-strength" className="mt-2 block" aria-live="polite">
            <span className="flex gap-1">
              {[1, 2, 3].map((i) => (
                <span key={i} className={clsx("h-1.5 flex-1 rounded-full transition-colors", i <= Math.max(score, 1) ? lv.bar : "bg-line")} />
              ))}
            </span>
            <span className={clsx("mt-1 block text-xs font-medium", lv.color)}>{lv.text}</span>
          </span>
        )}
      </label>
      <label className="block">
        <span className="label">ยืนยันรหัสผ่านใหม่</span>
        <input
          {...common}
          name={confirmName}
          type={type}
          minLength={8}
          required
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          aria-invalid={again.length >= pw.length && again.length > 0 && again !== pw ? true : undefined}
          className="input"
        />
        {again.length > 0 && (
          <span className={clsx("mt-1.5 block text-xs font-medium", again === pw ? "text-ok" : "text-bad")}>
            {again === pw ? "✓ รหัสผ่านตรงกัน" : "รหัสผ่านยังไม่ตรงกัน"}
          </span>
        )}
      </label>
    </div>
  );
}

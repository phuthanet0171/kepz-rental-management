"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { CatFace, CowCatFace, DogFace, Paw, PoodleFace } from "@/components/pets";

/** สลับแบบทุกกี่วินาที (เฉพาะตอนเปิดหน้าอยู่) · เล่น 1 รอบราว 6 วินาที */
const AGAIN = 15;

/** ขอบขาวบางๆ รอบตัว: ขนดำของแมวจะได้ไม่จมไปกับแถบดำ */
const RIM = { line: 2.6, outline: "#fff" };

function Paws({ pet, two }: { pet: "cat" | "dog"; two: boolean }) {
  return (
    <span className={`kz-paws kz-${pet}`}>
      {[0, 1].map((i) => (
        <svg key={i} viewBox="0 0 24 20">
          <Paw pet={two ? (pet === "cat" ? "cow" : "poodle") : pet} />
        </svg>
      ))}
    </span>
  );
}

function Pet({ pet, two }: { pet: "cat" | "dog"; two: boolean }) {
  const Face = two ? (pet === "cat" ? CowCatFace : PoodleFace) : pet === "cat" ? CatFace : DogFace;
  return (
    <span className={`kz-pet kz-${pet}`}>
      <span className="kz-up">
        <span className="kz-nod">
          <svg viewBox="0 0 100 92">
            <Face {...(two ? RIM : {})} />
          </svg>
        </span>
      </span>
    </span>
  );
}

/**
 * โลโก้มุมบนของแอป มี 2 แบบ สลับกันทุก 15 วินาที (แตะโลโก้ = เล่นแบบถัดไปเลย) · ปิดภาพเคลื่อนไหวในเครื่อง = โลโก้นิ่ง
 *   แบบ 1 แมวส้มกับหมาน้ำตาล: จุดเหลืองเด้งบนตัวอักษร สองตัวโหม่งส่งกันไปมา (src/app/logo-play.css)
 *   แบบ 2 แมวขาวดำกับพุดเดิ้ล: โยนตัว e กับ z สลับที่ แล้วโยนกลับ (src/app/logo-play-2.css)
 * ตำแหน่งเป็น em ใช้ได้ทุกขนาด
 */
export function LogoPlay({ className }: { className?: string }) {
  const [run, setRun] = useState(0);
  const two = run % 2 === 1;
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setRun((n) => n + 1);
    }, AGAIN * 1000);
    return () => clearInterval(id);
  }, [run]);
  return (
    <span className={className} onClick={() => setRun((n) => n + 1)}>
      <span className="sr-only">kepz.</span>
      {/* key ใหม่ = เริ่มเล่นใหม่ตั้งแต่ต้น */}
      <span key={run} aria-hidden className={clsx("kz", two && "kz-two")}>
        <Pet pet="cat" two={two} />
        <Pet pet="dog" two={two} />
        {["k", "e", "p", "z"].map((c) => (
          <span key={c} className={`kz-l kz-${c}`}>
            {c}
          </span>
        ))}
        <Paws pet="cat" two={two} />
        <Paws pet="dog" two={two} />
        <span className="kz-x">
          <span className="kz-y">
            <span className="kz-ball" />
          </span>
        </span>
      </span>
    </span>
  );
}

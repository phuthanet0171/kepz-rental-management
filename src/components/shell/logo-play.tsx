"use client";

import { useEffect, useState } from "react";
import { CatFace, DogFace, Paw } from "@/components/pets";

/** เล่นซ้ำเองทุกกี่วินาที (เฉพาะตอนเปิดหน้าอยู่) · เล่น 1 รอบราว 6 วินาที */
const AGAIN = 45;

function Paws({ pet }: { pet: "cat" | "dog" }) {
  return (
    <span className={`kz-paws kz-${pet}`}>
      {[0, 1].map((i) => (
        <svg key={i} viewBox="0 0 24 20">
          <Paw pet={pet} />
        </svg>
      ))}
    </span>
  );
}

function Pet({ pet }: { pet: "cat" | "dog" }) {
  return (
    <span className={`kz-pet kz-${pet}`}>
      <span className="kz-up">
        <span className="kz-nod">
          <svg viewBox="0 0 100 92">{pet === "cat" ? <CatFace /> : <DogFace />}</svg>
        </span>
      </span>
    </span>
  );
}

/**
 * โลโก้มุมบนของแอป: จุดเหลืองเด้งบนตัวอักษร แมวกับหมาโผล่มาโหม่งส่งกันไปมา แล้วเด้งกลับที่เดิม
 * เล่นตอนเปิดแอป ตอนแตะโลโก้ และทุก 45 วินาที · ปิดภาพเคลื่อนไหวในเครื่อง = โลโก้นิ่ง
 * จังหวะและตำแหน่งทั้งหมดอยู่ใน src/app/logo-play.css (หน่วย em ใช้ได้ทุกขนาด)
 */
export function LogoPlay({ className }: { className?: string }) {
  const [run, setRun] = useState(0);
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
      <span key={run} aria-hidden className="kz">
        <Pet pet="cat" />
        <Pet pet="dog" />
        {["k", "e", "p", "z"].map((c) => (
          <span key={c} className={`kz-l kz-${c}`}>
            {c}
          </span>
        ))}
        <Paws pet="cat" />
        <Paws pet="dog" />
        <span className="kz-x">
          <span className="kz-y">
            <span className="kz-ball" />
          </span>
        </span>
      </span>
    </span>
  );
}

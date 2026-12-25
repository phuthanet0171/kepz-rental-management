"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { ArtKey } from "./rental-art";
import { OPENING_KEY } from "./opening-script";

/** ทุกรูปมีการ์ดของตัวเองใต้ปุ่ม (tag-river.tsx) · รูปที่การ์ดอยู่กลางจอที่สุดบินไปลงการ์ด ที่เหลือกระจายออกนอกจอ */
const PHOTOS: ArtKey[] = [
  "parking", "tent", "meeting", "storage", "table", "warehouse",
  "dress", "car", "dorm", "camera", "stall", "bike",
];
const WORD = ["k", "e", "p", "z", "."];

/* จังหวะ (มิลลิวินาที) */
const DEAL = 62; // รูปขึ้นห่างกันใบละ
const CARD = 780; // การ์ดดำขึ้น
const GO = 1820; // เริ่มกระจาย
const HERO = 2260; // หน้าแรกขึ้น
const LANDING = 6; // รูปที่บินไปลงการ์ด ไม่เกินนี้
const LOAD_LIMIT = 2000; // เน็ตช้ากว่านี้: ข้ามฉาก เข้าหน้าแรกเลย

const POP = "cubic-bezier(.3,1.6,.5,1)";
const OUT = "cubic-bezier(.16,1,.3,1)";
const SWING = "cubic-bezier(.65,0,.15,1)";

/**
 * ฉากเปิดหน้าแรก (เจ้าของเลือกแบบ ข 25 ธ.ค. 2569): รูปของให้เช่าซ้อนกัน → kepz. → กระจายเป็นหน้าแรก
 * - เล่นครั้งเดียวต่อการเข้าเว็บ 1 รอบ (ดูเงื่อนไขใน opening-script.ts) · แตะ เลื่อน หรือกดปุ่มใดๆ = ข้าม
 * - หน้าแรกอยู่ข้างใต้ตามปกติ ฉากนี้แค่วางทับ ถ้าโหลดไม่ทันหรือมีอะไรผิดพลาดจึงเข้าหน้าแรกได้เสมอ
 */
export function OpeningScene() {
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- รู้ได้หลัง mount เท่านั้นว่าต้องเล่นฉากไหม
    if (document.documentElement.classList.contains("opening")) setOn(true);
  }, []);

  useEffect(() => {
    const stage = ref.current;
    if (!on || !stage) return;
    const root = document.documentElement;
    let anims: Animation[] = [];
    let dead = false;

    const stop = () => {
      if (dead) return;
      dead = true;
      anims.forEach((a) => a.cancel());
      if (root.classList.replace("opening-on", "opening-end")) {
        void root.offsetWidth; // ให้หน้าแรกแสดงเต็มที่ก่อน แล้วค่อยคืน transition
        root.classList.remove("opening-end");
      }
      for (const e of SKIP) window.removeEventListener(e, finish);
    };
    const finish = () => {
      root.classList.remove("opening");
      stop();
      setOn(false);
    };

    const ready = Promise.all([document.fonts.ready, ...Array.from(stage.querySelectorAll("img"), (i) => i.decode())]);
    const late = new Promise((_, no) => setTimeout(no, LOAD_LIMIT));
    Promise.race([ready, late])
      .then(visible)
      .then(() => {
        if (dead) return;
        // รอนานจนหน้าแรกแสดงไปแล้ว: ไม่เล่นทับ
        if (!root.classList.contains("opening")) return finish();
        anims = play(stage);
        sessionStorage.setItem(OPENING_KEY, "1");
        root.classList.add("opening-on", "opening-played");
        root.classList.remove("opening");
        stage.dataset.run = "";
        for (const e of SKIP) window.addEventListener(e, finish, { passive: true });
        // วาดเฟรมแรกให้เสร็จก่อนค่อยเดินเวลา ไม่งั้นเครื่องที่เพิ่งเปิดเบราว์เซอร์จะกระตุกข้ามต้นฉาก
        requestAnimationFrame(() => requestAnimationFrame(() => !dead && anims.forEach((a) => a.play())));
        return Promise.all(anims.map((a) => a.finished)).then(finish);
      })
      .catch(() => {
        if (!dead) finish();
      });
    return stop;
  }, [on]);

  if (!on) return null;
  return (
    <div ref={ref} aria-hidden className="opening-stage">
      {PHOTOS.map((art) => (
        <Image
          key={art}
          src={`/rentals/${art}.webp`}
          alt=""
          width={240}
          height={240}
          draggable={false}
          loading="eager"
          unoptimized
          data-art={art}
          className="opening-photo"
        />
      ))}
      <div className="opening-card" />
      <div className="opening-word">
        {WORD.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
    </div>
  );
}

const SKIP = ["pointerdown", "wheel", "touchmove", "keydown", "resize"] as const;

/** เปิดในแท็บเบื้องหลัง: รอจนผู้ใช้เปิดมาดู */
function visible() {
  if (document.visibilityState === "visible") return;
  return new Promise<void>((ok) => {
    document.addEventListener("visibilitychange", () => ok(), { once: true });
  });
}

/** สร้างการเคลื่อนไหวทั้งฉาก (หยุดรอที่เวลา 0) · ทุกตัวถูกยกเลิกเมื่อจบ หน้าแรกจึงกลับเป็นปกติเอง */
function play(stage: HTMLElement): Animation[] {
  const all: Animation[] = [];
  const an = (el: Element | null, frames: Keyframe[], o: KeyframeAnimationOptions) => {
    if (!el) return;
    const a = el.animate(frames, { fill: "both", ...o });
    a.pause();
    all.push(a);
  };
  const W = window.innerWidth;
  const H = window.innerHeight;
  const S = Math.min(W * 0.6, H * 0.42, 350);
  const below = H / 2 + S * 0.7;
  stage.style.setProperty("--s", `${S}px`);

  // ที่ลงของรูปในการ์ดใต้ปุ่ม (นับจากกลางจอ)
  const land = new Map<string | undefined, { x: number; y: number; k: number }>();
  Array.from(document.querySelectorAll<HTMLElement>("[data-land]"), (el) => {
    const r = el.getBoundingClientRect();
    return { art: el.dataset.land, x: r.x + r.width / 2 - W / 2, y: r.y + r.height / 2 - H / 2, k: r.height / S };
  })
    .filter((t) => Math.abs(t.x) < W * 0.44)
    .sort((a, b) => Math.abs(a.x) - Math.abs(b.x))
    .forEach((t) => {
      if (land.size < LANDING && !land.has(t.art)) land.set(t.art, t);
    });
  // รูปที่จะลงการ์ดอยู่บนกอง
  const photos = Array.from(stage.querySelectorAll<HTMLElement>(".opening-photo")).sort(
    (a, b) => Number(land.has(a.dataset.art)) - Number(land.has(b.dataset.art)),
  );
  const leaving = photos.filter((p) => !land.has(p.dataset.art)).length;
  let out = 0;
  let fly = 0;
  photos.forEach((el, i) => {
    el.style.zIndex = String(i);
    const tilt = (((i * 5) % 7) - 3) * 3.4;
    const rest = `translate(${(((i * 3) % 5) - 2) * 6}px,${(((i * 2) % 5) - 2) * 5}px) rotate(${tilt}deg)`;
    an(el, [{ transform: `translate(${tilt * 6}px,${below}px) rotate(${tilt * 4}deg)` }, { transform: rest }], {
      duration: 400,
      delay: i * DEAL,
      easing: OUT,
    });
    const to = land.get(el.dataset.art);
    if (to) {
      const go = GO + 90 + fly++ * 30;
      an(el, [{ transform: rest }, { transform: `translate(${to.x}px,${to.y}px) scale(${to.k})` }], {
        duration: 620,
        delay: go,
        easing: SWING,
        fill: "forwards",
      });
      an(
        el,
        [
          { boxShadow: "0 0 0 5px #fff, 0 8px 22px rgb(0 0 0 / 0.22)" },
          { boxShadow: "0 0 0 0px #fff, 0 0px 0px rgb(0 0 0 / 0)" },
        ],
        { duration: 160, delay: go + 460, fill: "forwards" },
      );
      an(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, delay: Math.max(go + 620, GO + 880), fill: "forwards" });
    } else {
      const angle = ((out * (360 / leaving) + 35) * Math.PI) / 180;
      const far = Math.hypot(W, H) / 2 + S;
      const spin = (tilt < 0 ? -1 : 1) * (40 + Math.abs(tilt) * 6);
      an(
        el,
        [{ transform: rest }, { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far}px) rotate(${spin}deg)` }],
        { duration: 680, delay: GO + (out % 4) * 22, easing: "cubic-bezier(.5,0,.65,.75)", fill: "forwards" },
      );
      out++;
    }
  });

  // ใบสุดท้าย: การ์ดดำ แล้วหดหายตอนกระจาย
  const card = stage.querySelector(".opening-card");
  an(card, [{ transform: `translateY(${below}px) rotate(16deg)` }, { transform: "rotate(-3deg)" }], {
    duration: 460,
    delay: CARD,
    easing: OUT,
  });
  an(
    card,
    [{ transform: "rotate(-3deg) scale(1)" }, { transform: "rotate(-3deg) scale(1.06)", offset: 0.3 }, { transform: "rotate(-3deg) scale(0)" }],
    { duration: 420, delay: GO - 60, easing: "ease-in-out", fill: "forwards" },
  );

  // kepz. เด้งขึ้นทีละตัว แล้วบินไปเป็นโลโก้มุมซ้ายบน
  const logo = document.querySelector<HTMLElement>("[data-opening='logo']");
  const word = stage.querySelector<HTMLElement>(".opening-word");
  if (logo && word) {
    const r = logo.getBoundingClientRect();
    const k = (S * 0.74) / r.width;
    word.style.fontSize = `${parseFloat(getComputedStyle(logo).fontSize) * k}px`;
    Array.from(word.children).forEach((el, i) => {
      const dot = i === WORD.length - 1;
      an(el, [{ transform: "translateY(60%) scale(0)", opacity: 0 }, { transform: "none", opacity: 1 }], {
        duration: 340,
        delay: CARD + 210 + i * 65,
        easing: POP,
      });
      an(el, [{ color: dot ? "#ffd21f" : "#ffffff" }, { color: dot ? "#ffffff" : "#111111" }], { duration: 180, delay: GO + 260 });
    });
    an(
      word,
      [
        { transform: `translate(${(W - r.width * k) / 2}px,${(H - r.height * k) / 2 - S * 0.02}px) scale(1)` },
        { transform: `translate(${r.x}px,${r.y}px) scale(${1 / k})` },
      ],
      { duration: 600, delay: GO + 40, easing: SWING },
    );
    an(logo, [{ opacity: 0 }, { opacity: 0 }], { duration: GO + 640, fill: "backwards" });
  }

  // หน้าแรกขึ้นมาแทน
  document.querySelectorAll("[data-opening='rise']").forEach((el, i) => {
    an(el, [{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], {
      duration: 520,
      delay: HERO + i * 70,
      easing: OUT,
    });
  });
  document.querySelectorAll("[data-opening='card']").forEach((el) => {
    an(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: GO + 560 });
  });
  an(document.querySelector("[data-opening='menu']"), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: HERO + 60 });
  an(document.querySelector("[data-opening='cue']"), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: HERO + 400 });
  // หน้าแรกขึ้นแล้ว: กดปุ่มข้างใต้ได้ทันที
  an(stage, [{ pointerEvents: "auto" }, { pointerEvents: "none" }], { duration: 1, delay: HERO });
  return all;
}

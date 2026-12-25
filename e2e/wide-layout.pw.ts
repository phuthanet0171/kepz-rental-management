import { expect, test } from "@playwright/test";

/**
 * หน้ารายการบนแท็บเล็ตและคอม: ข้อมูลในแถวต้องเห็นครบและไม่ทับกัน
 * (mobile-overflow ตรวจแค่มือถือ จึงเคยปล่อยให้ชื่อผู้เช่าในหน้าสัญญาหาย และยอดเงินในหน้าบิลโดนทับที่จอ 768px ขึ้นไป)
 */
const BRANCH = "b0000001-0000-4000-8000-000000000002";
const WIDTHS = [768, 1024, 1280, 1440];

test.use({ isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

/** ข้อความในแต่ละแถวที่ซ้อนทับกัน (วัดจากตัวหนังสือจริง ไม่ใช่กล่อง) */
function overlaps(rowSelector: string) {
  const MONEY = /^฿[\d,]+(\.\d\d)?$|^[\d,]+\.\d\d$/;
  const out: string[] = [];
  const rows = [...document.querySelectorAll<HTMLElement>("main li")].filter((li) => li.offsetHeight && li.querySelector(rowSelector));
  for (const li of rows) {
    const bits: { t: string; r: DOMRect }[] = [];
    const walk = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.textContent?.trim();
      const el = n.parentElement!;
      if (!t || el.closest("[aria-hidden=true],.sr-only,[tabindex='-1']")) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) bits.push({ t, r });
    }
    for (let i = 0; i < bits.length; i++)
      for (let j = i + 1; j < bits.length; j++) {
        const [a, b] = [bits[i], bits[j]];
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        // บรรทัดติดกันกล่องตัวหนังสือซ้อนกันเล็กน้อยเป็นปกติ · ยอดเงินอยู่คนละช่องกับชื่อ แตะกันนิดเดียวก็ผิด (เคยทับแบบเหลื่อมบรรทัด)
        const money = MONEY.test(a.t) !== MONEY.test(b.t) && !/ค้าง|บาท/.test(a.t + b.t);
        if (x > 2 && y > (money ? 4 : Math.min(a.r.height, b.r.height) * 0.5)) out.push(`"${a.t}" ทับ "${b.t}" ${Math.round(x)}px`);
      }
  }
  return { rows: rows.length, problems: [...new Set(out)].slice(0, 6) };
}

for (const [path, row] of [
  ["/contracts", "a[href^='/contracts/']"],
  ["/invoices?tab=unpaid", "a[href^='/invoices/']"],
  ["/invoices?tab=all", "a[href^='/invoices/']"],
] as const) {
  test(`จอกว้าง ข้อมูลในแถวไม่ทับกัน ${path}`, async ({ page }) => {
    await page.goto(`/branch/${BRANCH}`);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path, { waitUntil: "load" });
      await page.waitForTimeout(400);
      const { rows, problems } = await page.evaluate(overlaps, row);
      expect(rows, `ไม่มีแถวให้ตรวจที่ ${width}px`).toBeGreaterThan(3);
      expect(problems, `${path} ที่จอ ${width}px`).toEqual([]);
    }
  });
}

test("ผังห้องเปิดมาเห็นครบทุกห้อง ไม่ต้องเลื่อนข้าง", async ({ page }) => {
  await page.goto(`/branch/${BRANCH}`);
  for (const width of [320, 375, ...WIDTHS]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/units?cat=place", { waitUntil: "load" });
    await page.waitForTimeout(600);
    const hidden = await page.evaluate(() => {
      const rooms = [...document.querySelectorAll<HTMLElement>("main a[data-cat]")].filter((a) => a.offsetWidth);
      const box = rooms[0]?.closest(".overflow-auto")?.getBoundingClientRect();
      if (!box) return ["ไม่พบผัง"];
      return rooms.filter((a) => a.getBoundingClientRect().right > box.right + 1).map((a) => a.title);
    });
    expect(hidden, `ห้องที่โดนตัดที่จอ ${width}px`).toEqual([]);
  }
});

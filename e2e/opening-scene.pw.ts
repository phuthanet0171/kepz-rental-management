import { expect, test } from "@playwright/test";

/** ฉากเปิดหน้าแรก (src/app/welcome/opening-scene.tsx): ต้องไม่บังหน้าแรกค้างไม่ว่ากรณีไหน */
test.use({ viewport: { width: 375, height: 812 } });

const STAGE = ".opening-stage";

test("ฉากเปิดเล่นจบเอง แล้วรีเฟรชไม่เล่นซ้ำ", async ({ page }) => {
  await page.goto("/welcome");
  // เพิ่งเริ่มฉาก: หัวข้อต้องซ่อนอยู่ และไม่มีการเคลื่อนไหวอื่นมาแสดงแทน (Safari เคยแสดงหัวข้อหลังกองรูป)
  const start = await page.waitForFunction(
    (stage) => {
      if (!document.querySelector(`${stage}[data-run]`)) return null;
      return Array.from(document.querySelectorAll("[data-opening='rise']"), (e) => `${getComputedStyle(e).opacity} ${getComputedStyle(e).animationName}`);
    },
    STAGE,
    { timeout: 30_000 },
  );
  expect(await start.jsonValue()).toEqual(Array(4).fill("0 none"));
  await expect(page.locator(STAGE)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("h1 > span").first()).toHaveCSS("opacity", "1");
  await page.reload();
  await expect(page.locator("h1 > span").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(STAGE)).toHaveCount(0);
});

test("แตะจอ = ข้ามฉากเปิด", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.locator(`${STAGE}[data-run]`)).toBeAttached({ timeout: 30_000 });
  await page.touchscreen.tap(180, 400);
  await expect(page.locator(STAGE)).toHaveCount(0, { timeout: 1_000 });
  await expect(page).toHaveURL(/\/welcome$/);
});

test("ปิดภาพเคลื่อนไหวในเครื่อง หรือรูปโหลดไม่ได้ = เข้าหน้าแรกเลย", async ({ page }) => {
  await page.route("**/rentals/tent.webp", (r) => r.abort());
  await page.goto("/welcome");
  await expect(page.locator("h1 > span").first()).toHaveCSS("opacity", "1", { timeout: 30_000 });
  await expect(page.locator(STAGE)).toHaveCount(0);

  await page.evaluate(() => sessionStorage.clear());
  await page.unrouteAll();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("h1 > span").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(STAGE)).toHaveCount(0);
});

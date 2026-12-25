import { expect, test, type Page } from "@playwright/test";

/** หน้าก่อนหน้ายังซ่อนอยู่ใน DOM (Next เก็บไว้ให้ย้อนเร็ว) ต้องเลือกเฉพาะที่มองเห็น */
const link = (page: Page, href: string) => page.locator(`a[href="${href}"]:visible`);
/** ปุ่มย้อนกลับของหน้าก่อนเข้าสู่ระบบ (src/components/gate-back.tsx): กลับทีละหน้า ไม่กระโดดไปหน้าแรก */
/** รอหน้าพร้อมใช้งาน (จดทางเดินแล้ว) ก่อนกด ไม่งั้นลิงก์เปิดหน้าใหม่ทั้งหน้าและไม่มีทางให้ย้อน */
const ready = (page: Page, path: string) =>
  page.waitForFunction((p) => {
    const t = JSON.parse(sessionStorage.getItem("kepz-trail") ?? "null");
    return t?.urls[t.cur] === p;
  }, path);
const back = (page: Page) => page.getByRole("link", { name: "ย้อนกลับ" });

test("สมัคร → เข้าใช้งาน → หน้าแรก กลับทีละหน้า", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
  await page.goto("/welcome");
  await ready(page, "/welcome");
  await link(page, "/enter").first().click();
  await page.waitForURL("**/enter");
  await link(page, "/signup").first().click();
  await ready(page, "/signup");
  await back(page).click();
  await page.waitForURL("**/enter");
  await back(page).click();
  await page.waitForURL("**/welcome");
});

test("นโยบาย กลับไปหน้าที่เพิ่งมา", async ({ page }) => {
  await page.goto("/enter");
  await ready(page, "/enter");
  await link(page, "/signup").first().click();
  await page.waitForURL("**/signup");
  await link(page, "/privacy").last().click();
  await ready(page, "/privacy");
  await back(page).click();
  await page.waitForURL("**/signup");
});

test("ลืมรหัสผ่าน กลับไปหน้าเข้าสู่ระบบ", async ({ page }) => {
  await page.goto("/login?preview=1");
  await ready(page, "/login?preview=1");
  await link(page, "/forgot-password").click();
  await ready(page, "/forgot-password");
  await back(page).click();
  await page.waitForURL("**/login?preview=1");
});

test("เปิดจากลิงก์ตรงๆ กลับไปหน้าเข้าใช้งาน", async ({ page }) => {
  await page.goto("/signup");
  await back(page).click();
  await page.waitForURL("**/enter");
  await expect(page.getByRole("link", { name: "เข้าสู่ระบบ" })).toBeVisible();
});

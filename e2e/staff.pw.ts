import { expect, test, type Page } from "@playwright/test";

/** หน้าพนักงาน: เลือกคน → ยอดรับสุทธิและปุ่มจ่าย → เรื่องละแถว (ข้อมูลทดลองเก็บในเครื่อง จึงบันทึกได้จริงในเทสต์) */
const main = (page: Page) => page.locator("main:visible");
const btn = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name });
const dialog = (page: Page) => page.getByRole("dialog");
const save = async (page: Page) => {
  await dialog(page).getByRole("button", { name: /^บันทึก/ }).click();
  await expect(dialog(page)).toHaveCount(0);
};
const card = (page: Page) => main(page).getByRole("region", { name: "ค่าจ้าง" });
const net = async (page: Page) => Number((await card(page).innerText()).match(/฿([\d,]+\.\d{2})/)![1].replace(/,/g, ""));
const open = async (page: Page, width = 390, path = "/staff") => {
  await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
  await page.setViewportSize({ width, height: 844 });
  await page.goto(path);
  await expect(card(page)).toBeVisible();
};

for (const width of [320, 390, 1280]) {
  test(`เลือกคน เห็นยอดและปุ่มจ่ายโดยไม่ต้องเลื่อน ${width}px`, async ({ page }) => {
    await open(page, width);
    await expect(btn(page, "เพิ่มพนักงาน")).toBeInViewport({ ratio: 1 });
    await expect(btn(page, /^จ่าย ฿/)).toBeInViewport({ ratio: 1 });
    await btn(page, "ชาย").click();
    await expect(card(page).getByRole("heading")).toHaveText("ชาย ตัวอย่าง");
    expect(await net(page)).toBe(13000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("ลง OT เบิกเงิน แล้วจ่าย: ยอดตรงกันทุกที่ ลบแล้วเลิกทำได้", async ({ page }) => {
  await open(page);
  await btn(page, /^OT/).click();
  await btn(page, "ลง OT").click();
  await dialog(page).getByRole("button", { name: "เพิ่ม 1 ชั่วโมง" }).click();
  await save(page);
  await expect.poll(() => net(page)).toBe(15000 + 3 * 93.75);

  await btn(page, /^เบิกเงิน/).click();
  await btn(page, /^เบิกเงิน$/).click();
  // ยังไม่ใส่ยอด = ไม่บันทึก
  await dialog(page).getByRole("button", { name: "บันทึก" }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel(/^เบิกเท่าไหร่/).fill("1,000");
  await expect(dialog(page).getByText(/เหลือรับ/)).toContainText("14,281.25");
  await save(page);
  await expect.poll(() => net(page)).toBe(14281.25);

  await btn(page, /^ลบ 3 ชม/).click();
  await expect.poll(() => net(page)).toBe(14000);
  await page.getByRole("button", { name: "เลิกทำ" }).click();
  await expect.poll(() => net(page)).toBe(14281.25);

  await expect(main(page).getByText("จ่ายแล้ว 0 จาก 2 คน")).toBeVisible();
  await btn(page, "จ่าย ฿14,281.25").click();
  await expect(card(page).getByText("จ่ายแล้ว", { exact: true })).toBeVisible();
  await expect(main(page).getByText("จ่ายแล้ว 1 จาก 2 คน")).toBeVisible();
  await btn(page, "ยกเลิกการจ่าย").click();
  await expect(btn(page, "จ่าย ฿14,281.25")).toBeVisible();
});

test("ขาด ลา สาย ต้องเลือกเรื่องก่อน และดูเดือนอื่นต้องระบุวันเอง", async ({ page }) => {
  await open(page);
  await btn(page, /^ขาด ลา สาย/).click();
  await btn(page, "ลงขาด ลา สาย").click();
  await dialog(page).getByRole("button", { name: "บันทึก" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("ขาด ลา หรือสาย");
  await dialog(page).getByRole("button", { name: "ลาป่วย" }).click();
  await save(page);
  await expect(btn(page, /^ขาด ลา สาย ลาป่วย 1/)).toBeVisible();

  await btn(page, "เดือนก่อน").click();
  await btn(page, "ลงขาด ลา สาย").click();
  await expect(dialog(page).locator('[name="date"]')).toHaveValue("");
});

test("เพิ่มพนักงานด้วยชื่อกับเงินเดือน แล้วแก้ข้อมูลส่วนตัว ลบแล้วเลิกทำได้", async ({ page }) => {
  await open(page);
  await btn(page, "เพิ่มพนักงาน").click();
  await dialog(page).getByLabel(/^ชื่อ/).fill("มานี");
  await dialog(page).getByLabel(/^นามสกุล/).fill("ทดสอบ");
  await dialog(page).getByLabel(/^เงินเดือน/).fill("11,000");
  await save(page);
  await expect(card(page).getByRole("heading")).toHaveText("มานี ทดสอบ");
  expect(await net(page)).toBe(11000);
  await expect(main(page).getByText(/ยังไม่ระบุสาขา ค่าจ้าง/)).toBeVisible();

  await btn(page, /^ระบุสาขา$/).click();
  await expect(btn(page, "บันทึก")).toBeInViewport({ ratio: 1 });
  await main(page).getByLabel(/^ประจำสาขา/).selectOption({ label: "สาขาบางนา" });
  await btn(page, "บันทึก").click();
  await expect(card(page)).toContainText("สาขาบางนา");

  await btn(page, /^ข้อมูลส่วนตัว/).click();
  await btn(page, "ลบพนักงาน").click();
  await expect(card(page).getByRole("heading")).toHaveText("สมศรี ตัวอย่าง");
  await expect(btn(page, "มานี")).toHaveCount(0);
  await page.getByRole("button", { name: "เลิกทำ" }).click();
  await expect(btn(page, "มานี")).toBeVisible();
});

test("แตะชื่อจากหน้าสาขา เปิดมาที่คนนั้นเลย", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/branches/b0000001-0000-4000-8000-000000000002?tab=staff");
  await page.getByRole("tabpanel").getByRole("link", { name: /ชาย ตัวอย่าง/ }).click();
  await expect(card(page).getByRole("heading")).toContainText("ชาย ตัวอย่าง");
});

import { expect, test } from "@playwright/test";

/** หน้าจัดการสาขา (แบบ "แท็บ"): ทุกแท็บเปิดได้ จำแท็บไว้ใน URL · ช่องของแต่ละประเภทรวมกันเท่ากับตัวเลขบนการ์ด */
const URL_ = "/branches/b0000001-0000-4000-8000-000000000001";

for (const width of [320, 390, 1280]) {
  test(`หน้าจัดการสาขา ${width}px`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
    await page.setViewportSize({ width, height: 844 });
    await page.goto(URL_);

    const tab = (name: string) => page.getByRole("tab", { name });
    const panel = page.getByRole("tabpanel");
    await expect(tab("ที่ให้เช่า")).toHaveAttribute("aria-selected", "true");
    const fact = async (label: string) => Number(await page.locator(".branch-facts > div", { hasText: label }).locator("dd").innerText());
    expect(await panel.locator(".unit-slots > i").count()).toBe(await fact("ที่ให้เช่า"));
    expect(await panel.locator(".unit-slots > .is-free").count()).toBe(await fact("ว่างวันนี้"));
    await expect(panel.getByRole("link", { name: "จัดผัง" })).toHaveAttribute("href", `${URL_}/floor-plan`);

    await tab("ราคา").click();
    await expect(page).toHaveURL(/tab=prices/);
    await panel.getByRole("button", { name: "แก้ราคา" }).click();
    await expect(page.getByRole("dialog").getByText("ราคาและขนาดห้องของสาขานี้")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // ปุ่มลูกศรบนแป้นพิมพ์เลื่อนไปแท็บถัดไป
    await tab("ราคา").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab("พนักงาน")).toBeFocused();
    await expect(panel.getByRole("heading", { name: /^พนักงานสาขานี้/ })).toBeVisible();

    await tab("รายจ่าย").click();
    await expect(panel.getByRole("button", { name: "เพิ่มรายจ่าย" })).toBeVisible();
    // ออกไปหน้าอื่นแล้วกดย้อนกลับ = อยู่แท็บเดิม
    await panel.getByRole("link", { name: "ดูรายจ่ายทั้งหมด" }).click();
    await expect(page).toHaveURL(/\/expenses/);
    await page.goBack();
    await expect(page).toHaveURL(/tab=expenses/);
    await expect(tab("รายจ่าย").and(page.locator(":visible"))).toHaveAttribute("aria-selected", "true");

    await expect(page.getByRole("link", { name: "เพิ่มสิ่งที่ให้เช่า" }).and(page.locator(":visible"))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

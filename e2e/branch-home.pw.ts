import { expect, test } from "@playwright/test";

/** หน้าแรกของสาขา (แบบ "งานก่อน"): งานเร่งสุดอยู่บนสุด · ประตูครบตามจำนวน · จ่ายรายจ่ายถึงกำหนดได้จากการ์ดเงิน */
const BRANCH = "b0000001-0000-4000-8000-000000000001";

for (const width of [320, 390, 1280]) {
  test(`หน้าแรกของสาขา ${width}px`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/branch/${BRANCH}`);

    const work = page.getByRole("region", { name: "งานวันนี้" });
    await expect(work.getByRole("heading")).toHaveText(/^วันนี้ต้องทำ \d+ เรื่อง$/);
    // หัว = ผลรวมของทุกแถว
    const total = Number((await work.getByRole("heading").innerText()).replace(/\D/g, ""));
    const counts = await work.locator("a").evaluateAll((as) => as.map((a) => Number(a.querySelector("span")?.textContent ?? "")).filter((n) => n > 0));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(total);
    await expect(work.getByRole("link").first()).toContainText("บิลเกินกำหนด");

    // จำนวนประตู = ตัวเลขบนหัว และตัวเลขใต้ประตูรวมกันเท่ากัน
    const doors = page.getByRole("region", { name: "ที่ให้เช่า" });
    const head = Number((await doors.getByRole("heading").innerText()).replace(/\D/g, ""));
    expect(await doors.locator(".unit-door").count()).toBe(head);

    // ปุ่มจ่ายเปิดกล่องของรายจ่ายนั้น
    const money = page.getByRole("region", { name: "รายรับ รายจ่าย คงเหลือ" });
    await money.getByRole("button", { name: "จ่าย", exact: true }).first().click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "บันทึกว่าจ่ายแล้ว" })).toBeVisible();
    await page.keyboard.press("Escape");
    await money.getByRole("button", { name: "รายจ่าย", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "บันทึกรายจ่าย" })).toBeVisible();
    await page.keyboard.press("Escape");

    await work.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/invoices\?tab=unpaid/);
  });
}

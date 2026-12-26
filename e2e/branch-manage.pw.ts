import { expect, test } from "@playwright/test";

/** หน้าจัดการสาขา (แบบ "แท็บ"): ปุ่มหลักของแต่ละแท็บเห็นทันทีที่เดิม · ทุกแท็บเปิดได้ จำแท็บไว้ใน URL · ช่องของแต่ละประเภทรวมกันเท่ากับตัวเลขบนการ์ด */
const URL_ = "/branches/b0000001-0000-4000-8000-000000000001";

for (const width of [320, 390, 1280]) {
  test(`หน้าจัดการสาขา ${width}px`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
    await page.setViewportSize({ width, height: 844 });
    await page.goto(URL_);

    const tab = (name: string) => page.getByRole("tab", { name });
    const panel = page.getByRole("tabpanel");
    const bar = page.locator(".branch-action:visible");
    /** ปุ่มหลักอยู่ในจอโดยไม่ต้องเลื่อน และไม่ขยับเมื่อเปลี่ยนแท็บ */
    const spot = async (role: "link" | "button", name: string) => {
      const b = bar.getByRole(role, { name });
      await expect(b).toBeInViewport({ ratio: 1 });
      return Math.round((await b.boundingBox())!.y);
    };
    await expect(tab("ที่ให้เช่า")).toHaveAttribute("aria-selected", "true");
    const fact = async (label: string) => Number(await page.locator(".branch-facts > div", { hasText: label }).locator("dd").innerText());
    expect(await panel.locator(".unit-slots > i").count()).toBe(await fact("ที่ให้เช่า"));
    expect(await panel.locator(".unit-slots > .is-free").count()).toBe(await fact("ว่างวันนี้"));
    await expect(panel.getByRole("link", { name: "จัดผัง" })).toHaveAttribute("href", `${URL_}/floor-plan`);

    const y = await spot("link", "เพิ่มสิ่งที่ให้เช่า");

    await tab("ราคา").click();
    await expect(page).toHaveURL(/tab=prices/);
    expect(await spot("button", "แก้ราคา")).toBe(y);
    const dialog = page.getByRole("dialog");
    const close = async () => {
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    };
    // ปุ่มหลัก = ทุกแบบ · แตะแถว = แบบเดียว · ทั้งคู่ไม่มีช่องข้อมูลสาขาปน
    const rows = panel.getByRole("button");
    const n = await rows.count();
    await bar.getByRole("button", { name: "แก้ราคา" }).click();
    await expect(dialog.getByLabel(/^ราคา/)).toHaveCount(n);
    await expect(dialog.locator('[name="name"]')).toHaveCount(0);
    await close();
    await rows.first().click();
    await expect(dialog.getByLabel(/^ราคา/)).toHaveCount(1);
    await close();

    // ลบสาขาอยู่ท้ายหน้าต่างแก้ไข ไม่ปนกับปุ่มที่ใช้บ่อย
    await page.getByRole("button", { name: "แก้ไขสาขา" }).filter({ visible: true }).click();
    await dialog.getByRole("button", { name: "ลบสาขา" }).click();
    await expect(page.getByRole("heading", { name: "ลบสาขาถาวร" })).toBeVisible();
    await page.keyboard.press("Escape");
    await close();

    // ปุ่มลูกศรบนแป้นพิมพ์เลื่อนไปแท็บถัดไป
    await tab("ราคา").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab("พนักงาน")).toBeFocused();
    await expect(panel.getByRole("heading", { name: /^พนักงานสาขานี้/ })).toBeVisible();

    expect(await spot("button", "เพิ่มพนักงาน")).toBe(y);

    await tab("รายจ่าย").click();
    expect(await spot("button", "เพิ่มรายจ่าย")).toBe(y);
    // ออกไปหน้าอื่นแล้วกดย้อนกลับ = อยู่แท็บเดิม
    await panel.getByRole("link", { name: "ดูรายจ่ายทั้งหมด" }).click();
    await expect(page).toHaveURL(/\/expenses/);
    await page.goBack();
    await expect(page).toHaveURL(/tab=expenses/);
    await expect(tab("รายจ่าย").and(page.locator(":visible"))).toHaveAttribute("aria-selected", "true");

    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

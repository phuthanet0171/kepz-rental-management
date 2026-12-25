import { expect, test } from "@playwright/test";

/** หน้ารายชื่อสาขา (แบบ "ถนนสาขา"): หมุดครบทุกสาขา ตัวเลขว่างตรงกับหน้าจัดการสาขา แตะแล้วเข้าไปจัดการสาขานั้น */
for (const width of [320, 390, 768, 1280]) {
  test(`รายชื่อสาขา ${width}px`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/branches");

    const stops = page.locator(".branch-road li");
    await expect(stops).toHaveCount(3);
    await expect(page.locator(".road-pin")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "เพิ่มสาขา" }).first()).toHaveAttribute("href", "/branches/new");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    const first = stops.first();
    const [free, total] = (await first.getByText(/จาก \d+/).innerText()).match(/\d+/g)!;
    await first.getByRole("link").click();
    await expect(page).toHaveURL(/\/branches\/b0000001/);
    const fact = (label: string) => page.locator(".branch-facts > div", { hasText: label }).locator("dd");
    await expect(fact("ว่างวันนี้")).toHaveText(free);
    await expect(fact("ที่ให้เช่า")).toHaveText(total);
  });
}

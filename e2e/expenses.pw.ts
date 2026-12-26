import { expect, test, type Locator } from "@playwright/test";

/** หน้ารายจ่าย (แบบ "บิลหนีบราว"): ยอดตรงกับใบเสร็จ จ่ายแล้วบิลประทับตราและหลุดจากราว กรองหมวดได้ */
const num = (s: string) => Number(s.replace(/[^\d.]/g, ""));
/** ยอดที่วิ่งขึ้นตอนเปิดหน้า: อ่านเมื่อนิ่งแล้ว (ได้ค่าเดิม 6 ครั้งติด · เครื่องทำงานหนัก ตัวเลขอาจค้างกลางทางได้ราวครึ่งวินาที) */
async function settled(el: Locator) {
  const seen: number[] = [];
  await expect
    .poll(async () => (seen.push(num(await el.innerText())), seen.length > 5 && new Set(seen.slice(-6)).size === 1 && seen.at(-1)! > 0), { intervals: [250], timeout: 15_000 })
    .toBe(true);
  return seen.at(-1)!;
}

for (const width of [320, 390, 1024, 1280]) {
  test(`รายจ่าย ${width}px`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kepz-opening", "1"));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/expenses");

    const board = page.getByRole("region", { name: "บิลที่ต้องจ่าย" });
    const receipt = page.getByRole("region", { name: "จ่ายไปแล้ว" });
    const amount = (label: string) => board.getByText(label, { exact: true }).locator("+ div");
    const total = receipt.locator("p", { hasText: /^รวม/ }).last();
    expect(await settled(amount("จ่ายไปแล้ว"))).toBe(num(await total.innerText()));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    // จ่ายค่าจ้าง (โหมดทดลองเก็บในเครื่อง): ประทับตราก่อน แล้วบิลหลุดจากราว ยอดค้างลดเท่ายอดบิล
    const bill = board.getByRole("listitem").filter({ hasText: "ค่าจ้าง สมศรี" });
    const wage = await settled(bill.locator("p.tabular"));
    const before = await settled(amount("ยังต้องจ่าย"));
    await bill.getByRole("button", { name: "จ่าย" }).click();
    await expect(bill.getByText("จ่ายแล้ว")).toBeVisible();
    await expect(bill).toHaveCount(0);
    await expect.poll(async () => before - num(await amount("ยังต้องจ่าย").innerText())).toBe(wage);

    // กรองหมวด: รวมท้ายใบเสร็จเปลี่ยนตามหมวด กดซ้ำ = กลับมาทั้งหมด
    const power = receipt.getByRole("button", { name: /^ค่าไฟ/, pressed: false }).first();
    const powerTotal = num(await power.innerText());
    await power.click();
    await expect(total).toContainText("ค่าไฟ");
    expect(num(await total.innerText())).toBe(powerTotal);

    // ปุ่มรายจ่ายประจำอยู่ข้างปุ่มเพิ่มรายจ่าย กดแล้วรายการกาง และเพิ่มได้จากตรงนั้น
    const plans = page.getByRole("button", { name: /^รายจ่ายประจำ/ });
    const top = async (l: typeof plans) => (await l.boundingBox())!.y;
    expect(await top(plans)).toBe(await top(page.getByRole("button", { name: "เพิ่มรายจ่าย", exact: true })));
    await plans.click();
    await page.getByRole("button", { name: "เพิ่มรายจ่ายประจำ" }).click();
    await expect(page.getByRole("heading", { name: "ตั้งรายจ่ายประจำ" })).toBeVisible();
  });
}

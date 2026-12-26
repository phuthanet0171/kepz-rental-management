import { expect, test, type Page } from "@playwright/test";

/** ย้ายออกทีละขั้น: วันย้าย → มิเตอร์ → ค่าเสียหาย → คืนเงิน · บันทึกครั้งเดียวจากหน้าต่างยืนยัน (ข้อมูลทดลอง: สาขารังสิตคิดค่าน้ำไฟ) */
const id = (p: string, n: number) => `${p}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const main = (page: Page) => page.locator("main:visible");
const btn = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const title = (page: Page, name: string) => main(page).getByRole("heading", { name });
const num = (s: string) => Number(s.replace(/[^\d.]/g, ""));
/** ยอดในแถวของรายการ (ช่องแก้ยอดอ่านจากช่อง) */
const line = async (page: Page, label: string) => {
  const li = main(page).locator("#mo-money li").filter({ hasText: new RegExp(`^\\s*${label}`) }).first();
  if (!(await li.count())) return 0;
  const box = li.locator('input:not([type="hidden"])');
  return num((await box.count()) ? await box.inputValue() : ((await li.innerText()).match(/[\d,]+\.\d{2}/g) ?? ["0"]).at(-1)!);
};
const net = async (page: Page) => {
  const [, label, n] = (await main(page).locator(".card-dark").innerText()).match(/(คืนเงินให้ผู้เช่า|ผู้เช่าต้องจ่ายเพิ่ม)\s+([\d,]+\.\d{2})/)!;
  return label === "คืนเงินให้ผู้เช่า" ? num(n) : -num(n);
};
/** แตะจนไปขั้นถัดไปจริง (แตะก่อนหน้าโหลดสคริปต์เสร็จจะยังไม่ไป) */
const first = async (page: Page) =>
  expect(async () => {
    if (await title(page, "ย้ายออกวันไหน").isVisible()) await btn(page, "ต่อไป").click();
    await expect(title(page, "ย้ายออกวันไหน")).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
const open = async (page: Page, contract: number, branch: number, width = 390) => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/branch/${id("b0000001", branch)}`);
  await page.goto(`/contracts/${id("c0000001", contract)}/move-out`);
  await expect(title(page, "ย้ายออกวันไหน")).toBeVisible();
};
const toMoney = async (page: Page) => {
  await first(page);
  await page.fill("#mo-water", "124");
  await page.fill("#mo-electric", "2401");
  await btn(page, "ต่อไป").click();
  await btn(page, "ค่าทำความสะอาด").click();
  await page.getByLabel("ยอด ค่าทำความสะอาด").fill("500");
  await btn(page, "ต่อไป").click();
  await expect(title(page, "หักอะไรบ้าง")).toBeVisible();
};

test("ครบ 4 ขั้น: ค่าน้ำไฟคิดจากเลขที่ใส่ และยอดคืน = เงินประกัน − รวมทุกรายการ", async ({ page }) => {
  await open(page, 49, 3);
  await toMoney(page);
  expect(await line(page, "ค่าน้ำ")).toBe(108); // 124 − 118 = 6 หน่วย × 18
  expect(await line(page, "ค่าไฟ")).toBe(488); // 2,401 − 2,340 = 61 หน่วย × 8
  expect(await line(page, "ค่าทำความสะอาด")).toBe(500);
  const total = await line(page, "รวม");
  const bills = await main(page).locator("#mo-money li").filter({ hasText: /^\s*บิลที่ค้าง/ }).count();
  if (!bills) {
    const sum = 108 + 488 + 500 + (await line(page, "ค่าเช่าถึงวันย้ายออก")) + (await line(page, "ค่าปรับจ่ายช้า")) - (await line(page, "คืนค่าเช่าหลังวันย้ายออก"));
    expect(total).toBeCloseTo(sum, 2);
  }
  expect(await net(page)).toBeCloseTo(2500 - total, 2);
});

test("เลขมิเตอร์น้อยกว่าเดิม หรือค่าเสียหายไม่มียอด: ไม่ให้ไปต่อ ช่องขึ้นแดงและเคอร์เซอร์ไปที่ช่องนั้น", async ({ page }) => {
  await open(page, 49, 3);
  await first(page);
  await page.fill("#mo-water", "100");
  await btn(page, "ต่อไป").click();
  await expect(main(page).getByText("น้อยกว่าเลขเดิม (118)")).toBeVisible();
  await expect(page.locator("#mo-water")).toBeFocused();
  await expect(page.locator("#mo-water")).toHaveAttribute("aria-invalid", "true");
  await page.fill("#mo-water", "");
  await btn(page, "ข้าม").click();

  await btn(page, "ค่าซ่อมแซม").click();
  await btn(page, "ต่อไป").click();
  const box = page.getByLabel("ยอด ค่าซ่อมแซม");
  await expect(main(page).getByText("ใส่ยอดค่าซ่อมแซม")).toBeVisible();
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await btn(page, "ลบ ค่าซ่อมแซม").click();
  await btn(page, "ไม่มี").click();
  await expect(title(page, "หักอะไรบ้าง")).toBeVisible();
});

test("ย้อนไปเปลี่ยนวันย้ายออก: ยอดคิดใหม่ แต่เลขมิเตอร์ ค่าเสียหาย และหมายเหตุที่กรอกไว้ยังอยู่", async ({ page }) => {
  await open(page, 49, 3);
  await page.getByPlaceholder("เช่น คืนกุญแจครบ 2 ดอก").fill("คืนกุญแจแล้ว");
  await toMoney(page);
  const before = await net(page);
  await main(page).getByRole("button", { name: /^วันย้าย/ }).click();
  await main(page).getByRole("button", { name: /วันที่ย้ายออก/ }).click();
  const picker = page.getByRole("dialog", { name: "วันที่ย้ายออก" });
  await picker.getByRole("button", { name: "เดือนก่อน" }).click();
  await picker.getByRole("button", { name: /^28(\D|$)/ }).click();
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-28/);
  await expect(page.getByPlaceholder("เช่น คืนกุญแจครบ 2 ดอก")).toHaveValue("คืนกุญแจแล้ว");
  await main(page).getByRole("button", { name: /^คืนเงิน/ }).click();
  await expect(title(page, "หักอะไรบ้าง")).toBeVisible();
  await expect(page.locator("#mo-water")).toHaveValue("124");
  expect(await line(page, "ค่าทำความสะอาด")).toBe(500);
  expect(await net(page)).not.toBeCloseTo(before, 2);
});

test("บันทึกได้จากปุ่มแดงในหน้าต่างยืนยันเท่านั้น ส่งครบทุกขั้น · ไม่สำเร็จ = ปิดหน้าต่าง เห็นเหตุผล ค่าที่กรอกยังอยู่", async ({ page }) => {
  await open(page, 49, 3);
  const posts: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/move-out") && posts.push(r.postData() ?? ""));
  await toMoney(page);
  await btn(page, "ย้ายออก").click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet).toContainText("ปิดสัญญาแล้วย้อนกลับไม่ได้");
  expect(posts).toHaveLength(0);
  await sheet.getByRole("button", { name: "ยืนยันย้ายออก" }).click();
  await expect(main(page).getByRole("alert")).toContainText("โหมดทดลอง");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(posts).toHaveLength(1);
  for (const [name, value] of [
    ["confirm", "1"],
    ["status", "ended"],
    ["meter_water", "124"],
    ["meter_electric", "2401"],
    ["extra_desc", "ค่าทำความสะอาด"],
    ["extra_amount", "500"],
    ["use_deposit", "1"],
  ]) {
    expect(posts[0], name).toMatch(new RegExp(`name="[^"]*${name}"\\s+${value}\\s`));
  }
  expect(await line(page, "ค่าทำความสะอาด")).toBe(500);
});

for (const width of [390, 320]) {
  test(`จอ ${width}px: ปุ่มหลักอยู่ที่เดิมทุกขั้น ไม่ล้นจอ`, async ({ page }) => {
    await open(page, 44, 3, width);
    const at = async (name: string) => {
      const box = (await btn(page, name).boundingBox())!;
      expect(box.y + box.height).toBeLessThan(844);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      return Math.round(box.y);
    };
    const y = await at("ต่อไป");
    await first(page);
    expect(await at("ข้าม")).toBe(y);
    await btn(page, "ข้าม").click();
    expect(await at("ไม่มี")).toBe(y);
    await btn(page, "ไม่มี").click();
    expect(await at("ย้ายออก")).toBe(y);
  });
}

test("สาขาที่ไม่คิดค่าน้ำไฟ: ไม่มีขั้นมิเตอร์", async ({ page }) => {
  await open(page, 13, 1);
  await expect(main(page).getByRole("list", { name: "ขั้นตอน" }).getByRole("listitem")).toHaveCount(3);
  await first(page);
  await expect(title(page, "มีค่าเสียหายไหม")).toBeVisible();
});

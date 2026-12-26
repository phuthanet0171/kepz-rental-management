import { expect, test, type Page } from "@playwright/test";

/**
 * หน้าวิธีใช้งาน: ชื่อปุ่มในคู่มือต้องมีอยู่จริงบนหน้านั้น (เปลี่ยนชื่อปุ่มในแอปแล้วลืมแก้คู่มือ = ไม่ผ่าน)
 * และปุ่มสลับ มือถือ / คอมพิวเตอร์ แสดงขั้นตอนทีละแบบ
 */
const BRANCH = "/branch/b0000001-0000-4000-8000-000000000001";

/** หน้าปลายทาง → ปุ่มที่คู่มือบอกให้กด */
const ON_PAGE: [path: string, keys: string[]][] = [
  ["/units", ["เพิ่มสิ่งที่ให้เช่า"]],
  ["/branches", ["เพิ่มสาขา"]],
  ["/settings", ["บัญชีรับเงิน"]],
  ["/tenants/new", ["บันทึกผู้เช่า"]],
  ["/invoices?tab=due", ["ต้องออกบิล", "ออกบิล", "จดมิเตอร์น้ำ / ไฟ"]],
  ["/invoices?tab=unpaid", ["ค้างจ่าย", "รับเงิน"]],
  ["/contracts?tab=expiring", ["รายเดือน", "ใกล้หมด", "ต่อสัญญา"]],
  ["/bookings", ["สิ่งของ", "ส่งของวันนี้", "ตารางว่าง"]],
  ["/expenses", ["เพิ่มรายจ่าย"]],
  ["/reports", ["ดาวน์โหลด"]],
  ["/staff", ["เพิ่มพนักงาน", "จ่าย"]],
];

const openAll = (page: Page) =>
  page.evaluate(() =>
    document.querySelectorAll<HTMLDetailsElement>(".guide details").forEach((d) => {
      d.removeAttribute("name");
      d.open = true;
    }),
  );

test("ปุ่มที่คู่มือบอก มีอยู่จริงในแอป", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BRANCH);
  await page.goto("/guide");
  await expect(page.locator(".guide")).toHaveAttribute("data-device", "phone");
  await openAll(page);
  const keys = new Set((await page.locator(".guide .guide-key:visible").allInnerTexts()).map((k) => k.trim()));

  for (const [path, want] of ON_PAGE) {
    await page.goto(path);
    for (const key of want) {
      expect(keys, `คู่มือไม่ได้พูดถึง "${key}" แล้ว`).toContain(key);
      await expect(page.locator("main").getByText(key).filter({ visible: true }).first(), `${path} ไม่มี "${key}"`).toBeVisible();
    }
  }

  // ทำสัญญา: ปุ่มอยู่ในบรรทัดผู้เช่า และปุ่มสร้างขึ้นเมื่อเลือกครบ (ลำดับเดียวกับที่คู่มือบอก)
  for (const key of ["ผู้เช่าใหม่", "สร้างสัญญาเช่า"]) expect(keys, `คู่มือไม่ได้พูดถึง "${key}" แล้ว`).toContain(key);
  await page.goto("/contracts/new");
  await page.locator('[id="row-unit"]:visible button[aria-pressed="false"]').last().click();
  await page.getByRole("button", { name: "เลือกผู้เช่า", exact: true }).filter({ visible: true }).click();
  await expect(page.locator("main").getByRole("link", { name: "ผู้เช่าใหม่" }).filter({ visible: true })).toBeVisible();
  await page.locator('[id="row-tenant"]:visible').getByRole("option").first().click();
  await expect(page.locator("main").getByRole("button", { name: "สร้างสัญญาเช่า" }).filter({ visible: true })).toBeVisible();
});

test("ปุ่ม + มีรายการตรงกับคู่มือ", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BRANCH);
  await page.goto("/guide");
  // หน้าเลือกแบบมือถือ/คอมหลังโหลดสคริปต์เสร็จ อ่านก่อนนั้นจะได้รายการว่าง
  await expect(page.locator(".guide")).toHaveAttribute("data-device", "phone");
  await openAll(page);
  const keys = (await page.locator(".guide .guide-key:visible").allInnerTexts()).map((k) => k.trim());
  await page.goto("/tenants");
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.getByRole("button", { name: "ทำรายการใหม่" }).filter({ visible: true }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const label of ["เพิ่มผู้เช่า", "เช่ารายเดือน (ทำสัญญา)", "เก็บค่าที่รายวัน", "เช่าของรายวัน (จองใหม่)"]) {
    expect(keys).toContain(label);
    await expect(dialog.getByText(label, { exact: true })).toBeVisible();
  }
});

test("สลับดูแบบคอมพิวเตอร์บนมือถือได้", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guide");
  await expect(page.locator(".guide")).toHaveAttribute("data-device", "phone");
  await page.locator("summary", { hasText: "เพิ่มผู้เช่า" }).click();
  const step = page.locator("details[open] ol li").first();
  await expect(step).toContainText("มุมขวาล่าง");
  await page.getByRole("button", { name: "คอมพิวเตอร์" }).click();
  await expect(step.locator(".on-pc").first()).toBeVisible();
  await expect(step.locator(".on-phone").first()).toBeHidden();
});

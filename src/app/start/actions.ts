"use server";

import { getCurrentUser } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import { type Category, categorySql, isCategory } from "@/lib/categories";
import {
  templateKey,
  type TemplatePeriod,
} from "@/lib/contract-template";
import { isDefaultDoc, parseDoc, serializeDoc } from "@/lib/contract-clauses";
import { contractDueDay } from "@/lib/due-date";
import { bankAccountError, bankLine } from "@/lib/banks";
import { type Draft, branchCodes, branchCounts, branchNames, groupFlow, isMulti, type LogoDraft, parseRate, syncFloors } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import {
  formatPhone,
  formatPromptpay,
  promptpayError,
  thaiIdError,
} from "@/lib/thai-validate";
import type { ActionState } from "@/lib/types";

const PERIOD_NOTE = {
  month: "",
  day: " (ราคาต่อวัน)",
} as const;

/** ฐานข้อมูลยังไม่มีคอลัมน์/ตารางนี้ (ยังไม่ได้รันไฟล์อัปเดต) */
function missing(
  error: { code?: string; message?: string } | null,
  pattern: RegExp,
) {
  return (
    !!error &&
    ["PGRST204", "42703", "PGRST205", "42P01"].includes(error.code ?? "") &&
    pattern.test(error.message ?? "")
  );
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.round(v)))
    : fallback;

/** ฐานข้อมูลยังไม่ได้รัน 0020 = ยังไม่มีคอลัมน์ rate_period */
function missingRateColumns(error: { code?: string; message?: string } | null) {
  return (
    !!error &&
    (error.code === "PGRST204" || error.code === "42703") &&
    /rate_period|default_deposit|late_fee/.test(error.message ?? "")
  );
}

/**
 * บันทึกการตั้งค่ากิจการครั้งแรก: ชื่อกิจการ ข้อมูลติดต่อ บัญชีรับเงิน ประเภทรายการเช่า และทุกสาขาพร้อมช่องเช่าของแต่ละสาขา
 * ทำได้ครั้งเดียวต่อกิจการ (ถ้ามีสาขาแล้ว ให้ไปแก้ในหน้าสาขา/ตั้งค่าแทน)
 */
export async function finishOnboarding(
  input: Draft,
  logo?: LogoDraft | null,
): Promise<ActionState> {
  // เลขห้องตามชั้น: คิดจำนวนใหม่จากจำนวนชั้นเอง (ไม่เชื่อจำนวนที่ส่งมา) · ที่เดียว = ไม่มีสาขาอื่น
  const draft: Draft = { ...input, branches: isMulti(input) ? input.branches : [], groups: input.groups.map(syncFloors) };
  const me = await getCurrentUser();
  if (!me)
    return { error: "กรุณาสมัครหรือเข้าสู่ระบบก่อน แล้วค่อยตั้งค่ากิจการ" };
  if (me.role !== "owner")
    return { error: "ตั้งค่ากิจการได้เฉพาะเจ้าของกิจการ" };

  const bizName = draft.business.name.trim();
  if (!bizName) return { error: "กรุณาใส่ชื่อกิจการ" };
  // หลายสาขา: ชื่อแต่ละสาขาพิมพ์เอง · ที่เดียว: ใช้ชื่อกิจการ
  const names = branchNames(draft);
  const branches = [draft.branch, ...(draft.branches ?? [])].map((b, i) => ({
    name: (names[i] ?? "").trim(),
    address: (b.address ?? "").trim(),
  }));
  if (branches.some((b) => !b.name)) return { error: `กรุณาตั้งชื่อสาขาให้ครบ (แก้ได้ที่หน้า "สาขา")` };
  if (new Set(branches.map((b) => b.name)).size !== branches.length)
    return { error: `ชื่อสาขาซ้ำกัน (แก้ได้ที่หน้า "สาขา")` };
  if (branches.length > 20) return { error: "ตั้งค่าครั้งแรกเพิ่มได้ไม่เกิน 20 สาขา เพิ่มสาขาที่เหลือได้ในหน้าสาขา" };
  if (!draft.groups.length)
    return { error: "กรุณาเพิ่มรายการเช่าอย่างน้อย 1 แบบ" };
  for (const g of draft.groups) {
    if (!g.name.trim()) return { error: "กรุณาตั้งชื่อรายการเช่าให้ครบ" };
    if (!/^[A-Z0-9]{1,6}$/.test(g.prefix))
      return {
        error: `อักษรหน้ารหัสของ "${g.name}" ใช้ได้เฉพาะ A–Z และตัวเลข`,
      };
    const counts = branchCounts(g, draft);
    if (counts.some((n) => !Number.isInteger(n) || n < 0 || n > 500))
      return { error: `จำนวนของ "${g.name}" ต้องอยู่ระหว่าง 0–500 ต่อสาขา` };
    if (counts.reduce((a, n) => a + n, 0) < 1)
      return { error: `กรุณาใส่จำนวนของ "${g.name}"` };
    if (!(g.price > 0)) return { error: `กรุณาใส่ราคาของ "${g.name}"` };
  }
  const b = draft.billing;
  const accErr = bankAccountError(b.bankAccount);
  if (accErr) return { error: `${accErr} (แก้ได้ที่หน้า "บัญชีรับเงิน")` };
  const rates = { water_rate: parseRate(b.waterRate), electric_rate: parseRate(b.electricRate) };
  if ((rates.water_rate ?? 0) > 1000 || (rates.electric_rate ?? 0) > 1000)
    return { error: `ค่าน้ำค่าไฟต่อหน่วยต้องไม่เกิน 1,000 บาท (แก้ได้ที่หน้า "ค่าน้ำ ค่าไฟ")` };
  const image = logo?.image ?? null;
  if (
    image &&
    (image.length > 2_500_000 ||
      !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(image))
  )
    return { error: "รูปโลโก้ใช้ไม่ได้ ลองเลือกรูปใหม่ (PNG หรือ JPG)" };
  // พร้อมเพย์/เลขผู้เสียภาษีผิดรูปแบบ: ให้กลับไปแก้ (ไม่บันทึกเลขผิดลงบิล)
  const ppErr = promptpayError(draft.billing.promptpay);
  if (ppErr) return { error: `${ppErr} (แก้ได้ที่หน้า "บัญชีรับเงิน")` };
  if (draft.billing.taxId.trim()) {
    const taxErr = thaiIdError(draft.billing.taxId, "เลขประจำตัวผู้เสียภาษี");
    if (taxErr) return { error: `${taxErr} (แก้ได้ที่หน้า "บัญชีรับเงิน")` };
  }
  const categoryOfGroup = (g: Draft["groups"][number]): Category =>
    isCategory(g.category) ? g.category : "other";

  const supabase = await createClient();
  const { count } = await supabase
    .from("branches")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0)
    return { error: "กิจการนี้ตั้งค่าไปแล้ว ไปหน้าภาพรวมได้เลย" };

  const { data: meRow } = await supabase
    .from("app_users")
    .select("org_id")
    .eq("user_id", me.id)
    .maybeSingle();
  const orgId = (meRow as { org_id: string } | null)?.org_id;
  if (!orgId) return { error: "ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่" };

  // ชื่อกิจการ + ข้อมูลบนเอกสาร
  const notes: string[] = [];
  const billDay =
    typeof b.billDay === "number" ? clampInt(b.billDay, 1, 28, 1) : null;
  const dueDays = clampInt(b.dueDays, 0, 60, 5);
  const bankLines = [
    bankLine(b),
    b.promptpay.trim() && `พร้อมเพย์ ${formatPromptpay(b.promptpay)}`,
  ]
    .filter(Boolean)
    .join("\n");
  await supabase.from("orgs").update({ name: bizName }).eq("id", orgId);
  const c = draft.contract ?? {
    lessor: "",
    lateFee: 50,
    reclaimDay: 15,
    overstayFee: 200,
    dueSoonDays: 5,
    expiringSoonDays: 30,
  };
  const settingsPatch: Record<string, unknown> = {
    business_name: bizName,
    business_phone: formatPhone(draft.business.phone) || null,
    business_address: draft.branch.address.trim() || null,
    tax_id: b.taxId.replace(/\D/g, "") || null,
    lessor_name: c.lessor.trim().slice(0, 120) || bizName,
    bank_account: bankLines || null,
    late_fee_per_day: clampInt(c.lateFee, 0, 100000, 50),
    reclaim_day: clampInt(c.reclaimDay, 1, 28, 15),
    overstay_fee_per_day: clampInt(c.overstayFee, 0, 100000, 200),
    due_soon_days: clampInt(c.dueSoonDays, 1, 60, 5),
    expiring_soon_days: clampInt(c.expiringSoonDays, 1, 180, 30),
    deposit_months: clampInt(b.depositMonths, 0, 12, 1),
    // รอบบิล: "ทุกวันที่ X" = ตัดรอบวันเดียวกันทุกห้อง · ให้จ่ายภายใน N วันนับจากวันตัดรอบ
    bill_cycle_day: billDay,
    payment_due_days: dueDays,
    // บาทต่อหน่วย (ว่าง = ไม่คิดตามมิเตอร์)
    ...rates,
    // เลขวันที่ที่พิมพ์ในสัญญา (และใช้แทนเมื่อยังไม่ได้รัน 0028)
    rent_due_day: contractDueDay({ kind: "days", days: dueDays }, billDay ?? 1, 5),
  };
  let { error: setErr } = await supabase
    .from("settings")
    .update(settingsPatch)
    .eq("org_id", orgId);
  // ยังไม่ได้รันไฟล์อัปเดต (0025 / 0028): บันทึกส่วนอื่นไปก่อน
  for (let i = 0; i < 2 && setErr; i++) {
    if (missing(setErr, /deposit_months/)) delete settingsPatch.deposit_months;
    else if (missing(setErr, /bill_cycle_day|payment_due_days|water_rate|electric_rate/)) {
      delete settingsPatch.bill_cycle_day;
      delete settingsPatch.payment_due_days;
      delete settingsPatch.water_rate;
      delete settingsPatch.electric_rate;
      if (rates.water_rate || rates.electric_rate)
        notes.push("ยังบันทึกค่าน้ำค่าไฟไม่ได้ เพราะฐานข้อมูลยังไม่ได้อัปเดต (ไฟล์ 0028) อัปเดตแล้วตั้งอีกครั้งที่ ตั้งค่า › การออกบิล");
    } else break;
    ({ error: setErr } = await supabase
      .from("settings")
      .update(settingsPatch)
      .eq("org_id", orgId));
  }
  if (setErr)
    return { error: thaiError(setErr, "บันทึกข้อมูลกิจการไม่สำเร็จ") };

  // รายการเช่า = ประเภทห้องของกิจการนี้ (แทนค่าตั้งต้นที่ระบบใส่ไว้ตอนสมัคร)
  const { error: delErr } = await supabase
    .from("unit_types")
    .delete()
    .eq("org_id", orgId);
  if (delErr) return { error: thaiError(delErr, "บันทึกรายการเช่าไม่สำเร็จ") };
  const baseRow = (g: Draft["groups"][number], i: number) => ({
    org_id: orgId,
    code: g.prefix,
    kind: categoryOfGroup(g) === "parking" ? "parking" : "storage",
    size_label: g.size.trim() || null,
    code_prefix: g.prefix,
    // รายวัน: คอลัมน์นี้เก็บราคาต่อวัน (ชื่อคอลัมน์เดิมจากตอนรองรับแค่รายเดือน)
    default_monthly_price: g.price,
    sort_order: i + 1,
  });
  const fullRows = (withCategory: boolean) =>
    draft.groups.map((g, i) => ({
      ...baseRow(g, i),
      ...(withCategory ? { category: categoryOfGroup(g) } : {}),
      name: g.name.trim(),
      rate_period: g.period,
      // มัดจำ/ค่าปรับคืนช้า: เฉพาะสิ่งของที่จอง-ส่ง-คืน (สถานที่รายวันเก็บค่าเช่าอย่างเดียว)
      default_deposit: groupFlow(g) === "booking" ? Math.max(0, g.deposit ?? 0) : 0,
      late_fee: groupFlow(g) === "booking" ? Math.max(0, g.lateFee ?? 0) : 0,
    }));
  let { error: typeErr } = await supabase
    .from("unit_types")
    .insert(fullRows(true));
  // ยังไม่ได้รัน 0025 (ยังไม่มีหมวด): ระบบเดาหมวดจากชื่อแทน
  if (missing(typeErr, /category/))
    ({ error: typeErr } = await supabase
      .from("unit_types")
      .insert(fullRows(false)));
  // ยังไม่ได้รัน 0020: บันทึกแบบเดิม (ต่อท้ายชื่อด้วยวิธีคิดราคา) พอรัน 0020 ระบบแปลงให้เอง
  if (missingRateColumns(typeErr)) {
    ({ error: typeErr } = await supabase.from("unit_types").insert(
      draft.groups.map((g, i) => ({
        ...baseRow(g, i),
        name: `${g.name.trim()}${PERIOD_NOTE[g.period]}`,
      })),
    ));
  }
  // หมวดใหม่ต้องรัน SQL ก่อน: เสื้อผ้า/ชุด เครื่องประดับ = 0032 · อื่นๆ = 0041 · ออฟฟิศ = 0042
  if (typeErr && /unit_types_category_check/.test(typeErr.message ?? ""))
    return { error: `ฐานข้อมูลยังไม่รองรับหมวดที่เลือก กรุณารันไฟล์ ${categorySql(draft.groups.map((g) => g.category))} ใน Supabase > SQL Editor ก่อน` };
  if (typeErr)
    return { error: thaiError(typeErr, "บันทึกรายการเช่าไม่สำเร็จ") };

  // ทุกสาขา พร้อมช่องเช่าตามจำนวนของสาขานั้น (สาขาแรก = count, สาขาอื่น = split)
  // ไม่สร้างผังให้อัตโนมัติ: ผู้ใช้เลือกในขั้น "ผังสถานที่" แล้วจัดเองในหน้าจัดผัง (หน้าเสร็จพาไปสาขาแรก)
  let firstBranchId: string | undefined;
  for (const [i, br] of branches.entries()) {
    // เลขตามชั้น (101, 102): สร้างห้องพร้อมเลขเองด้านล่าง ไม่ให้ create_branch เรียงเป็น A-01
    const countOf = (g: Draft["groups"][number]) => (g.floors ? 0 : (branchCounts(g, draft)[i] ?? 0));
    const { data: branchId, error: brErr } = await supabase.rpc("create_branch", {
      p_name: br.name,
      p_address: br.address,
      p_phone: draft.business.phone.trim(),
      p_note: "",
      p_counts: Object.fromEntries(draft.groups.map((g) => [g.prefix, countOf(g)])),
    });
    if (brErr)
      return {
        error:
          i === 0
            ? thaiError(brErr, "สร้างสาขาไม่สำเร็จ")
            : `${thaiError(brErr, `สร้าง${br.name}ไม่สำเร็จ`)} · สาขาก่อนหน้าสร้างแล้ว เพิ่มสาขาที่เหลือได้ในหน้าสาขา`,
      };

    if (i === 0 && typeof branchId === "string") firstBranchId = branchId;
    const codes = branchCodes(draft, i);
    const rooms = draft.groups
      .filter((g) => g.floors)
      .flatMap((g) => codes[g.id].map((code) => ({ branch_id: branchId as string, unit_type_code: g.prefix, code })));
    const { error: roomErr } = rooms.length ? await supabase.from("units").insert(rooms) : { error: null };
    // สาขาสร้างแล้ว ย้อนไม่ได้: เปิดใช้งานต่อ แล้วบอกให้เพิ่มห้องเอง
    if (roomErr) {
      console.error("onboarding rooms", roomErr.message);
      notes.push(`ยังสร้างห้องของ${br.name}ไม่สำเร็จ เพิ่มได้ที่หน้ารายการเช่า`);
    }
  }

  // สัญญาของกิจการนี้: 1 ฉบับต่อหมวดและชนิดการเช่า เก็บเป็นของบัญชีนี้เอง แก้ได้ในหน้าตั้งค่า > สัญญาเช่า
  const templates = new Map<
    string,
    { category: Category; period: TemplatePeriod }
  >();
  for (const g of draft.groups) {
    // สถานที่รายวันไม่มีสัญญา (เก็บค่าเช่ารายวัน ได้ใบเสร็จ)
    if (groupFlow(g) === "daily") continue;
    const category = categoryOfGroup(g);
    const period: TemplatePeriod = g.period === "month" ? "month" : "short";
    templates.set(`${category}:${period}`, { category, period });
  }
  // บันทึกเฉพาะสัญญาที่ปรับข้อตกลงเอง · ไม่ได้แก้ = ไม่บันทึก ใช้ชุดตั้งต้น (อัปเดตตามระบบ)
  const own = (t: { category: Category; period: TemplatePeriod }) => {
    const v = draft.templates?.[templateKey(t.category, t.period)];
    if (typeof v !== "string" || !v.trim() || v.length > 30000) return null;
    const doc = parseDoc(v);
    if (doc) return isDefaultDoc(doc, t.category, t.period) ? null : serializeDoc(doc);
    return v;
  };
  const rows = [...templates.values()]
    .map((t) => ({ org_id: orgId, ...t, body: own(t) }))
    .filter((r): r is typeof r & { body: string } => r.body !== null);
  const { error: tplErr } = rows.length
    ? await supabase.from("contract_templates").upsert(rows, { onConflict: "org_id,category,period" })
    : { error: null };
  if (tplErr && missing(tplErr, /contract_templates|period/)) {
    // ยังไม่ได้รัน 0025: เก็บฉบับที่แก้เองของห้องเก็บของ/ที่จอดรถรายเดือนไว้ที่เดิมก่อน
    const legacy: Record<string, string> = {};
    const st = own({ category: "storage", period: "month" });
    const pk = own({ category: "parking", period: "month" });
    if (st) legacy.contract_template_storage = st;
    if (pk) legacy.contract_template_parking = pk;
    if (Object.keys(legacy).length)
      await supabase.from("settings").update(legacy).eq("org_id", orgId);
  } else if (tplErr)
    console.error("onboarding contract_templates", tplErr.message);

  // โลโก้/ลายน้ำบนเอกสารของกิจการนี้ (ไม่บังคับ)
  if (image && logo) {
    const wm: Record<string, unknown> = {
      image,
      enabled: true,
      opacity: clampInt(logo.opacity, 2, 30, 10),
      size: clampInt(logo.size, 20, 90, 55),
      pos_x: clampInt(logo.x, 0, 100, 50),
      pos_y: clampInt(logo.y, 0, 100, 50),
    };
    let { error: wmErr } = await supabase
      .from("doc_watermark")
      .update(wm)
      .eq("org_id", orgId);
    // ยังไม่ได้รัน 0013 (ตำแหน่งลายน้ำ): บันทึกแบบกลางหน้า
    if (wmErr && /pos_/.test(wmErr.message ?? "")) {
      delete wm.pos_x;
      delete wm.pos_y;
      ({ error: wmErr } = await supabase
        .from("doc_watermark")
        .update(wm)
        .eq("org_id", orgId));
    }
    if (wmErr) console.error("onboarding watermark", wmErr.message);
  }

  // ไม่สั่ง revalidatePath ตรงนี้: จะทำให้หน้า /start โหลดใหม่ เห็นว่ามีสาขาแล้ว และพาไปหน้าภาพรวมทันที
  // จนหน้า "เรียบร้อย" ขึ้นแวบเดียวแล้วหาย (หน้าในระบบอ่านข้อมูลสดทุกครั้งอยู่แล้ว)
  // id = สาขาแรก (หน้าเสร็จใช้ลิงก์ไปหน้าจัดผัง)
  return { ok: true, id: firstBranchId, message: notes.join(" · ") || undefined };
}

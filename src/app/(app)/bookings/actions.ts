"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownerOnlyError } from "@/lib/auth";
import {
  isLocalDateTime,
  isShortPeriod,
  latePeriods,
  localToIso,
  round2,
  settle,
  thDay,
  thRange,
  thTime,
  toRatePeriod,
  type BookingStatus,
  type BookingPeriod,
} from "@/lib/bookings";
import { bookingDiscount, DISCOUNT_SQL_TEXT, missingDiscount } from "@/lib/discount";
import { thaiError } from "@/lib/errors";
import { isMoney, num, reqStr, str } from "@/lib/form";
import { docFor, docLabel, type DocKind } from "@/lib/rental-docs";
import { getItemTerms, termsOf } from "@/lib/item-terms";
import { createClient } from "@/lib/supabase/server";
import { cardReady, cardValues, readCard, removeCard, requireCard, uploadCard } from "@/lib/tenant-id-card";
import { formatPhone, passportError, thaiIdError } from "@/lib/thai-validate";
import { categoryOf } from "@/lib/categories";
import type { ActionState } from "@/lib/types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const MISSING_DB = "ฐานข้อมูลยังไม่รองรับการจอง กรุณารันไฟล์ 0020_short_rentals.sql ใน Supabase > SQL Editor ก่อน";

function bookingError(err: { code?: string; message?: string } | null, fallback: string) {
  if (!err) return fallback;
  if (err.code === "23P01") return "ช่วงเวลานี้ของชิ้นนี้ถูกจองไปแล้ว เลือกเวลาอื่นหรือของชิ้นอื่น";
  if (err.code === "42P01" || err.code === "PGRST205" || /bookings/.test(err.message ?? "") && /does not exist|schema cache/.test(err.message ?? "")) {
    return MISSING_DB;
  }
  return thaiError(err, fallback);
}

/** การจองที่ชนกับช่วงเวลานี้ (ใช้บอกผู้ใช้ว่าชนกับใคร) */
async function findClash(supabase: Supabase, unitId: string, startIso: string, endIso: string, exceptId?: string) {
  let q = supabase
    .from("v_bookings")
    .select("booking_no, tenant_name, start_at, end_at")
    .eq("unit_id", unitId)
    .in("status", ["reserved", "out"])
    .lt("start_at", endIso)
    .gt("end_at", startIso)
    .order("start_at")
    .limit(1);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  const c = data?.[0] as { booking_no: string; tenant_name: string; start_at: string; end_at: string } | undefined;
  if (c) return `ชนกับการจอง ${c.booking_no} ของ ${c.tenant_name} (${thRange(c.start_at, c.end_at)})`;

  // ของที่ส่งไปแล้วเลยเวลาคืนแต่ยังไม่รับคืน: ถือว่ายังไม่กลับมา จองช่วงไหนก็ไม่ได้จนกว่าจะบันทึกรับคืน
  let o = supabase
    .from("v_bookings")
    .select("booking_no, tenant_name, end_at")
    .eq("unit_id", unitId)
    .eq("status", "out")
    .lte("end_at", new Date().toISOString())
    .limit(1);
  if (exceptId) o = o.neq("id", exceptId);
  const { data: late } = await o;
  const l = late?.[0] as { booking_no: string; tenant_name: string; end_at: string } | undefined;
  return l
    ? `ชิ้นนี้ยังไม่ได้รับคืนจากการจอง ${l.booking_no} ของ ${l.tenant_name} (เลยเวลาคืน ${thDay(l.end_at)} ${thTime(l.end_at)}) บันทึกรับคืนก่อนจึงจะจองใหม่ได้`
    : null;
}

/** รูปที่อัปโหลดจากเบราว์เซอร์แล้ว: รับเฉพาะไฟล์ในโฟลเดอร์ของการจองนี้ */
function readPhotos(fd: FormData, bookingId: string) {
  const raw = fd.getAll("photo").filter((v): v is string => typeof v === "string");
  return raw.filter((p) => p.startsWith(`${bookingId}/`) && /^[\w-]+\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(p)).slice(0, 12);
}

/* ===== บันทึกการรับ/คืนเงินทีละครั้ง พร้อมวิธีรับเงิน (ตาราง booking_payments จาก 0030) ===== */
const MONEY_METHODS = ["transfer", "cash", "credit_card"] as const;
type MoneyMethod = (typeof MONEY_METHODS)[number];
type MoneyKind = "receive" | "extra" | "refund";

function readMethod(fd: FormData, name = "method"): MoneyMethod | null {
  const v = reqStr(fd, name);
  return (MONEY_METHODS as readonly string[]).includes(v) ? (v as MoneyMethod) : null;
}

/** ยังไม่ได้รัน 0030 = ไม่มีตาราง (ข้ามไป ยอดรวมในการจองยังบันทึกครบ) */
function missingLedger(err: { code?: string; message?: string }) {
  return err.code === "42P01" || err.code === "PGRST205" || /booking_payments/.test(err.message ?? "");
}

/**
 * บันทึกการรับ/คืนเงิน 1 ครั้ง หลังอัปเดตยอดรวมในการจองสำเร็จแล้ว
 * warn = ข้อความเตือนถ้าบันทึกไม่สำเร็จ (ยอดรวมในการจองบันทึกแล้ว จึงไม่ย้อนกลับ)
 * receipt = id ของรายการรับเงิน ใช้บอกว่ารับเงินแล้ว (คืนเงินไม่มีใบเสร็จ)
 */
async function logMoney(
  supabase: Supabase,
  bookingId: string,
  kind: MoneyKind,
  amount: number,
  method: MoneyMethod | null,
): Promise<{ warn: string; receipt?: string }> {
  if (!(amount > 0) || !method) return { warn: "" };
  const { data, error } = await supabase
    .from("booking_payments")
    .insert({ booking_id: bookingId, kind, amount: round2(amount), method })
    .select("id")
    .single();
  if (!error) return { warn: "", receipt: kind === "refund" ? undefined : (data?.id as string | undefined) };
  if (missingLedger(error)) return { warn: "" };
  return { warn: " (แต่บันทึกวิธีรับเงินไม่สำเร็จ)" };
}

/**
 * ผู้เช่าใหม่จากหน้าจอง: ชื่อ เบอร์ เลขบัตร และรูปบัตร 1 ใบ (เช่ารถ = ใบขับขี่ · อื่นๆ = บัตรประชาชน/พาสปอร์ต)
 * เลขบัตรตรงกับผู้เช่าเดิมที่ชื่อเดียวกัน = ใช้รายเดิม (เช่น กดบันทึกซ้ำหลังการจองไม่สำเร็จ) ไม่เพิ่มซ้ำ
 */
async function newTenant(supabase: Supabase, name: string, phone: string, doc: DocKind | null, start: string, fd: FormData): Promise<{ id: string } | { error: string }> {
  const passport = fd.get("new_id_doc") === "passport";
  const raw = str(fd, "new_id_number");
  if (!raw) return { error: `กรุณากรอก${passport ? "เลขพาสปอร์ต" : "เลขบัตรประชาชน"}ของผู้เช่า` };
  const bad = passport ? passportError(raw) : thaiIdError(raw, "เลขบัตรประชาชน");
  if (bad) return { error: bad };
  const idNumber = raw.replace(/[\s-]/g, "").toUpperCase();

  const { data: same } = await supabase.from("tenants").select("id, full_name").eq("id_number", idNumber).limit(1).maybeSingle();
  if (same) {
    if (same.full_name !== name) return { error: `เลขบัตรนี้เป็นของ ${same.full_name} อยู่แล้ว กด “เลือกผู้เช่าเดิม” แล้วเลือกชื่อนี้` };
    const problem = doc ? await requireCard(supabase, same.id, doc, start, fd) : null;
    return problem ? { error: problem } : { id: same.id };
  }

  const kind = doc ?? "id";
  const card = readCard(fd, kind);
  if (card.error) return { error: card.error };
  if (!card.file && (await cardReady(kind))) return { error: `กรุณาแนบรูป${docLabel(kind, { passport })}ของผู้เช่า` };
  let extra: Record<string, string | null> = {};
  let path: string | null = null;
  if (card.file) {
    const expires = str(fd, "license_expires_on");
    if (kind === "license" && expires && expires < start.slice(0, 10)) return { error: "ใบขับขี่ที่แนบหมดอายุก่อนวันรับรถ" };
    const up = await uploadCard(supabase, card.file);
    if ("error" in up) return { error: up.error };
    path = up.path;
    const row = cardValues(fd, kind, path);
    if ("error" in row) {
      await removeCard(supabase, path);
      return { error: row.error };
    }
    extra = row.values;
  }
  const { data, error } = await supabase
    .from("tenants")
    .insert({ full_name: name, phone: formatPhone(phone), id_number: idNumber, ...extra })
    .select("id")
    .single();
  if (error || !data) {
    await removeCard(supabase, path);
    return { error: thaiError(error, "บันทึกผู้เช่าใหม่ไม่สำเร็จ") };
  }
  return { id: data.id as string };
}

/* ===== จองใหม่ ===== */
export async function createBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const unitId = reqStr(fd, "unit_id");
  let tenantId = reqStr(fd, "tenant_id");
  const start = str(fd, "start_local");
  const end = str(fd, "end_local");
  const fullRent = num(fd, "rent_amount");
  const discount = num(fd, "discount") ?? 0;
  const deposit = num(fd, "deposit_amount") ?? 0;
  const received = num(fd, "received_amount") ?? 0;

  if (!unitId) return { error: "กรุณาเลือกของที่จะให้เช่า" };
  if (!isLocalDateTime(start) || !isLocalDateTime(end)) return { error: "กรุณาระบุวันเวลารับของและคืนของ" };
  const startIso = localToIso(start);
  const endIso = localToIso(end);
  if (Date.parse(endIso) <= Date.parse(startIso)) return { error: "เวลาคืนของต้องหลังเวลารับของ" };
  if (!isMoney(fullRent)) return { error: "ค่าเช่าไม่ถูกต้อง" };
  if (!isMoney(discount)) return { error: "ส่วนลดไม่ถูกต้อง" };
  if (discount > fullRent) return { error: "ส่วนลดมากกว่าค่าเช่า" };
  // ค่าเช่าที่บันทึก = หลังหักส่วนลด (ส่วนลดเก็บแยกไว้แสดงในใบเสร็จ)
  const rent = round2(fullRent - discount);
  if (!isMoney(deposit)) return { error: "มัดจำไม่ถูกต้อง" };
  if (!isMoney(received)) return { error: "ยอดที่รับเงินแล้วไม่ถูกต้อง" };
  if (received > rent + deposit) return { error: "รับเงินเกินค่าเช่ารวมมัดจำ" };
  const method = readMethod(fd);
  if (received > 0 && !method) return { error: "กรุณาเลือกวิธีรับเงิน" };

  const supabase = await createClient();
  const { data: unitRow } = await supabase
    .from("v_units")
    .select("id, unit_type_code, effective_price, status")
    .eq("id", unitId)
    .maybeSingle();
  const unit = unitRow as { id: string; unit_type_code: string; effective_price: number; status: string } | null;
  if (!unit) return { error: "ไม่พบของชิ้นนี้" };
  if (unit.status === "inactive" || unit.status === "maintenance") return { error: "ของชิ้นนี้ปิดใช้งานหรือส่งซ่อมอยู่ จองไม่ได้" };
  const { data: typeRow, error: typeErr } = await supabase
    .from("unit_types")
    .select("*")
    .eq("code", unit.unit_type_code)
    .maybeSingle();
  if (typeErr) return { error: bookingError(typeErr, "โหลดข้อมูลรายการเช่าไม่สำเร็จ") };
  const type = typeRow as { name: string; rate_period: string; late_fee: number; category?: string | null; kind?: string } | null;
  if (!type || !isShortPeriod(type.rate_period)) return { error: "ของชิ้นนี้ให้เช่ารายเดือน ใช้การทำสัญญาแทนการจอง" };

  const clash = await findClash(supabase, unitId, startIso, endIso);
  if (clash) return { error: clash };
  // ค่าปรับคืนช้า: ของชิ้นนี้ (0045) ไม่งั้นของแบบ
  const terms = termsOf((await getItemTerms(supabase, [unitId]))?.get(unitId), type);

  // บัตรที่ต้องแนบ: รถ = ใบขับขี่ · ของอื่น = บัตรประชาชน
  const doc = docFor(categoryOf(type), type.name);

  // ผู้เช่าใหม่ (กรอกในหน้าจอง)
  if (!tenantId) {
    const name = str(fd, "new_name");
    const phone = str(fd, "new_phone");
    if (!name || !phone) return { error: "กรุณาเลือกผู้เช่า หรือกรอกชื่อและเบอร์โทรผู้เช่าใหม่" };
    const res = await newTenant(supabase, name.slice(0, 120), phone.slice(0, 30), doc, start, fd);
    if ("error" in res) return { error: res.error };
    tenantId = res.id;
  } else if (doc) {
    const problem = await requireCard(supabase, tenantId, doc, start, fd);
    if (problem) return { error: problem };
  }

  const { data, error } = await supabase
    .from("bookings")
    .insert({
      booking_no: "",
      unit_id: unitId,
      tenant_id: tenantId,
      start_at: startIso,
      end_at: endIso,
      // จองใหม่คิดรายวันเท่านั้น (ประเภทรายชั่วโมงเก่าที่ยังไม่ได้รัน 0029 ก็คิดเป็นรายวัน)
      rate_period: "day",
      rate: Number(unit.effective_price),
      rent_amount: rent,
      deposit_amount: deposit,
      late_fee_rate: terms.late_fee,
      received_amount: received,
      note: str(fd, "note"),
      ...(discount > 0 ? { discount } : {}),
    })
    .select("id")
    .single();
  if (discount > 0 && missingDiscount(error)) return { error: DISCOUNT_SQL_TEXT };
  if (error || !data) return { error: bookingError(error, "บันทึกการจองไม่สำเร็จ") };
  await logMoney(supabase, data.id as string, "receive", received, method);

  revalidatePath("/bookings");
  redirect(`/bookings/${data.id}?created=1`);
}

async function loadBooking(supabase: Supabase, id: string) {
  const { data, error } = await supabase
    .from("bookings")
    .select("id, unit_id, status, start_at, end_at, rate_period, rate, rent_amount, deposit_amount, late_fee_rate, received_amount")
    .eq("id", id)
    .maybeSingle();
  if (error) return { error: bookingError(error, "โหลดการจองไม่สำเร็จ") };
  if (!data) return { error: "ไม่พบการจองนี้" };
  return {
    booking: data as {
      id: string;
      unit_id: string;
      status: BookingStatus;
      start_at: string;
      end_at: string;
      rate_period: BookingPeriod;
      rate: number;
      rent_amount: number;
      deposit_amount: number;
      late_fee_rate: number;
      received_amount: number;
    },
  };
}

const RACE = "การจองนี้เพิ่งถูกแก้ไขจากอีกเครื่อง กรุณารีเฟรชหน้าแล้วลองใหม่";

/** receipt = id รายการรับเงิน (มี = หน้าจอขึ้นว่ารับเงินแล้ว) */
function done(id: string, message: string, receipt?: string): ActionState {
  revalidatePath("/bookings");
  revalidatePath(`/bookings/${id}`);
  return { ok: true, message, id: receipt };
}

/* ===== ส่วนลดของการจอง (0 = เอาออก) ===== */
export async function setBookingDiscount(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const discount = num(fd, "discount");
  if (!isMoney(discount)) return { error: "ส่วนลดไม่ถูกต้อง" };
  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "reserved" && b.status !== "out") return { error: "การจองนี้ปิดไปแล้ว" };
  const full = round2(Number(b.rent_amount) + (await bookingDiscount(supabase, id)));
  if (discount > full) return { error: "ส่วนลดมากกว่าค่าเช่า" };
  const rent = round2(full - discount);
  // ค่าเช่าต้องยังเป็นยอดที่เพิ่งอ่าน (กันสองเครื่องแก้พร้อมกันแล้วหักส่วนลดซ้ำ)
  const { data, error } = await supabase
    .from("bookings")
    .update({ discount: round2(discount), rent_amount: rent })
    .eq("id", id)
    .eq("rent_amount", b.rent_amount)
    .select("id");
  if (missingDiscount(error)) return { error: DISCOUNT_SQL_TEXT };
  if (error) return { error: bookingError(error, "บันทึกส่วนลดไม่สำเร็จ") };
  if (!data?.length) return { error: "ยอดของการจองนี้เพิ่งเปลี่ยน กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง" };
  const over = round2(Number(b.received_amount) - rent - Number(b.deposit_amount));
  return done(id, over > 0 ? `บันทึกส่วนลดแล้ว รับเงินมาเกิน ${over.toLocaleString("th-TH")} บาท ระบบคืนให้ตอนรับของคืน` : "บันทึกส่วนลดแล้ว");
}

/* ===== ส่งของให้ผู้เช่า ===== */
export async function handOver(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const more = num(fd, "receive_now") ?? 0;
  if (!isMoney(more)) return { error: "ยอดรับเงินไม่ถูกต้อง" };
  const method = readMethod(fd);
  if (more > 0 && !method) return { error: "กรุณาเลือกวิธีรับเงิน" };

  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "reserved") return { error: "การจองนี้ส่งของไปแล้วหรือปิดไปแล้ว" };
  const received = round2(Number(b.received_amount) + more);
  if (received > Number(b.rent_amount) + Number(b.deposit_amount)) return { error: "รับเงินเกินค่าเช่ารวมมัดจำ" };

  const { data: rows, error } = await supabase
    .from("bookings")
    .update({
      status: "out",
      picked_up_at: new Date().toISOString(),
      out_condition: str(fd, "condition"),
      out_photos: readPhotos(fd, id),
      received_amount: received,
    })
    .eq("id", id)
    .eq("status", "reserved")
    .select("id");
  if (error) return { error: bookingError(error, "บันทึกการส่งของไม่สำเร็จ") };
  if (!rows?.length) return { error: RACE };
  const { warn, receipt } = await logMoney(supabase, id, "receive", more, method);
  return done(id, `บันทึกการส่งของแล้ว${warn}`, receipt);
}

/* ===== รับของคืน ตรวจสภาพ คิดค่าปรับ และคืนมัดจำ ===== */
export async function returnItem(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const at = str(fd, "returned_local");
  const damage = num(fd, "damage_fee") ?? 0;
  const lateInput = num(fd, "late_fee");
  if (!isLocalDateTime(at)) return { error: "กรุณาระบุเวลาที่รับคืน" };
  const returnedIso = localToIso(at);
  if (Date.parse(returnedIso) > Date.now() + 5 * 60_000) return { error: "เวลารับคืนต้องไม่เกินเวลาปัจจุบัน" };
  if (!isMoney(damage)) return { error: "ค่าเสียหายไม่ถูกต้อง" };

  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "out") return { error: "การจองนี้ยังไม่ได้ส่งของ หรือรับคืนไปแล้ว" };

  const suggested = round2(latePeriods(b.end_at, returnedIso, b.rate_period) * Number(b.late_fee_rate));
  const late = lateInput ?? suggested;
  if (!isMoney(late)) return { error: "ค่าปรับคืนช้าไม่ถูกต้อง" };
  const s = settle({ received: Number(b.received_amount), rent: Number(b.rent_amount), lateFee: late, damageFee: damage });
  const method = readMethod(fd);
  if ((s.collect > 0 || s.refund > 0) && !method) return { error: s.collect > 0 ? "กรุณาเลือกวิธีรับเงิน" : "กรุณาเลือกวิธีคืนเงิน" };

  const { data: rows, error } = await supabase
    .from("bookings")
    .update({
      status: "returned",
      returned_at: returnedIso,
      in_condition: str(fd, "condition"),
      in_photos: readPhotos(fd, id),
      late_fee: late,
      damage_fee: damage,
      refund_amount: s.refund,
      extra_received: s.collect,
    })
    .eq("id", id)
    .eq("status", "out")
    .select("id");
  if (error) return { error: bookingError(error, "บันทึกการรับคืนไม่สำเร็จ") };
  if (!rows?.length) return { error: RACE };
  const { warn, receipt } =
    s.collect > 0 ? await logMoney(supabase, id, "extra", s.collect, method) : await logMoney(supabase, id, "refund", s.refund, method);
  return done(id, `รับคืนเรียบร้อย ปิดการจองแล้ว${warn}`, receipt);
}

/* ===== รับเงินเพิ่ม (ก่อนส่งของ หรือระหว่างเช่า) ===== */
export async function receivePayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const amount = num(fd, "amount");
  if (!isMoney(amount, { allowZero: false })) return { error: "กรุณากรอกยอดเงินที่รับ" };
  const method = readMethod(fd);
  if (!method) return { error: "กรุณาเลือกวิธีรับเงิน" };

  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "reserved" && b.status !== "out") return { error: "การจองนี้ปิดไปแล้ว" };
  const received = round2(Number(b.received_amount) + amount);
  if (received > Number(b.rent_amount) + Number(b.deposit_amount)) return { error: "รับเงินเกินค่าเช่ารวมมัดจำ" };

  const { data: rows, error } = await supabase
    .from("bookings")
    .update({ received_amount: received })
    .eq("id", id)
    .eq("received_amount", b.received_amount)
    .select("id");
  if (error) return { error: bookingError(error, "บันทึกการรับเงินไม่สำเร็จ") };
  if (!rows?.length) return { error: RACE };
  const { warn, receipt } = await logMoney(supabase, id, "receive", amount, method);
  return done(id, `บันทึกการรับเงินแล้ว${warn}`, receipt);
}

/* ===== ขยายเวลาคืน (เช่าต่อ) ===== */
export async function extendBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const end = str(fd, "end_local");
  const newStart = str(fd, "start_local");
  const rent = num(fd, "rent_amount");
  if (!isLocalDateTime(end)) return { error: "กรุณาระบุเวลาคืนใหม่" };
  if (newStart && !isLocalDateTime(newStart)) return { error: "กรุณาระบุเวลารับของใหม่" };
  if (!isMoney(rent)) return { error: "ค่าเช่าไม่ถูกต้อง" };

  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "reserved" && b.status !== "out") return { error: "การจองนี้ปิดไปแล้ว" };
  const endIso = localToIso(end);
  // เปลี่ยนวันรับได้เฉพาะตอนยังไม่ส่งของ (ฐานข้อมูลกันไว้อีกชั้น)
  const startIso = newStart && b.status === "reserved" ? localToIso(newStart) : b.start_at;
  if (Date.parse(endIso) <= Date.parse(startIso)) return { error: "เวลาคืนต้องหลังเวลารับของ" };
  const clash = await findClash(supabase, b.unit_id, startIso, endIso, id);
  if (clash) return { error: clash };

  const { error } = await supabase
    .from("bookings")
    .update({ start_at: startIso, end_at: endIso, rent_amount: round2(rent) })
    .eq("id", id);
  if (error) return { error: bookingError(error, "เปลี่ยนวันเวลาไม่สำเร็จ") };
  return done(id, "เปลี่ยนวันเวลาแล้ว");
}

/* ===== ยกเลิก (ก่อนส่งของเท่านั้น) ===== */
export async function cancelBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const refund = num(fd, "refund") ?? 0;
  if (!isMoney(refund)) return { error: "ยอดคืนเงินไม่ถูกต้อง" };
  const method = readMethod(fd);
  if (refund > 0 && !method) return { error: "กรุณาเลือกวิธีคืนเงิน" };

  const supabase = await createClient();
  const res = await loadBooking(supabase, id);
  if ("error" in res) return { error: res.error };
  const b = res.booking;
  if (b.status !== "reserved") return { error: "ยกเลิกได้เฉพาะการจองที่ยังไม่ส่งของ" };
  if (refund > Number(b.received_amount)) return { error: "คืนเงินเกินยอดที่รับไว้" };

  const { data: rows, error } = await supabase
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancel_reason: str(fd, "reason"),
      refund_amount: refund,
    })
    .eq("id", id)
    .eq("status", "reserved")
    .select("id");
  if (error) return { error: bookingError(error, "ยกเลิกการจองไม่สำเร็จ") };
  if (!rows?.length) return { error: RACE };
  const { warn } = await logMoney(supabase, id, "refund", refund, method);
  return done(id, `ยกเลิกการจองแล้ว${warn}`);
}

/* ===== ตั้งค่ารายการเช่า: วิธีคิดราคา มัดจำ ค่าปรับ (เฉพาะ Owner) ===== */
export async function saveRentalType(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const code = reqStr(fd, "code");
  const period = reqStr(fd, "rate_period");
  const deposit = num(fd, "default_deposit") ?? 0;
  const lateFee = num(fd, "late_fee") ?? 0;
  if (!code) return { error: "ไม่พบประเภทรายการเช่า" };
  if (period !== "month" && period !== "day") return { error: "กรุณาเลือกวิธีคิดราคา (รายเดือน หรือ รายวัน)" };
  if (!isMoney(deposit)) return { error: "มัดจำไม่ถูกต้อง" };
  if (!isMoney(lateFee)) return { error: "ค่าปรับไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data: cur } = await supabase.from("unit_types").select("rate_period").eq("code", code).maybeSingle();
  if (cur && toRatePeriod(cur.rate_period) !== period) {
    const blocked = await periodChangeBlocker(supabase, code, period);
    if (blocked) return { error: blocked };
  }
  const { error } = await supabase
    .from("unit_types")
    .update({ rate_period: period, default_deposit: deposit, late_fee: lateFee })
    .eq("code", code);
  if (error) return { error: bookingError(error, "บันทึกไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกแล้ว" };
}

/**
 * เปลี่ยนวิธีคิดราคาได้เฉพาะเมื่อไม่มีงานค้างของวิธีเดิม
 * รายเดือน → รายวัน: ต้องไม่มีสัญญาที่ใช้งานอยู่ (ไม่อย่างนั้นสัญญารายเดือนจะค้างอยู่กับของเช่ารายวัน)
 * รายวัน → รายเดือน: ต้องไม่มีการจองที่ยังไม่ปิด (จองไว้ / อยู่กับผู้เช่า)
 * ตรวจไม่สำเร็จ = ไม่ให้เปลี่ยน (กันข้อมูลปน)
 */
async function periodChangeBlocker(supabase: Supabase, code: string, to: "month" | "day"): Promise<string | null> {
  if (to === "day") {
    const { count, error } = await supabase
      .from("contracts")
      .select("id, unit:units!inner(unit_type_code)", { count: "exact", head: true })
      .eq("status", "active")
      .eq("unit.unit_type_code", code);
    if (error) return "ตรวจสอบสัญญาของประเภทนี้ไม่สำเร็จ ลองใหม่อีกครั้ง";
    return count
      ? `ยังมีสัญญาเช่ารายเดือนที่ใช้งานอยู่ ${count} สัญญาในประเภทนี้ เปลี่ยนเป็นรายวันไม่ได้ ให้ทำ "ย้ายออก / สิ้นสุดสัญญา" ให้ครบก่อน`
      : null;
  }
  const { count, error } = await supabase
    .from("bookings")
    .select("id, unit:units!inner(unit_type_code)", { count: "exact", head: true })
    .in("status", ["reserved", "out"])
    .eq("unit.unit_type_code", code);
  if (error) return "ตรวจสอบการจองของประเภทนี้ไม่สำเร็จ ลองใหม่อีกครั้ง";
  return count
    ? `ยังมีการจองที่ยังไม่ปิด ${count} รายการในประเภทนี้ (จองไว้ / อยู่กับผู้เช่า) เปลี่ยนเป็นรายเดือนไม่ได้ ให้รับคืนหรือยกเลิกก่อน`
    : null;
}

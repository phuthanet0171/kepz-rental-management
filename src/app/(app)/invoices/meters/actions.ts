"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { thaiError } from "@/lib/errors";
import { isDate } from "@/lib/form";
import { todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

export type MeterEntry = { unit_id: string; kind: "water" | "electric"; value: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * บันทึกเลขมิเตอร์ของวันที่จด (ทั้งเจ้าของและพนักงานจดได้)
 * ช่องว่างที่เคยมีเลข = ลบเลขนั้น (เฉพาะเจ้าของ และเฉพาะเลขที่ยังไม่ได้ออกบิล)
 */
export async function saveMeterReadings(date: string, entries: MeterEntry[]): Promise<ActionState> {
  const me = await getCurrentUser();
  if (!me) return { error: "กรุณาเข้าสู่ระบบใหม่" };
  if (!isDate(date) || date > todayTH()) return { error: "วันที่จดต้องไม่เกินวันนี้" };
  if (!Array.isArray(entries) || entries.length > 3000) return { error: "ข้อมูลไม่ถูกต้อง" };

  const rows: { unit_id: string; kind: "water" | "electric"; read_on: string; value: number }[] = [];
  const clears: { unit_id: string; kind: "water" | "electric" }[] = [];
  for (const e of entries) {
    if (!UUID.test(e.unit_id) || (e.kind !== "water" && e.kind !== "electric")) return { error: "ข้อมูลไม่ถูกต้อง" };
    const raw = String(e.value ?? "").replace(/,/g, "").trim();
    if (raw === "") {
      clears.push({ unit_id: e.unit_id, kind: e.kind });
      continue;
    }
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0 || v >= 1e10 || Math.abs(Math.round(v * 100) - v * 100) > 1e-6) {
      return { error: `เลขมิเตอร์ "${e.value}" ไม่ถูกต้อง (ตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง)` };
    }
    rows.push({ unit_id: e.unit_id, kind: e.kind, read_on: date, value: v });
  }

  const supabase = await createClient();
  const unitIds = [...new Set([...rows, ...clears].map((r) => r.unit_id))];
  if (!unitIds.length) return { ok: true, message: "ไม่มีเลขที่เปลี่ยน" };

  // เลขเดิมของวันนั้น: ข้ามเลขที่ไม่เปลี่ยน และเลขที่ออกบิลไปแล้ว (แก้ไม่ได้)
  const { data: existing, error: exErr } = await supabase
    .from("v_meter_readings")
    .select("id, unit_id, kind, value, billed")
    .eq("read_on", date)
    .in("unit_id", unitIds);
  if (exErr) {
    if (["PGRST205", "42P01"].includes(exErr.code ?? "")) {
      return { error: "ยังจดมิเตอร์ไม่ได้ กรุณารันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน" };
    }
    return { error: thaiError(exErr, "อ่านเลขมิเตอร์เดิมไม่สำเร็จ") };
  }
  const old = new Map(
    ((existing ?? []) as { id: string; unit_id: string; kind: string; value: number; billed: boolean }[]).map((r) => [
      `${r.unit_id}:${r.kind}`,
      r,
    ]),
  );
  let locked = 0;
  const upserts = rows.filter((r) => {
    const o = old.get(`${r.unit_id}:${r.kind}`);
    if (!o) return true;
    if (Number(o.value) === r.value) return false;
    if (o.billed) {
      locked++;
      return false;
    }
    return true;
  });
  const deletes = clears
    .map((c) => old.get(`${c.unit_id}:${c.kind}`))
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .filter((o) => {
      if (o.billed) locked++;
      return !o.billed;
    });

  if (upserts.length) {
    const { error } = await supabase.from("meter_readings").upsert(upserts, { onConflict: "unit_id,kind,read_on" });
    if (error) return { error: thaiError(error, "บันทึกเลขมิเตอร์ไม่สำเร็จ") };
  }
  let skippedDeletes = 0;
  if (deletes.length) {
    if (me.role !== "owner") skippedDeletes = deletes.length;
    else {
      const { error } = await supabase.from("meter_readings").delete().in("id", deletes.map((d) => d.id));
      if (error) return { error: thaiError(error, "ลบเลขมิเตอร์ไม่สำเร็จ") };
    }
  }

  revalidatePath("/invoices/meters");
  revalidatePath("/invoices");
  const saved = upserts.length + (me.role === "owner" ? deletes.length : 0);
  const notes = [
    locked && `${locked} ช่องออกบิลไปแล้ว แก้ไม่ได้`,
    skippedDeletes && `ลบเลขได้เฉพาะเจ้าของกิจการ (${skippedDeletes} ช่อง)`,
  ].filter(Boolean);
  return {
    ok: true,
    message: `${saved ? `บันทึกแล้ว ${saved} ช่อง` : "ไม่มีเลขที่เปลี่ยน"}${notes.length ? ` · ${notes.join(" · ")}` : ""}`,
  };
}

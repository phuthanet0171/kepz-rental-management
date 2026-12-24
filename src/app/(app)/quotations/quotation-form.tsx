"use client";

import { FileText, History } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Alert, Card, Field } from "@/components/ui";
import { ContractPeriod } from "@/components/contract-period";
import { PickChips } from "@/components/ui/pick-chips";
import { UnitPicker } from "@/components/unit-picker";
import { endAfterMonths, spanOf } from "@/lib/date-span";
import { addDays, money, thDate, todayTH } from "@/lib/format";
import { quoteHistoryKey, quoteNo, readQuoteHistory, rememberQuote, subscribeQuoteHistory, type Quotation } from "@/lib/quotation";
import { DateInput } from "@/components/ui/date-input";

type UnitOption = { id: string; code: string; branch_id: string; unit_type_name: string; effective_price: number };

/** ฟอร์มใบเสนอราคา: เลือกสาขาและห้องว่าง ราคาเติมให้จากราคาห้อง แก้ได้ */
export function QuotationForm({
  branches,
  defaultBranchId,
  units,
  userId,
}: {
  branches: { id: string; name: string }[];
  /** สาขาที่เลือกทำงานอยู่ · null = ดูทุกสาขา (เริ่มที่สาขาแรก) */
  defaultBranchId: string | null;
  units: UnitOption[];
  userId: string;
}) {
  const today = todayTH();
  const [branchId, setBranchId] = useState(defaultBranchId ?? branches[0]?.id ?? "");
  const [unitId, setUnitId] = useState("");
  const [f, setF] = useState({
    customerName: "",
    customerPhone: "",
    monthlyRent: "",
    deposit: "",
    startDate: addDays(today, 7),
    endDate: endAfterMonths(addDays(today, 7), 12),
    validUntil: addDays(today, 15),
    note: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const branchUnits = units.filter((u) => u.branch_id === branchId);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const open = () => {
    const rent = Number(f.monthlyRent);
    if (!f.customerName.trim()) return setErr("กรุณาใส่ชื่อผู้เช่า");
    if (!unitId) return setErr("กรุณาเลือกที่ว่าง");
    if (!(rent > 0)) return setErr("กรุณาใส่ค่าเช่าต่อเดือน");
    const span = spanOf(f.startDate, f.endDate);
    if (!span) return setErr("วันสิ้นสุดสัญญาต้องไม่ก่อนวันเริ่ม");
    setErr(null);
    const u = units.find((x) => x.id === unitId)!;
    const q: Quotation = {
      no: quoteNo(),
      issueDate: today,
      validUntil: f.validUntil,
      customerName: f.customerName.trim(),
      customerPhone: f.customerPhone.trim(),
      branchName: branches.find((b) => b.id === branchId)?.name ?? "",
      unitLabel: `${u.code} · ${u.unit_type_name}`,
      monthlyRent: rent,
      deposit: Number(f.deposit) || 0,
      months: Math.max(1, span.months),
      startDate: f.startDate,
      endDate: f.endDate,
      note: f.note.trim(),
    };
    // ส่งข้อมูลไปหน้าเอกสารผ่านที่เก็บในเบราว์เซอร์เครื่องนี้ (ไม่ใส่ชื่อ/เบอร์ผู้เช่าในที่อยู่เว็บ)
    try {
      rememberQuote(userId, q);
    } catch {
      return setErr("เปิดใบเสนอราคาไม่ได้ ลองปิดโหมดส่วนตัวของเบราว์เซอร์");
    }
    window.open("/print/quotation", "_blank");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        open();
      }}
      className="space-y-4"
    >
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ชื่อผู้เช่า" required>
            <input className="input" value={f.customerName} onChange={(e) => set({ customerName: e.target.value })} />
          </Field>
          <Field label="เบอร์โทร">
            <input className="input" type="tel" inputMode="tel" placeholder="เช่น 081-234-5678" value={f.customerPhone} onChange={(e) => set({ customerPhone: e.target.value })} />
          </Field>
          <Field label="สาขา" required>
            <select
              className="input"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setUnitId("");
              }}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <UnitPicker
              units={branchUnits}
              value={unitId}
              onChange={(id) => {
                setUnitId(id);
                const u = units.find((x) => x.id === id);
                if (u) set({ monthlyRent: String(u.effective_price), deposit: f.deposit || String(u.effective_price) });
              }}
            />
          </div>
          <Field label="ค่าเช่าต่อเดือน (บาท)" required>
            <input className="input tabular" inputMode="decimal" value={f.monthlyRent} onChange={(e) => set({ monthlyRent: e.target.value.replace(/[^\d.]/g, "") })} />
          </Field>
          <Field label="เงินประกัน (บาท)" hint="ไม่เก็บ ใส่ 0">
            <input className="input tabular" inputMode="decimal" value={f.deposit} onChange={(e) => set({ deposit: e.target.value.replace(/[^\d.]/g, "") })} />
          </Field>
          <div className="sm:col-span-2">
            <ContractPeriod today={today} start={f.startDate} end={f.endDate} onChange={(startDate, endDate) => set({ startDate, endDate })} />
          </div>
          <div className="sm:col-span-2">
            <Field label="ยืนราคาถึงวันที่" required>
              <DateInput className="input" required min={today} aria-label="ยืนราคาถึงวันที่" value={f.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
            </Field>
            <PickChips
              label="ปุ่มลัดวันยืนราคา"
              options={[7, 15, 30].map((n) => {
                const iso = addDays(today, n);
                return { key: String(n), label: `${n} วัน`, on: f.validUntil === iso, pick: () => set({ validUntil: iso }) };
              })}
            />
          </div>
          <Field label="หมายเหตุ / เงื่อนไข" className="sm:col-span-2">
            <textarea className="input min-h-0" rows={2} placeholder="เช่น ราคานี้รวมค่าส่วนกลางแล้ว" value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </Card>
      {err && <Alert tone="bad">{err}</Alert>}
      <button type="submit" className="btn btn-primary w-full sm:w-auto">
        <FileText className="size-4" /> เปิดใบเสนอราคา
      </button>
      <QuoteHistory userId={userId} />
    </form>
  );
}

/** ใบเสนอราคาที่เคยออก (เก็บในเครื่องนี้เท่านั้น) กดเปิดซ้ำเพื่อพิมพ์/ส่งอีกครั้งได้ */
function QuoteHistory({ userId }: { userId: string }) {
  // อ่านจากที่เก็บในเครื่อง อัปเดตเมื่อเปิดใบใหม่ (ฝั่งเซิร์ฟเวอร์ไม่มีที่เก็บในเครื่อง = ว่าง)
  const raw = useSyncExternalStore(
    subscribeQuoteHistory,
    () => localStorage.getItem(quoteHistoryKey(userId)) ?? "",
    () => "",
  );
  const list = raw ? readQuoteHistory(userId) : [];
  if (!list.length) return null;
  const reopen = (q: Quotation) => {
    try {
      rememberQuote(userId, q);
      window.open("/print/quotation", "_blank");
    } catch {}
  };
  return (
    <Card className="mt-6">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold sm:px-5">
        <History className="size-4" /> ใบเสนอราคาที่ออกล่าสุด
        <span className="ml-auto text-xs font-normal text-muted">เก็บในเครื่องนี้ {list.length} ใบ</span>
      </div>
      <ul className="divide-y divide-line">
        {list.map((q) => (
          <li key={q.no} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">
                {q.customerName} <span className="font-normal text-muted">· {q.unitLabel}</span>
              </div>
              <div className="truncate text-xs text-muted">
                {q.no} · {thDate(q.issueDate)} · {money(q.monthlyRent)}/เดือน
              </div>
            </div>
            <button type="button" onClick={() => reopen(q)} className="btn btn-outline btn-sm shrink-0">
              <FileText className="size-4" /> เปิด
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

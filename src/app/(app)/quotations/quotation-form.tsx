"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { Alert, Card, Field } from "@/components/ui";
import { addMonths, money, todayTH } from "@/lib/format";
import { QUOTE_KEY, quoteKey, quoteNo, type Quotation } from "@/lib/quotation";

type UnitOption = { id: string; code: string; branch_id: string; unit_type_name: string; effective_price: number };

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/** ฟอร์มใบเสนอราคา: เลือกสาขาและห้องว่าง ราคาเติมให้จากราคาห้อง แก้ได้ */
export function QuotationForm({ branches, units, userId }: { branches: { id: string; name: string }[]; units: UnitOption[]; userId: string }) {
  const today = todayTH();
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [unitId, setUnitId] = useState("");
  const [f, setF] = useState({
    customerName: "",
    customerPhone: "",
    monthlyRent: "",
    deposit: "",
    months: "12",
    startDate: addDays(today, 7),
    validUntil: addDays(today, 15),
    note: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const branchUnits = units.filter((u) => u.branch_id === branchId);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const open = () => {
    const rent = Number(f.monthlyRent);
    if (!f.customerName.trim()) return setErr("กรุณาใส่ชื่อผู้เช่า");
    if (!unitId) return setErr("กรุณาเลือกห้องหรือที่จอด");
    if (!(rent > 0)) return setErr("กรุณาใส่ค่าเช่าต่อเดือน");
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
      months: Math.max(1, Number(f.months) || 1),
      startDate: f.startDate,
      note: f.note.trim(),
    };
    // ส่งข้อมูลไปหน้าเอกสารผ่านที่เก็บในเบราว์เซอร์เครื่องนี้ (ไม่ใส่ชื่อ/เบอร์ผู้เช่าในที่อยู่เว็บ)
    try {
      localStorage.removeItem(QUOTE_KEY);
      localStorage.setItem(quoteKey(userId), JSON.stringify(q));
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
          <Field label="ห้อง / ที่จอดที่ว่าง" required hint={branchUnits.length === 0 ? "สาขานี้ไม่มีห้องว่าง" : undefined}>
            <select
              className="input"
              value={unitId}
              onChange={(e) => {
                setUnitId(e.target.value);
                const u = units.find((x) => x.id === e.target.value);
                if (u) set({ monthlyRent: String(u.effective_price), deposit: f.deposit || String(u.effective_price) });
              }}
            >
              <option value="">เลือกห้อง</option>
              {branchUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} · {u.unit_type_name} · {money(u.effective_price)}/เดือน
                </option>
              ))}
            </select>
          </Field>
          <Field label="ค่าเช่าต่อเดือน (บาท)" required>
            <input className="input tabular" inputMode="decimal" value={f.monthlyRent} onChange={(e) => set({ monthlyRent: e.target.value.replace(/[^\d.]/g, "") })} />
          </Field>
          <Field label="เงินประกัน (บาท)" hint="ไม่เก็บ ใส่ 0">
            <input className="input tabular" inputMode="decimal" value={f.deposit} onChange={(e) => set({ deposit: e.target.value.replace(/[^\d.]/g, "") })} />
          </Field>
          <Field label="ระยะสัญญา (เดือน)">
            <input className="input tabular" inputMode="numeric" value={f.months} onChange={(e) => set({ months: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <Field label="เริ่มเช่าวันที่">
            <input className="input" type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field label="ยืนราคาถึงวันที่">
            <input className="input" type="date" min={today} value={f.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
          </Field>
          <Field label="สิ้นสุดสัญญาประมาณ">
            <input className="input bg-canvas" type="date" readOnly value={f.startDate ? addMonths(f.startDate, Math.max(1, Number(f.months) || 1)) : ""} />
          </Field>
          <Field label="หมายเหตุ / เงื่อนไข" className="sm:col-span-2">
            <textarea className="input min-h-0" rows={2} placeholder="เช่น ราคานี้รวมค่าส่วนกลางแล้ว" value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </Card>
      {err && <Alert tone="bad">{err}</Alert>}
      <button type="submit" className="btn btn-primary w-full sm:w-auto">
        <FileText className="size-4" /> เปิดใบเสนอราคา
      </button>
    </form>
  );
}

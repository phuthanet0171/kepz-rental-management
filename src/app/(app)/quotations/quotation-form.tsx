"use client";

import { Banknote, CalendarDays, FileText, History, Package, PiggyBank, ReceiptText, SlidersHorizontal, UserRound } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { ContractPeriod } from "@/components/contract-period";
import { EditRow, useEditRows } from "@/components/edit-row";
import { HeroCard } from "@/components/hero-card";
import { Alert, Card, Field, FormActions } from "@/components/ui";
import { Sheet } from "@/components/ui/client";
import { DateInput } from "@/components/ui/date-input";
import { PickChips } from "@/components/ui/pick-chips";
import { UnitPicker } from "@/components/unit-picker";
import { endAfterMonths, spanOf, spanText } from "@/lib/date-span";
import { addDays, money, thDate, todayTH } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { quoteHistoryKey, quoteNo, readQuoteHistory, rememberQuote, subscribeQuoteHistory, type Quotation } from "@/lib/quotation";

type UnitOption = { id: string; code: string; branch_id: string; unit_type_name: string; effective_price: number };

/** เรื่องละ 1 บรรทัด แตะแล้วกางออก */
type RowKey = "name" | "unit" | "rent" | "deposit" | "period" | "valid" | "note";

/** ใบเสนอราคา: ใส่ชื่อกับเลือกของ ที่เหลือระบบใส่ให้ก่อน แตะบรรทัดที่ต้องการแก้ (แบบเดียวกับหน้าทำสัญญา) */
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
    startDate: addDays(today, 7),
    endDate: endAfterMonths(addDays(today, 7), 12),
    validUntil: addDays(today, 15),
    note: "",
  });
  // เงินประกันคิดเป็นกี่เดือนของค่าเช่า (แก้ค่าเช่าแล้วคิดใหม่ให้) · null = พิมพ์ยอดเอง ไม่คิดทับ
  const [depositCount, setDepositCount] = useState<number | null>(1);
  const [depositText, setDepositText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { topRef, row, goTo, picked } = useEditRows<RowKey>();
  const set = (patch: Partial<typeof f>) => {
    setErr(null);
    setF((x) => ({ ...x, ...patch }));
  };

  const unit = units.find((u) => u.id === unitId);
  const name = f.customerName.trim();
  const rent = Number(f.monthlyRent) || 0;
  const deposit = depositCount === null ? depositText : String(roundMoney(rent * depositCount));
  const depositNum = Number(deposit) || 0;
  const missing: RowKey | null = !name ? "name" : !unit ? "unit" : null;

  const open = () => {
    if (missing) return goTo(missing);
    const fail = (key: RowKey, message: string) => {
      setErr(message);
      goTo(key);
    };
    if (!(rent > 0)) return fail("rent", "กรุณาใส่ค่าเช่าต่อเดือน");
    const span = spanOf(f.startDate, f.endDate);
    if (!span) return fail("period", "วันสิ้นสุดสัญญาต้องไม่ก่อนวันเริ่ม");
    if (!f.validUntil) return fail("valid", "กรุณาระบุวันที่ยืนราคา");
    setErr(null);
    const q: Quotation = {
      no: quoteNo(),
      issueDate: today,
      validUntil: f.validUntil,
      customerName: name,
      customerPhone: f.customerPhone.trim(),
      branchName: branches.find((b) => b.id === branchId)?.name ?? "",
      unitLabel: `${unit!.code} · ${unit!.unit_type_name}`,
      monthlyRent: rent,
      deposit: depositNum,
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
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        open();
      }}
      className="soft-cards space-y-4"
    >
      <div ref={topRef} className="scroll-mt-20">
        <HeroCard
          title={name || "ยังไม่ได้ใส่ชื่อผู้เช่า"}
          sub={unit ? `${unit.code} · ${unit.unit_type_name}` : "ยังไม่ได้เลือกของที่เสนอ"}
          label="ค่าเช่าที่เสนอ"
          amount={money(rent)}
          unit="บาท/เดือน"
        >
          {rent > 0 && (
            <p className="tabular mt-1 text-sm text-ink-2">
              จ่ายวันทำสัญญา {money(rent + depositNum)}
              {depositNum > 0 && " รวมเงินประกัน"}
            </p>
          )}
        </HeroCard>
      </div>

      <Card className="divide-y divide-line overflow-hidden">
        <EditRow {...row("name")} icon={UserRound} label="ผู้เช่า" value={name || "ยังไม่ได้ใส่ชื่อ"} sub={f.customerPhone.trim()} need={!name} needLabel="ใส่ชื่อ">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ชื่อผู้เช่า" required>
              <input data-first className="input" autoComplete="off" maxLength={120} value={f.customerName} onChange={(e) => set({ customerName: e.target.value })} />
            </Field>
            <Field label="เบอร์โทร (ไม่ใส่ก็ได้)">
              <input className="input" type="tel" inputMode="tel" autoComplete="off" value={f.customerPhone} onChange={(e) => set({ customerPhone: e.target.value })} />
            </Field>
          </div>
        </EditRow>

        <EditRow
          {...row("unit")}
          icon={Package}
          label="ของที่เสนอ"
          value={unit?.code ?? "ยังไม่ได้เลือก"}
          sub={unit && [unit.unit_type_name, branches.length > 1 && branches.find((b) => b.id === branchId)?.name].filter(Boolean).join(" · ")}
          need={!unit}
        >
          {branches.length > 1 && (
            <Field label="สาขา">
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
          )}
          <UnitPicker
            inline
            units={units.filter((u) => u.branch_id === branchId)}
            value={unitId}
            onChange={(id) => {
              const u = units.find((x) => x.id === id);
              // แตะชิ้นเดิม = แค่พับกลับ ราคาที่แก้ไว้ยังอยู่
              if (u && id !== unitId) {
                setUnitId(id);
                set({ monthlyRent: String(u.effective_price) });
              }
              picked("unit");
            }}
          />
        </EditRow>

        <EditRow
          {...row("rent")}
          icon={Banknote}
          label="ค่าเช่า"
          value={<span className="tabular">{rent > 0 ? `${money(rent)} บาท/เดือน` : unit ? "ยังไม่ได้ใส่" : "ใส่ให้เมื่อเลือกของ"}</span>}
        >
          <Field label="ค่าเช่าต่อเดือน (บาท)" required>
            <input className="input tabular" inputMode="decimal" value={f.monthlyRent} onChange={(e) => set({ monthlyRent: e.target.value.replace(/[^\d.]/g, "") })} />
          </Field>
        </EditRow>

        <EditRow
          {...row("deposit")}
          icon={PiggyBank}
          label="เงินประกัน"
          value={<span className="tabular">{depositCount && !rent ? `ค่าเช่า ${depositCount} เดือน` : depositNum > 0 ? `${money(depositNum)} บาท` : "ไม่เก็บ"}</span>}
        >
          <div>
            <Field label="เงินประกัน (บาท)">
              <input
                className="input tabular"
                inputMode="decimal"
                placeholder="0"
                value={deposit}
                onChange={(e) => {
                  setDepositText(e.target.value.replace(/[^\d.]/g, ""));
                  setDepositCount(null);
                }}
              />
            </Field>
            <PickChips
              label="ปุ่มลัดเงินประกัน"
              options={[0, 1, 2].map((n) => ({ key: String(n), label: n ? `${n} เดือน` : "ไม่เก็บ", on: depositCount === n, pick: () => setDepositCount(n) }))}
            />
          </div>
        </EditRow>

        <EditRow
          {...row("period")}
          icon={CalendarDays}
          label="ระยะสัญญา"
          value={spanText(f.startDate, f.endDate) || "ยังไม่ได้ระบุวัน"}
          sub={f.startDate && f.endDate && `${thDate(f.startDate)} – ${thDate(f.endDate)}`}
        >
          <ContractPeriod today={today} summary={false} start={f.startDate} end={f.endDate} onChange={(startDate, endDate) => set({ startDate, endDate })} />
        </EditRow>

        <EditRow {...row("valid")} icon={ReceiptText} label="ยืนราคาถึง" value={f.validUntil ? thDate(f.validUntil) : "ยังไม่ได้ระบุวัน"}>
          <div>
            <Field label="ระบุวันที่ยืนราคาถึง" required>
              <DateInput className="input" required min={today} aria-label="ยืนราคาถึงวันที่" value={f.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
            </Field>
            <PickChips
              label="ปุ่มลัดวันยืนราคา"
              options={[15, 30].map((n) => {
                const iso = addDays(today, n);
                return { key: String(n), label: `${n} วัน`, on: f.validUntil === iso, pick: () => set({ validUntil: iso }) };
              })}
            />
          </div>
        </EditRow>

        <EditRow {...row("note")} icon={SlidersHorizontal} label="หมายเหตุ (ไม่ใส่ก็ได้)" value={<span className="line-clamp-1">{f.note.trim() || "ไม่มี"}</span>}>
          <textarea
            className="input min-h-0"
            rows={2}
            aria-label="หมายเหตุ"
            placeholder="เช่น ราคานี้รวมค่าส่วนกลางแล้ว"
            value={f.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </EditRow>
      </Card>

      {err && <Alert tone="bad">{err}</Alert>}

      <FormActions>
        {missing ? (
          <button key="next" type="button" onClick={() => goTo(missing)} className="btn btn-brand min-h-12 text-base sm:min-w-64">
            {missing === "name" ? "ใส่ชื่อผู้เช่า" : "เลือกของที่เสนอ"}
          </button>
        ) : (
          <button key="open" type="submit" className="btn btn-brand min-h-12 text-base sm:min-w-64">
            <FileText className="size-4" /> เปิดใบเสนอราคา
          </button>
        )}
      </FormActions>
    </form>
  );
}

/** ใบเสนอราคาที่เคยออก (เก็บในเครื่องนี้เท่านั้น): ปุ่มข้างชื่อหน้า กดแล้วเลือกเปิดซ้ำเพื่อพิมพ์/ส่งอีกครั้งได้ */
export function QuoteHistory({ userId }: { userId: string }) {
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
    <Sheet
      title="ใบที่ออกแล้ว"
      description="เก็บในเครื่องนี้เท่านั้น"
      triggerClassName="btn btn-outline btn-sm min-h-10"
      trigger={
        <>
          <History className="size-4" /> ใบที่ออกแล้ว {list.length}
        </>
      }
    >
      {() => (
        <ul className="divide-y divide-line">
          {list.map((q) => (
            <li key={q.no} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {q.customerName} <span className="font-normal text-muted">· {q.unitLabel}</span>
                </div>
                <div className="truncate text-xs text-muted">
                  {thDate(q.issueDate)} · {money(q.monthlyRent)}/เดือน
                </div>
              </div>
              <button type="button" onClick={() => reopen(q)} className="btn btn-outline btn-sm min-h-10 shrink-0">
                <FileText className="size-4" /> เปิด
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

"use client";

import clsx from "clsx";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui";
import { ActionForm, Sheet, SubmitButton } from "@/components/ui/client";
import { deleteWithUndo, hideRow, toast } from "@/components/ui/toast";
import {
  CATEGORY_HINT,
  EXPENSE_METHOD_LABEL,
  EXPENSE_METHODS,
  type Expense,
  type ExpensePlan,
  type ExpenseUnit,
} from "@/lib/expenses";
import { money, thDate, thMonthLong } from "@/lib/format";
import { deleteExpense, deletePlan, saveExpense, savePlan, setPlanActive } from "./actions";
import { InstantSwitch } from "@/components/ui/switch";
import { DateInput, MonthInput } from "@/components/ui/date-input";

type Branch = { id: string; name: string };

/** ข้อมูลที่ฟอร์มรายจ่ายทุกแบบใช้ร่วมกัน */
export type ExpenseFormCtx = {
  branches: Branch[];
  units: ExpenseUnit[];
  categories: string[];
  today: string;
  /** หน่วยของรายการเช่า: "ห้อง" หรือ "รายการเช่า" */
  unitWord: string;
};

/* ===================== ช่องกรอกที่ใช้ร่วมกัน ===================== */

/** หมวด: พิมพ์เองได้ หรือแตะเลือกจากหมวดแนะนำ/ที่เคยใช้ */
function CategoryField({ categories, initial }: { categories: string[]; initial?: string }) {
  const [value, setValue] = useState(initial ?? "");
  return (
    <Field label="หมวด" required hint={CATEGORY_HINT[value]}>
      <input
        name="category"
        required
        maxLength={40}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="แตะเลือกด้านล่าง หรือพิมพ์เอง"
        className="input"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setValue(c)}
            className={clsx(
              "min-h-9 rounded-full border px-3 text-sm transition",
              value === c ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
            )}
          >
            {c}
          </button>
        ))}
      </div>
    </Field>
  );
}

/** สาขา + ห้อง/ของ (ห้องเปลี่ยนตามสาขาที่เลือก · ไม่เลือกห้อง = ค่าใช้จ่ายรวมของสาขา) */
function PlaceFields({ ctx, branchId, unitId }: { ctx: ExpenseFormCtx; branchId?: string; unitId?: string | null }) {
  const [branch, setBranch] = useState(branchId ?? ctx.branches[0]?.id ?? "");
  const units = ctx.units.filter((u) => u.branch_id === branch);
  const groups = [...new Set(units.map((u) => u.unit_type_name))];
  return (
    <div className={clsx("grid gap-3", ctx.branches.length > 1 && "sm:grid-cols-2")}>
      {ctx.branches.length > 1 ? (
        <Field label="สาขา" required>
          <select name="branch_id" required value={branch} onChange={(e) => setBranch(e.target.value)} className="input">
            {ctx.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <input type="hidden" name="branch_id" value={branch} />
      )}
      {/* key: เปลี่ยนสาขาแล้วล้างห้องที่เลือกไว้ */}
      <Field label={`${ctx.unitWord} (ถ้ามี)`} hint={`ไม่เลือก = ค่าใช้จ่ายรวมของสาขา`}>
        <select key={branch} name="unit_id" defaultValue={branch === branchId ? (unitId ?? "") : ""} className="input">
          <option value="">ทั้งสาขา (ค่าใช้จ่ายรวม)</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {units
                .filter((u) => u.unit_type_name === g)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
    </div>
  );
}

function AmountField({ defaultValue, label = "จำนวนเงิน (บาท)" }: { defaultValue?: number; label?: string }) {
  return (
    <Field label={label} required>
      <input
        name="amount"
        type="number"
        inputMode="decimal"
        min={0.01}
        step="0.01"
        required
        defaultValue={defaultValue}
        placeholder="0.00"
        className="input tabular text-lg font-semibold"
      />
    </Field>
  );
}

function NoteField({ defaultValue, placeholder }: { defaultValue?: string | null; placeholder?: string }) {
  return (
    <Field label="หมายเหตุ">
      <input name="note" maxLength={300} defaultValue={defaultValue ?? ""} placeholder={placeholder} className="input" />
    </Field>
  );
}

/**
 * ลบ: กดครั้งเดียว แถวหายทันที มี "เลิกทำ" ล่างจอ 5 วินาที (แทนการถามยืนยัน) · ไม่กดเลิกทำ = ลบจริง
 */
function DeleteRow({ action, id, label, done, onDone }: { action: typeof deleteExpense; id: string; label: string; done: string; onDone: () => void }) {
  return (
    <div className="mt-2 border-t border-line pt-4">
      <button
        type="button"
        className="btn btn-ghost w-full text-bad"
        onClick={() => {
          onDone();
          deleteWithUndo({
            key: id,
            message: done,
            commit: () => {
              const fd = new FormData();
              fd.set("id", id);
              return action(null, fd);
            },
          });
        }}
      >
        <Trash2 className="size-4" /> {label}
      </button>
    </div>
  );
}

/* ===================== รายจ่าย ===================== */

function ExpenseFields({
  ctx,
  expense,
  branchId,
  unitId,
  amount,
  category,
  note,
}: {
  ctx: ExpenseFormCtx;
  expense?: Expense;
  branchId?: string;
  unitId?: string | null;
  amount?: number;
  category?: string;
  note?: string | null;
}) {
  return (
    <>
      <CategoryField categories={ctx.categories} initial={expense?.category ?? category} />
      <div className="grid grid-cols-2 gap-3">
        <AmountField defaultValue={expense ? Number(expense.amount) : amount} />
        <Field label="วันที่จ่าย" required>
          <DateInput name="paid_on" required defaultValue={expense?.paid_on ?? ctx.today} className="input" />
        </Field>
      </div>
      <PlaceFields ctx={ctx} branchId={expense?.branch_id ?? branchId} unitId={expense?.unit_id ?? unitId} />
      <Field label="จ่ายโดย">
        <div className="grid grid-cols-4 gap-1.5">
          {EXPENSE_METHODS.map((m) => (
            <label key={m} className="cursor-pointer">
              <input
                type="radio"
                name="method"
                value={m}
                defaultChecked={(expense?.method ?? "cash") === m}
                className="peer sr-only"
              />
              <span className="block rounded-xl border-2 border-line px-1 py-2 text-center text-sm font-medium transition peer-checked:border-ink peer-checked:bg-brand-soft">
                {EXPENSE_METHOD_LABEL[m]}
              </span>
            </label>
          ))}
        </div>
      </Field>
      <NoteField defaultValue={expense?.note ?? note} placeholder="เช่น จ่ายให้ใคร ซ่อมอะไร" />
    </>
  );
}

/** ปุ่ม "เพิ่มรายจ่าย" (เลือกสาขา/ห้องไว้ให้ก่อนได้) */
export function AddExpenseButton({
  ctx,
  branchId,
  unitId,
  triggerClassName = "btn btn-primary",
  children,
}: {
  ctx: ExpenseFormCtx;
  branchId?: string;
  unitId?: string;
  triggerClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Sheet
      title="เพิ่มรายจ่าย"
      description="เงินที่จ่ายออก เช่น ค่าเช่าที่ ค่าดูแล ค่าซ่อม"
      triggerClassName={triggerClassName}
      trigger={
        children ?? (
          <>
            <Plus className="size-4" /> เพิ่มรายจ่าย
          </>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveExpense} onSuccess={() => (close(), toast("บันทึกรายจ่ายแล้ว"))}>
          <ExpenseFields ctx={ctx} branchId={branchId} unitId={unitId} />
          <SubmitButton className="btn btn-primary w-full">บันทึกรายจ่าย</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** แถวรายจ่าย: แตะเพื่อแก้หรือลบ */
export function ExpenseRow({ ctx, expense, children }: { ctx: ExpenseFormCtx; expense: Expense; children: ReactNode }) {
  return (
    <Sheet
      title="แก้ไขรายจ่าย"
      description={`${expense.category} · ${thDate(expense.paid_on)}`}
      triggerClassName="block w-full px-4 py-3 text-left transition hover:bg-canvas/60 active:bg-canvas sm:px-5"
      trigger={children}
    >
      {(close) => (
        <>
          <ActionForm action={saveExpense} onSuccess={() => (close(), toast("แก้ไขรายจ่ายแล้ว"))} resetOnSuccess={false}>
            <input type="hidden" name="id" value={expense.id} />
            <ExpenseFields ctx={ctx} expense={expense} />
            <SubmitButton className="btn btn-primary w-full">บันทึกการแก้ไข</SubmitButton>
          </ActionForm>
          <DeleteRow action={deleteExpense} id={expense.id} label="ลบรายการนี้" done={`ลบ${expense.category}แล้ว`} onDone={close} />
        </>
      )}
    </Sheet>
  );
}

/** รายจ่ายประจำที่ถึงกำหนด: ปุ่ม "จ่าย" (เดิม "จ่ายแล้ว" อ่านเหมือนจ่ายไปแล้ว) = บันทึกรายจ่ายของเดือนนั้น (แก้ยอด/วันที่ได้ก่อนบันทึก) */
export function PayPlanButton({
  ctx,
  plan,
  period,
  dueOn,
  triggerClassName = "btn btn-brand btn-sm min-h-10 shrink-0",
}: {
  ctx: ExpenseFormCtx;
  plan: ExpensePlan;
  period: string;
  dueOn: string;
  triggerClassName?: string;
}) {
  return (
    <Sheet
      title={`จ่าย${plan.category}`}
      description={`รอบ${thMonthLong(period)} · กำหนดจ่าย ${thDate(dueOn)}`}
      triggerClassName={triggerClassName}
      trigger="จ่าย"
    >
      {(close) => (
        <ActionForm
          action={saveExpense}
          onSuccess={() => {
            close();
            hideRow(`due:${plan.id}`);
            toast(`บันทึกว่าจ่าย${plan.category}แล้ว`);
          }}
        >
          <input type="hidden" name="plan_id" value={plan.id} />
          <input type="hidden" name="period" value={period} />
          <ExpenseFields ctx={ctx} branchId={plan.branch_id} unitId={plan.unit_id} amount={Number(plan.amount)} category={plan.category} note={plan.note} />
          <SubmitButton className="btn btn-primary w-full">บันทึกว่าจ่ายแล้ว</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/* ===================== รายจ่ายประจำ ===================== */

function PlanFields({ ctx, plan, branchId, month }: { ctx: ExpenseFormCtx; plan?: ExpensePlan; branchId?: string; month: string }) {
  return (
    <>
      <CategoryField categories={ctx.categories} initial={plan?.category ?? "ค่าเช่า"} />
      <div className="grid grid-cols-2 gap-3">
        <AmountField defaultValue={plan ? Number(plan.amount) : undefined} label="ยอดต่อเดือน (บาท)" />
        <Field label="จ่ายทุกวันที่" required hint="เดือนที่สั้นกว่า = วันสุดท้าย">
          <input
            name="day_of_month"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            defaultValue={plan?.day_of_month ?? 5}
            className="input tabular"
          />
        </Field>
      </div>
      <PlaceFields ctx={ctx} branchId={plan?.branch_id ?? branchId} unitId={plan?.unit_id} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="เริ่มจ่ายเดือน" required>
          <MonthInput name="start_month" required defaultValue={plan?.start_month.slice(0, 7) ?? month} className="input" />
        </Field>
        <Field label="ถึงเดือน" hint="ว่าง = จ่ายไปเรื่อยๆ">
          <MonthInput name="end_month" defaultValue={plan?.end_month?.slice(0, 7) ?? ""} className="input" />
        </Field>
      </div>
      <NoteField defaultValue={plan?.note} placeholder="เช่น จ่ายให้เจ้าของที่ โอนเข้าบัญชี…" />
    </>
  );
}

export function AddPlanButton({
  ctx,
  branchId,
  month,
  triggerClassName = "btn btn-outline btn-sm shrink-0 whitespace-nowrap",
}: {
  ctx: ExpenseFormCtx;
  branchId?: string;
  month: string;
  triggerClassName?: string;
}) {
  return (
    <Sheet
      title="ตั้งรายจ่ายประจำ"
      description="จ่ายทุกเดือน เช่น ค่าเช่าที่ ค่าดูแล ระบบจะเตือนเมื่อถึงกำหนด"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Plus className="size-4" /> เพิ่มรายจ่ายประจำ
        </>
      }
    >
      {(close) => (
        <ActionForm action={savePlan} onSuccess={close}>
          <PlanFields ctx={ctx} branchId={branchId} month={month} />
          <SubmitButton className="btn btn-primary w-full">บันทึก</SubmitButton>
        </ActionForm>
      )}
    </Sheet>
  );
}

/** สวิตช์ "ยังจ่ายอยู่" ในแถวรายจ่ายประจำ: กดแล้วมีผลทันที (ปิด = หยุดเตือน ประวัติที่จ่ายยังอยู่) */
export function PlanActiveSwitch({ plan }: { plan: ExpensePlan }) {
  return (
    <InstantSwitch
      checked={plan.is_active}
      label={`${plan.category} ยังจ่ายอยู่`}
      onText={`เปิดเตือน${plan.category}แล้ว`}
      offText={`หยุดเตือน${plan.category}แล้ว`}
      save={(on) => setPlanActive(plan.id, on)}
    />
  );
}

export function EditPlanButton({ ctx, plan, month }: { ctx: ExpenseFormCtx; plan: ExpensePlan; month: string }) {
  return (
    <Sheet
      title="แก้ไขรายจ่ายประจำ"
      description={`${plan.category} · ${money(plan.amount)} บาท/เดือน`}
      triggerClassName="btn btn-ghost size-10 min-h-0 shrink-0 rounded-full p-0 text-muted"
      trigger={
        <>
          <Pencil className="size-4" />
          <span className="sr-only">แก้ไข {plan.category}</span>
        </>
      }
    >
      {(close) => (
        <>
          <ActionForm action={savePlan} onSuccess={close} resetOnSuccess={false}>
            <input type="hidden" name="id" value={plan.id} />
            <PlanFields ctx={ctx} plan={plan} month={month} />
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-3">
              <input type="checkbox" name="is_active" defaultChecked={plan.is_active} className="size-5 accent-ink" />
              <span className="flex-1 text-sm">
                <span className="font-medium">ยังจ่ายอยู่</span>
                <span className="block text-xs text-muted">ปิด = หยุดเตือน (เก็บประวัติที่จ่ายไว้)</span>
              </span>
              <CalendarClock className="size-4 text-muted" />
            </label>
            <SubmitButton className="btn btn-primary w-full">บันทึกการแก้ไข</SubmitButton>
          </ActionForm>
          <DeleteRow action={deletePlan} id={plan.id} label="ลบรายจ่ายประจำนี้" done={`ลบรายจ่ายประจำ${plan.category}แล้ว`} onDone={close} />
        </>
      )}
    </Sheet>
  );
}

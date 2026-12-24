"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { Field } from "@/components/ui";
import { BANKS, bankAccountError, formatBankAccount, parsePayText, payText } from "@/lib/banks";
import { promptpayIdFrom, promptpayQrSvg } from "@/lib/promptpay";
import { formatPromptpay, promptpayError } from "@/lib/thai-validate";
import type { Settings } from "@/lib/types";
import { savePaymentAccount } from "./actions";
import { SettingsForm } from "./settings-form";
import { Panel } from "./settings-ui";

/** บัญชีรับเงิน: แยกเป็นช่อง แต่เก็บเป็นข้อความเดียวเหมือนเดิม (settings.bank_account · lib/banks.ts) */
export function PaymentAccountForm({ s }: { s: Settings }) {
  const [f, setF] = useState(() => parsePayText(s.bank_account || s.payment_instructions));
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const known = BANKS.some((b) => b.name === f.bank);
  const [other, setOther] = useState(false);
  const typing = !known && (other || f.bank !== "");
  // ช่องข้อความเพิ่มเติม: แสดงเมื่อมีข้อความเดิมที่แยกช่องไม่ได้ (เช่น บัญชีที่สอง) หรือกดเพิ่ม
  const [more, setMore] = useState(f.extra !== "");
  const tile = (on: boolean) =>
    clsx(
      "flex min-h-11 min-w-0 items-center gap-2 rounded-xl border-2 px-2.5 text-left text-[13px] font-medium transition sm:text-sm",
      on ? "border-ink bg-brand-soft font-semibold" : "border-line bg-surface hover:border-ink/30",
    );

  return (
    <SettingsForm action={savePaymentAccount}>
      <Panel title="พร้อมเพย์" note="บิลมี QR ให้ผู้เช่าสแกนจ่ายพร้อมยอด">
        <input
          name="promptpay"
          value={f.promptpay}
          onChange={(e) => {
            set({ promptpay: e.target.value });
            e.target.setCustomValidity(promptpayError(e.target.value) ?? "");
          }}
          onBlur={(e) => !promptpayError(e.target.value) && set({ promptpay: formatPromptpay(e.target.value) })}
          inputMode="numeric"
          maxLength={24}
          aria-label="เลขพร้อมเพย์"
          placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
          className="input tabular"
        />
      </Panel>

      <Panel title="บัญชีธนาคาร">
        <input type="hidden" name="bank" value={f.bank} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="ธนาคาร">
          {BANKS.map((b) => (
            <button
              key={b.name}
              type="button"
              role="radio"
              aria-checked={f.bank === b.name}
              onClick={() => {
                setOther(false);
                // แตะซ้ำ = เอาออก
                set({ bank: f.bank === b.name ? "" : b.name });
              }}
              className={tile(f.bank === b.name)}
            >
              <i aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: b.color }} />
              <span className="truncate">{b.short}</span>
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={typing}
            onClick={() => {
              setOther(!typing);
              set({ bank: "" });
            }}
            className={clsx(tile(typing), "max-sm:col-span-2 max-sm:justify-center")}
          >
            ธนาคารอื่น
          </button>
        </div>
        {typing && (
          <input
            value={f.bank}
            onChange={(e) => set({ bank: e.target.value })}
            maxLength={40}
            aria-label="ชื่อธนาคาร"
            placeholder="ชื่อธนาคาร เช่น ยูโอบี"
            className="input mt-2"
          />
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="เลขบัญชี">
            <input
              name="bank_account_no"
              value={f.bankAccount}
              onChange={(e) => {
                set({ bankAccount: e.target.value });
                e.target.setCustomValidity(bankAccountError(e.target.value) ?? "");
              }}
              onBlur={(e) => !bankAccountError(e.target.value) && set({ bankAccount: formatBankAccount(e.target.value) })}
              inputMode="numeric"
              maxLength={24}
              placeholder="xxx-x-xxxxx-x"
              className="input tabular"
            />
          </Field>
          <Field label="ชื่อบัญชี">
            <input
              name="bank_account_name"
              value={f.bankAccountName}
              onChange={(e) => set({ bankAccountName: e.target.value })}
              maxLength={80}
              placeholder="เช่น สมชาย ใจดี"
              className="input"
            />
          </Field>
        </div>
        {more ? (
          <Field label="ข้อความเพิ่มเติมท้ายบิล" hint="เช่น บัญชีที่สอง หรือ โอนแล้วส่งสลิปทาง LINE" className="mt-3">
            <textarea
              name="extra"
              rows={2}
              value={f.extra}
              onChange={(e) => set({ extra: e.target.value })}
              maxLength={250}
              className="input min-h-20"
            />
          </Field>
        ) : (
          <button type="button" onClick={() => setMore(true)} className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-4">
            เพิ่มข้อความท้ายบิล
          </button>
        )}
      </Panel>

      <BillFoot text={payText(f)} />
    </SettingsForm>
  );
}

/** ท้ายบิลที่ผู้เช่าเห็น: QR ทำจากเลขที่กรอกอยู่ (สแกนได้จริง ไม่มียอด) */
function BillFoot({ text }: { text: string }) {
  const id = promptpayIdFrom(text);
  const [qr, setQr] = useState<{ id: string; svg: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    promptpayQrSvg(id).then(
      (svg) => live && setQr({ id, svg }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (!text) return null;
  return (
    <Panel title="ผู้เช่าจะเห็นท้ายบิลแบบนี้">
      <div className="flex items-center gap-3.5">
        {id && (
          <span className="size-[84px] shrink-0 rounded-lg border border-line bg-white p-1.5 [&>span>svg]:size-full">
            {qr?.id === id && <span role="img" aria-label="QR พร้อมเพย์" dangerouslySetInnerHTML={{ __html: qr.svg }} />}
          </span>
        )}
        <p className="min-w-0 text-sm leading-relaxed break-words whitespace-pre-line text-ink-2">{text}</p>
      </div>
    </Panel>
  );
}

-- =====================================================================
-- Kepz — ย้ายออกตอนผู้เช่ายังค้างเงิน: คิดยอดค้างและเงินคืนให้ถูก
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0037 แล้ว (รันซ้ำได้)
--
-- แก้ 3 เรื่องใน move_out():
-- 1) บิลที่มีเงินประกันอยู่ในใบ (บิลแรก) เดิมถูกข้าม ไม่หักจากเงินประกัน
--    → จ่ายมาแค่บางส่วนแล้วย้ายออก ระบบคืนเงินประกันทั้งที่ยังค้างค่าเช่า · ตอนนี้หักเหมือนบิลอื่น
-- 2) เงินประกันในบิลที่ผู้เช่ายังไม่ได้จ่าย: ย้ายออกแล้วไม่ต้องเก็บ
--    → ลงรายการติดลบในบิลนั้น (ไม่ลบรายการเดิม) ยอดค้างจึงเหลือแค่ค่าเช่า/ค่าอื่น
-- 3) ค่าเช่าที่ออกบิลเลยวันย้ายออก ถ้ายังมีบิลค้าง → ลดบิลที่ค้างก่อน (p_credits) ไม่คืนเป็นเงิน
--    เว็บคำนวณยอดของแต่ละใบ (settleOpenBills) ฐานข้อมูลตรวจซ้ำว่าบิลเป็นของสัญญานี้และยอดไม่ต่ำกว่าที่จ่ายแล้ว
-- สัญญาที่ไม่มีบิลค้าง ผลเหมือนเดิมทุกอย่าง
-- =====================================================================

-- รายการติดลบได้: ส่วนลด (ต้องติดลบ) และเงินประกันที่ไม่ต้องเก็บแล้ว
alter table public.invoice_items drop constraint if exists invoice_items_check;
alter table public.invoice_items add constraint invoice_items_check
  check (item_type = 'deposit' or (item_type = 'discount') = (amount < 0) or amount = 0);

-- พารามิเตอร์ใหม่ (p_credits) = ต้องลบตัวเดิมก่อน ไม่งั้นมีสองตัวชื่อเดียวกันแล้วเรียกไม่ได้
drop function if exists public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb, text);

create or replace function public.move_out(
  p_contract_id uuid,
  p_moved_out_on date,
  p_items jsonb,
  p_use_deposit boolean,
  p_refund_method text,
  p_refund_reference text,
  p_note text,
  p_summary jsonb,
  p_status text default 'ended',
  -- [{"invoice_id": "…", "description": "…", "amount": 100.00}] ยอดก่อนภาษี
  p_credits jsonb default null
)
returns uuid
language plpgsql
as $$
declare
  c          public.contracts;
  inv        public.invoices;
  cr         jsonb;
  v_final    uuid;
  v_before   numeric(12,2);
  v_dep      numeric(12,2);
  v_amt      numeric(12,2);
  v_settled  numeric(12,2) := 0;
  v_refund   numeric(12,2) := 0;
  v_owed     numeric(12,2);
  v_paid     text[] := '{}';
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status <> 'active' then
    raise exception 'สัญญานี้สิ้นสุดไปแล้ว';
  end if;
  if p_moved_out_on is null or p_moved_out_on < c.start_date then
    raise exception 'วันย้ายออกต้องไม่ก่อนวันเริ่มสัญญา';
  end if;
  if p_refund_method is not null and p_refund_method not in ('cash', 'transfer') then
    raise exception 'ช่องทางคืนเงินประกันไม่ถูกต้อง';
  end if;
  if coalesce(p_status, 'ended') not in ('ended', 'cancelled') then
    raise exception 'สถานะไม่ถูกต้อง';
  end if;

  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 0 then
    v_final := public.create_invoice(
      c.id, null, null, p_moved_out_on, p_moved_out_on, p_items, 'ค่าใช้จ่ายตอนย้ายออก', null, null, null
    );
  end if;

  -- เงินประกันในบิลที่ยังไม่ได้จ่าย ไม่ต้องเก็บแล้ว (เงินที่จ่ายมานับเป็นเงินประกันก่อน เหมือน 0016)
  for inv in
    select * from public.invoices i
    where i.contract_id = c.id and i.status in ('unpaid', 'partial')
    order by i.due_date, i.issue_date, i.created_at
    for update
  loop
    select coalesce(sum(amount), 0) - inv.paid_amount into v_amt
    from public.invoice_items where invoice_id = inv.id and item_type = 'deposit';
    continue when v_amt <= 0;
    insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
    select inv.id, coalesce(max(sort_order), 0) + 1, 'deposit', 'ไม่เก็บเงินประกันส่วนที่ยังไม่จ่าย (ย้ายออก)', 1, -v_amt, -v_amt
    from public.invoice_items where invoice_id = inv.id;
    perform public.apply_invoice_tax(inv.id, inv.vat_rate, inv.vat_inclusive, inv.wht_rate);
  end loop;

  -- ค่าเช่าที่คืน: ลดบิลที่ยังค้าง (apply_invoice_tax ไม่ยอมให้ยอดบิลต่ำกว่าเงินที่จ่ายแล้ว)
  if p_credits is not null and jsonb_typeof(p_credits) = 'array' then
    for cr in select value from jsonb_array_elements(p_credits) loop
      v_amt := round((cr ->> 'amount')::numeric, 2);
      if v_amt is null or v_amt <= 0 then
        raise exception 'ยอดค่าเช่าที่คืนไม่ถูกต้อง';
      end if;
      select * into inv from public.invoices
      where id = (cr ->> 'invoice_id')::uuid and contract_id = c.id
        and status in ('unpaid', 'partial') and id is distinct from v_final
      for update;
      if not found then
        raise exception 'บิลที่ค้างเปลี่ยนไปแล้ว กรุณารีเฟรชหน้าแล้วลองใหม่';
      end if;
      insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
      select inv.id, coalesce(max(sort_order), 0) + 1, 'discount',
             coalesce(nullif(trim(cr ->> 'description'), ''), 'คืนค่าเช่าหลังวันย้ายออก'), 1, -v_amt, -v_amt
      from public.invoice_items where invoice_id = inv.id;
      if (select sum(amount) from public.invoice_items where invoice_id = inv.id and item_type <> 'deposit') < 0 then
        raise exception 'ค่าเช่าที่คืนมากกว่ายอดในบิล %', inv.invoice_no;
      end if;
      perform public.apply_invoice_tax(inv.id, inv.vat_rate, inv.vat_inclusive, inv.wht_rate);
    end loop;
  end if;

  v_before := public.deposit_balance(c.id);
  v_dep := v_before;

  -- หักเงินประกันชำระบิลที่ค้างทุกใบ ใบเก่าก่อน
  if coalesce(p_use_deposit, false) and v_dep > 0 then
    for inv in
      select * from public.invoices i
      where i.contract_id = c.id and i.status in ('unpaid', 'partial')
      order by i.due_date, i.issue_date, i.created_at
    loop
      exit when v_dep <= 0;
      v_amt := least(inv.total - inv.paid_amount, v_dep);
      continue when v_amt <= 0;
      perform public.record_payment(inv.id, v_amt, p_moved_out_on, 'deposit', null, null, 'หักจากเงินประกันตอนย้ายออก');
      v_dep := v_dep - v_amt;
      v_settled := v_settled + v_amt;
      v_paid := v_paid || inv.invoice_no;
    end loop;
    if v_settled > 0 then
      perform public.record_deposit(c.id, 'deduct', v_settled, p_moved_out_on, null, null,
        'หักชำระบิลตอนย้ายออก: ' || array_to_string(v_paid, ', '));
    end if;
  end if;

  if p_refund_method is not null and v_dep > 0 then
    perform public.record_deposit(c.id, 'refund', v_dep, p_moved_out_on, p_refund_method, p_refund_reference, 'คืนเงินประกันตอนย้ายออก');
    v_refund := v_dep;
  end if;

  select coalesce(sum(total - paid_amount), 0) into v_owed
  from public.invoices where contract_id = c.id and status in ('unpaid', 'partial');

  perform public.end_contract(c.id, coalesce(p_status, 'ended'), p_moved_out_on, p_note);

  insert into public.move_outs (contract_id, moved_out_on, final_invoice_id, deposit_before, settled, refund, still_owed, summary)
  values (c.id, p_moved_out_on, v_final, v_before, v_settled, v_refund, v_owed, coalesce(p_summary, '{}'::jsonb))
  on conflict (contract_id) do update
    set moved_out_on = excluded.moved_out_on, final_invoice_id = excluded.final_invoice_id,
        deposit_before = excluded.deposit_before, settled = excluded.settled, refund = excluded.refund,
        still_owed = excluded.still_owed, summary = excluded.summary, created_at = now();

  return v_final;
end;
$$;

revoke execute on function public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb, text, jsonb) from anon, public;
grant execute on function public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb, text, jsonb) to authenticated;

notify pgrst, 'reload schema';

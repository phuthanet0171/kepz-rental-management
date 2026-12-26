-- =====================================================================
-- Kepz — มัดจำและค่าปรับรายชิ้น + ตกลงลดค่าปรับจ่ายช้า + ส่วนลด
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0044 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้: ของทุกชิ้นใช้มัดจำ/ค่าปรับของแบบตามเดิม · ค่าปรับจ่ายช้า "ไม่คิด" ได้ แต่ "แก้ยอด" ไม่ได้
--   ส่วนลดใส่ได้เฉพาะตอนออกบิลใหม่ (ใส่ในการจองหรือบิลที่ออกไปแล้วไม่ได้)
--
-- ทำอะไร:
--   1) units.deposit, units.late_fee = มัดจำ และค่าปรับคืนช้าต่อวัน ของชิ้นนี้ (ว่าง = ใช้ของแบบ)
--      การจองที่ทำไปแล้วไม่เปลี่ยน (เก็บมัดจำและค่าปรับของตัวเองอยู่แล้ว)
--   2) late_fee_charges.charged_invoice_id ว่างได้ = ยอดค่าปรับที่ตกลงกันตอนรับเงิน ยังไม่ได้ใส่ในบิลไหน
--      บิลรอบถัดไปใช้ยอดนี้แทนยอดที่ระบบคิด · สิทธิ์เดิม: เจ้าของเท่านั้นที่เพิ่ม/ลบ ไม่เห็นข้ามกิจการ
--   3) bookings.discount = ส่วนลดของการจอง · rent_amount ยังเป็นค่าเช่าหลังหักส่วนลด (ยอดเดิมทุกที่คิดเหมือนเดิม)
--   4) set_invoice_discount() = เพิ่ม แก้ หรือเอาส่วนลดออก ในบิลที่ยังจ่ายไม่ครบ แล้วคิดยอดและภาษีใหม่ในครั้งเดียว
-- =====================================================================

alter table public.units add column if not exists deposit numeric(12,2);
alter table public.units drop constraint if exists units_deposit_check;
alter table public.units add constraint units_deposit_check check (deposit >= 0);
alter table public.units add column if not exists late_fee numeric(12,2);
alter table public.units drop constraint if exists units_late_fee_check;
alter table public.units add constraint units_late_fee_check check (late_fee >= 0);

alter table public.late_fee_charges alter column charged_invoice_id drop not null;

create or replace function public.late_fee_charges_guard()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.invoices where id = new.invoice_id and org_id = new.org_id)
     or (new.charged_invoice_id is not null
         and not exists (select 1 from public.invoices where id = new.charged_invoice_id and org_id = new.org_id)) then
    raise exception 'ไม่พบใบวางบิลนี้ในกิจการของคุณ';
  end if;
  return new;
end;
$$;

alter table public.bookings add column if not exists discount numeric(12,2) not null default 0;
alter table public.bookings drop constraint if exists bookings_discount_check;
alter table public.bookings add constraint bookings_discount_check check (discount >= 0);

-- รายการในบิลแก้หรือลบไม่ได้ตามเดิม ยกเว้นแถวส่วนลดของบิลที่ยังจ่ายไม่ครบ (เจ้าของเท่านั้น)
drop policy if exists invoice_items_discount_update on public.invoice_items;
create policy invoice_items_discount_update on public.invoice_items for update to authenticated
  using (item_type = 'discount' and public.is_owner()
         and exists (select 1 from public.invoices i where i.id = invoice_id and i.status in ('unpaid', 'partial')))
  with check (item_type = 'discount' and public.is_owner());
drop policy if exists invoice_items_discount_delete on public.invoice_items;
create policy invoice_items_discount_delete on public.invoice_items for delete to authenticated
  using (item_type = 'discount' and public.is_owner()
         and exists (select 1 from public.invoices i where i.id = invoice_id and i.status in ('unpaid', 'partial')));

-- p_item_id ว่าง = เพิ่มส่วนลดใหม่ · มีค่า = แก้ส่วนลดรายการนั้น · p_amount 0 = เอาส่วนลดรายการนั้นออก
create or replace function public.set_invoice_discount(
  p_invoice_id uuid,
  p_item_id uuid,
  p_amount numeric,
  p_label text
)
returns void
language plpgsql
set search_path = public
as $$
declare
  inv      public.invoices;
  v_amount numeric(12,2) := round(coalesce(p_amount, 0), 2);
  v_label  text := coalesce(nullif(trim(p_label), ''), 'ส่วนลด');
begin
  perform public.assert_owner();

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'ไม่พบใบวางบิล';
  end if;
  if inv.status = 'void' then
    raise exception 'ใบวางบิลนี้ถูกยกเลิกแล้ว';
  end if;
  if inv.status = 'paid' then
    raise exception 'บิลนี้รับเงินครบแล้ว ใส่ส่วนลดไม่ได้';
  end if;
  if (inv.vat_rate > 0 or inv.wht_rate > 0)
     and exists (select 1 from public.payments where invoice_id = inv.id and not is_void) then
    raise exception 'บิลนี้มีภาษีและรับเงินไปแล้วบางส่วน ใส่ส่วนลดไม่ได้ ต้องยกเลิกใบเสร็จก่อน';
  end if;
  if v_amount < 0 or (v_amount = 0 and p_item_id is null) then
    raise exception 'ส่วนลดต้องมากกว่า 0';
  end if;

  if p_item_id is null then
    insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
    select inv.id, coalesce(max(sort_order), 0) + 1, 'discount', v_label, 1, -v_amount, -v_amount
    from public.invoice_items where invoice_id = inv.id;
  elsif v_amount = 0 then
    delete from public.invoice_items where id = p_item_id and invoice_id = inv.id and item_type = 'discount';
    if not found then
      raise exception 'ไม่พบส่วนลดนี้ในบิล';
    end if;
  else
    update public.invoice_items
    set description = v_label, quantity = 1, unit_price = -v_amount, amount = -v_amount
    where id = p_item_id and invoice_id = inv.id and item_type = 'discount';
    if not found then
      raise exception 'ไม่พบส่วนลดนี้ในบิล';
    end if;
  end if;

  -- ส่วนลดลดได้ไม่เกินค่าเช่าและค่าใช้จ่ายในบิล (ไม่กินเงินประกัน)
  if (select coalesce(sum(amount), 0) from public.invoice_items where invoice_id = inv.id and item_type <> 'deposit') < 0 then
    raise exception 'ส่วนลดมากกว่ายอดในบิล';
  end if;

  perform public.apply_invoice_tax(inv.id, inv.vat_rate, inv.vat_inclusive, inv.wht_rate);
end;
$$;

revoke execute on function public.set_invoice_discount(uuid, uuid, numeric, text) from anon, public;
grant execute on function public.set_invoice_discount(uuid, uuid, numeric, text) to authenticated;

notify pgrst, 'reload schema';

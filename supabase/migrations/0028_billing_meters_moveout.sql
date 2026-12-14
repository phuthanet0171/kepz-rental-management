-- =====================================================================
-- Kepz — รับเงินสด · รอบบิลวันเดียวกันทุกห้อง · จ่ายภายในกี่วัน · ค่าปรับอัตโนมัติ
--         มิเตอร์น้ำ/ไฟ · สรุปย้ายออก
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0027 แล้ว (รันครั้งเดียว รันซ้ำได้)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (เมนูใหม่จะบอกให้รันไฟล์นี้ก่อน)
--
-- 1) รับชำระเป็นเงินสดได้ (และ "หักจากเงินประกัน" ตอนย้ายออก)
-- 2) settings.bill_cycle_day: ตัดรอบบิลรายเดือนวันเดียวกันทุกห้อง (เช่น ทุกวันที่ 1)
--    contracts.cycle_day: วันตัดรอบของสัญญานั้น (ใส่ตอนทำสัญญา ว่าง = ตามวันเริ่มสัญญาแบบเดิม)
--    รอบแรก/รอบสุดท้ายที่ไม่เต็มเดือน แอปคิดค่าเช่าตามจำนวนวัน
-- 3) settings.payment_due_days: ให้ผู้เช่าจ่ายภายในกี่วันนับจากวันเริ่มรอบบิล
--    (ว่าง = ใช้ "ชำระภายในวันที่ … ของเดือน" แบบเดิม)
-- 4) late_fee_charges: จำว่าคิดค่าปรับจ่ายช้าของบิลไหนไปถึงวันไหนแล้ว จะได้ไม่คิดซ้ำ
--    ใบที่ใส่ค่าปรับถูกยกเลิก = ค่าปรับช่วงนั้นกลับมาค้างคิดใหม่ได้
-- 5) meter_readings: เลขมิเตอร์น้ำ/ไฟของแต่ละห้อง (ตามวันที่จด) + อัตราค่าน้ำค่าไฟในตั้งค่า/สาขา
-- 6) move_outs + move_out(): ย้ายออกในขั้นตอนเดียว (บิลสุดท้าย หักเงินประกัน คืนส่วนที่เหลือ ปิดสัญญา)
-- ทุกตารางเห็นได้เฉพาะกิจการของตัวเอง
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) ช่องทางรับเงิน
-- ---------------------------------------------------------------------
alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('transfer', 'credit_card', 'cash', 'deposit'));

alter table public.deposit_transactions drop constraint if exists deposit_transactions_method_check;
alter table public.deposit_transactions add constraint deposit_transactions_method_check
  check (method in ('transfer', 'credit_card', 'cash'));

-- ---------------------------------------------------------------------
-- 2–3) รอบบิล วันครบกำหนด อัตราค่าน้ำค่าไฟ
-- ---------------------------------------------------------------------
alter table public.settings
  add column if not exists bill_cycle_day   int check (bill_cycle_day between 1 and 28),
  add column if not exists payment_due_days int check (payment_due_days between 0 and 60),
  add column if not exists water_rate       numeric(10,2) check (water_rate >= 0),
  add column if not exists water_min        numeric(12,2) check (water_min >= 0),
  add column if not exists electric_rate    numeric(10,2) check (electric_rate >= 0),
  add column if not exists electric_min     numeric(12,2) check (electric_min >= 0);

-- ค่าเฉพาะสาขา: ว่าง = ใช้ค่ากลาง
alter table public.branches
  add column if not exists water_rate    numeric(10,2) check (water_rate >= 0),
  add column if not exists water_min     numeric(12,2) check (water_min >= 0),
  add column if not exists electric_rate numeric(10,2) check (electric_rate >= 0),
  add column if not exists electric_min  numeric(12,2) check (electric_min >= 0);

alter table public.contracts
  add column if not exists cycle_day int check (cycle_day between 1 and 28);

-- รอบบิลถัดไปของสัญญา
-- รายเดือนที่มี cycle_day: ตัดรอบทุกวันที่ cycle_day (รอบแรกนับจากวันเริ่มสัญญาถึงก่อนวันตัดรอบ)
-- อื่นๆ: นับรอบจากวันเริ่มสัญญาเหมือนเดิม
create or replace function public.next_billing_period(p_contract_id uuid)
returns table (period_start date, period_end date, months int, is_partial boolean)
language plpgsql
stable
as $$
declare
  c          public.contracts;
  v_m        int;
  v_last_end date;
  v_k        int := 0;
  v_anchor   date;
  v_next     date;
begin
  select * into c from public.contracts where id = p_contract_id;
  if not found then
    return;
  end if;

  v_m := public.billing_cycle_months(c.billing_cycle);

  select max(i.period_end) into v_last_end
  from public.invoices i
  where i.contract_id = c.id
    and i.status <> 'void'
    and i.period_end is not null
    and exists (select 1 from public.invoice_items it where it.invoice_id = i.id and it.item_type = 'rent');

  period_start := coalesce(v_last_end + 1, c.start_date);
  if period_start > c.end_date then
    return;
  end if;

  if c.billing_cycle = 'monthly' and c.cycle_day is not null then
    v_anchor := make_date(extract(year from period_start)::int, extract(month from period_start)::int, c.cycle_day);
    if v_anchor > period_start then
      v_anchor := (v_anchor - interval '1 month')::date;
    end if;
    v_next := (v_anchor + interval '1 month')::date;
    period_end := least(v_next - 1, c.end_date);
    is_partial := period_start <> v_anchor or period_end <> v_next - 1;
    months := 1;
    return next;
    return;
  end if;

  -- หาจุดตัดรอบ v_anchor <= period_start < v_next
  loop
    v_anchor := (c.start_date + make_interval(months => v_k * v_m))::date;
    v_next   := (c.start_date + make_interval(months => (v_k + 1) * v_m))::date;
    exit when v_next > period_start;
    v_k := v_k + 1;
  end loop;

  period_end := least(v_next - 1, c.end_date);
  is_partial := period_start <> v_anchor or period_end <> v_next - 1;

  -- นับเดือนตามจุดตัดรายเดือนที่ทับกับช่วง [period_start, period_end]
  months := 0;
  v_k := 0;
  loop
    v_anchor := (c.start_date + make_interval(months => v_k))::date;
    exit when v_anchor > period_end;
    v_next := (c.start_date + make_interval(months => v_k + 1))::date;
    if v_next > period_start then
      months := months + 1;
    end if;
    v_k := v_k + 1;
  end loop;

  return next;
end;
$$;

-- เพิ่มคอลัมน์ท้าย view (create or replace view เพิ่มคอลัมน์ได้เฉพาะท้าย)
create or replace view public.v_billing_due
with (security_invoker = true)
as
select
  vc.id as contract_id,
  vc.contract_no,
  vc.unit_code,
  vc.branch_id,
  vc.branch_name,
  vc.tenant_name,
  vc.tenant_phone,
  vc.billing_cycle,
  vc.monthly_rent,
  vc.end_date,
  p.period_start,
  p.period_end,
  p.months,
  p.is_partial,
  case
    when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) <= public.today_th()
    else p.period_start <= public.today_th() + (select due_soon_days from public.settings where id = 1)
  end as is_due,
  case when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) end as next_bill_date,
  c.cycle_day,
  c.start_date,
  c.unit_id
from public.v_contracts vc
join public.contracts c on c.id = vc.id
cross join lateral public.next_billing_period(vc.id) p
where vc.status = 'active';

-- ---------------------------------------------------------------------
-- 4) ค่าปรับจ่ายช้าที่คิดไปแล้ว
-- invoice_id         = บิลที่จ่ายช้า
-- charged_invoice_id = บิลที่ใส่ค่าปรับนี้ (บิลรอบถัดไป / บิลย้ายออก)
-- until_date         = คิดถึงวันนี้แล้ว · amount = 0 คือยกเว้นค่าปรับช่วงนี้
-- ---------------------------------------------------------------------
create table if not exists public.late_fee_charges (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  invoice_id         uuid not null references public.invoices (id) on delete cascade,
  charged_invoice_id uuid not null references public.invoices (id) on delete cascade,
  until_date         date not null,
  days               int not null check (days >= 0),
  amount             numeric(12,2) not null check (amount >= 0),
  created_at         timestamptz not null default now()
);
create index if not exists late_fee_charges_invoice_idx on public.late_fee_charges (invoice_id);
create index if not exists late_fee_charges_charged_idx on public.late_fee_charges (charged_invoice_id);

create or replace function public.late_fee_charges_guard()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.invoices where id = new.invoice_id and org_id = new.org_id)
     or not exists (select 1 from public.invoices where id = new.charged_invoice_id and org_id = new.org_id) then
    raise exception 'ไม่พบใบวางบิลนี้ในกิจการของคุณ';
  end if;
  return new;
end;
$$;
drop trigger if exists late_fee_charges_guard on public.late_fee_charges;
create trigger late_fee_charges_guard before insert or update on public.late_fee_charges
  for each row execute function public.late_fee_charges_guard();

alter table public.late_fee_charges enable row level security;
drop policy if exists late_fee_charges_select on public.late_fee_charges;
drop policy if exists late_fee_charges_insert on public.late_fee_charges;
drop policy if exists late_fee_charges_delete on public.late_fee_charges;
drop policy if exists late_fee_charges_org_only on public.late_fee_charges;
create policy late_fee_charges_select on public.late_fee_charges for select to authenticated using (public.is_member());
create policy late_fee_charges_insert on public.late_fee_charges for insert to authenticated with check (public.is_owner());
create policy late_fee_charges_delete on public.late_fee_charges for delete to authenticated using (public.is_owner());
create policy late_fee_charges_org_only on public.late_fee_charges as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.late_fee_charges from anon, public;
grant select, insert, delete on public.late_fee_charges to authenticated;
grant all on public.late_fee_charges to service_role;

-- ---------------------------------------------------------------------
-- 5) เลขมิเตอร์น้ำ/ไฟ
-- read_on    = วันที่จด (จดประจำรอบ จดตอนย้ายเข้า/ย้ายออก วันละ 1 ค่าต่อห้องต่อชนิด)
-- invoice_id = บิลที่คิดหน่วยถึงเลขนี้แล้ว (ว่าง หรือบิลถูกยกเลิก = ยังไม่ได้คิดเงิน)
-- ---------------------------------------------------------------------
create table if not exists public.meter_readings (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  unit_id     uuid not null references public.units (id) on delete cascade,
  kind        text not null check (kind in ('water', 'electric')),
  read_on     date not null,
  value       numeric(12,2) not null check (value >= 0),
  invoice_id  uuid references public.invoices (id) on delete set null,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists meter_readings_unit_kind_day_key on public.meter_readings (unit_id, kind, read_on);
create index if not exists meter_readings_org_day_idx on public.meter_readings (org_id, read_on);

drop trigger if exists meter_readings_updated_at on public.meter_readings;
create trigger meter_readings_updated_at before update on public.meter_readings
  for each row execute function public.set_updated_at();

create or replace function public.meter_readings_guard()
returns trigger
language plpgsql
as $$
begin
  -- เลขที่คิดเงินไปแล้ว (บิลยังไม่ถูกยกเลิก) ลบไม่ได้
  if tg_op = 'DELETE' then
    if old.invoice_id is not null
       and exists (select 1 from public.invoices where id = old.invoice_id and status <> 'void') then
      raise exception 'เลขมิเตอร์นี้ออกบิลไปแล้ว ลบไม่ได้ (ยกเลิกใบวางบิลก่อน)';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.org_id <> old.org_id then
    raise exception 'ย้ายเลขมิเตอร์ไปกิจการอื่นไม่ได้';
  end if;
  if not exists (select 1 from public.units where id = new.unit_id and org_id = new.org_id) then
    raise exception 'ไม่พบห้องนี้ในกิจการของคุณ';
  end if;
  if new.invoice_id is not null and (tg_op = 'INSERT' or new.invoice_id is distinct from old.invoice_id)
     and not exists (select 1 from public.invoices where id = new.invoice_id and org_id = new.org_id) then
    raise exception 'ไม่พบใบวางบิลนี้ในกิจการของคุณ';
  end if;
  -- เลขที่คิดเงินไปแล้ว (บิลยังไม่ถูกยกเลิก) แก้ไม่ได้
  if tg_op = 'UPDATE' and (new.value <> old.value or new.read_on <> old.read_on) and old.invoice_id is not null
     and exists (select 1 from public.invoices where id = old.invoice_id and status <> 'void') then
    raise exception 'เลขมิเตอร์นี้ออกบิลไปแล้ว แก้ไม่ได้ (ยกเลิกใบวางบิลก่อน)';
  end if;
  return new;
end;
$$;
drop trigger if exists meter_readings_guard on public.meter_readings;
create trigger meter_readings_guard before insert or update or delete on public.meter_readings
  for each row execute function public.meter_readings_guard();

drop trigger if exists meter_readings_audit on public.meter_readings;
create trigger meter_readings_audit after insert or update or delete on public.meter_readings
  for each row execute function public.audit_trigger();

-- พนักงานจดมิเตอร์ได้ ลบได้เฉพาะ Owner
alter table public.meter_readings enable row level security;
drop policy if exists meter_readings_select on public.meter_readings;
drop policy if exists meter_readings_insert on public.meter_readings;
drop policy if exists meter_readings_update on public.meter_readings;
drop policy if exists meter_readings_delete on public.meter_readings;
drop policy if exists meter_readings_org_only on public.meter_readings;
create policy meter_readings_select on public.meter_readings for select to authenticated using (public.is_member());
create policy meter_readings_insert on public.meter_readings for insert to authenticated with check (public.is_member());
create policy meter_readings_update on public.meter_readings for update to authenticated using (public.is_member()) with check (public.is_member());
create policy meter_readings_delete on public.meter_readings for delete to authenticated using (public.is_owner());
create policy meter_readings_org_only on public.meter_readings as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.meter_readings from anon, public;
grant select, insert, update, delete on public.meter_readings to authenticated;
grant all on public.meter_readings to service_role;

-- ---------------------------------------------------------------------
-- 6) ย้ายออก
-- ---------------------------------------------------------------------
create table if not exists public.move_outs (
  contract_id       uuid primary key references public.contracts (id) on delete cascade,
  org_id            uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  moved_out_on      date not null,
  final_invoice_id  uuid references public.invoices (id) on delete set null,
  deposit_before    numeric(12,2) not null default 0,
  settled           numeric(12,2) not null default 0,
  refund            numeric(12,2) not null default 0,
  still_owed        numeric(12,2) not null default 0,
  summary           jsonb not null default '{}'::jsonb,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now()
);

alter table public.move_outs enable row level security;
drop policy if exists move_outs_select on public.move_outs;
drop policy if exists move_outs_insert on public.move_outs;
drop policy if exists move_outs_update on public.move_outs;
drop policy if exists move_outs_org_only on public.move_outs;
create policy move_outs_select on public.move_outs for select to authenticated using (public.is_owner());
create policy move_outs_insert on public.move_outs for insert to authenticated with check (public.is_owner());
create policy move_outs_update on public.move_outs for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy move_outs_org_only on public.move_outs as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.move_outs from anon, public;
grant select, insert, update on public.move_outs to authenticated;
grant all on public.move_outs to service_role;

-- ย้ายออกในขั้นตอนเดียว (ทั้งหมดสำเร็จพร้อมกัน หรือไม่บันทึกอะไรเลย)
-- p_items      = ค่าใช้จ่ายตอนย้ายออก (ค่าน้ำไฟงวดสุดท้าย ค่าปรับ ค่าทำความสะอาด ค่าเสียหาย) → ออกเป็นบิลสุดท้าย
-- p_use_deposit = เอาเงินประกันหักบิลที่ค้างทั้งหมด (ใบเก่าก่อน)
-- p_refund_method = คืนส่วนที่เหลือทันทีด้วยช่องทางนี้ (ว่าง = ยังไม่คืน คืนทีหลังในหน้าสัญญาได้)
-- p_status     = ended (ย้ายออกตามปกติ/ครบสัญญา) หรือ cancelled (ยกเลิกสัญญาก่อนกำหนด)
-- คืน id ของบิลสุดท้าย (ไม่มีค่าใช้จ่ายตอนย้ายออก = null)
drop function if exists public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb);
create or replace function public.move_out(
  p_contract_id uuid,
  p_moved_out_on date,
  p_items jsonb,
  p_use_deposit boolean,
  p_refund_method text,
  p_refund_reference text,
  p_note text,
  p_summary jsonb,
  p_status text default 'ended'
)
returns uuid
language plpgsql
as $$
declare
  c          public.contracts;
  inv        public.invoices;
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

  v_before := public.deposit_balance(c.id);
  v_dep := v_before;

  -- หักเงินประกันชำระบิลที่ค้าง (ใบที่มีรายการเงินประกันเองไม่หัก)
  if coalesce(p_use_deposit, false) and v_dep > 0 then
    for inv in
      select * from public.invoices i
      where i.contract_id = c.id and i.status in ('unpaid', 'partial')
        and not exists (select 1 from public.invoice_items it where it.invoice_id = i.id and it.item_type = 'deposit')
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

revoke execute on function public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb, text) from anon, public;
grant execute on function public.move_out(uuid, date, jsonb, boolean, text, text, text, jsonb, text) to authenticated;

-- บิลค่าเช่าที่จ่ายช้าและยังมีค่าปรับที่ยังไม่ได้คิด (ถึงวันนี้) · เฉพาะสัญญาที่ยังเช่าอยู่
-- (ย้ายออกแล้ว ค่าปรับคิดถึงวันย้ายออกในบิลสุดท้าย ไม่เดินต่อ)
-- late_from = นับค่าปรับตั้งแต่วันนี้ (วันครบกำหนด หรือวันสุดท้ายที่คิดไปแล้ว)
-- late_until = ถึงวันนี้ (วันที่จ่ายครบ หรือวันนี้ถ้ายังค้าง)
create or replace view public.v_late_fee_pending
with (security_invoker = true)
as
select *
from (
  select
    i.id as invoice_id,
    i.invoice_no,
    i.contract_id,
    i.due_date,
    i.status,
    greatest(
      i.due_date,
      coalesce((
        select max(l.until_date)
        from public.late_fee_charges l
        join public.invoices ci on ci.id = l.charged_invoice_id
        where l.invoice_id = i.id and ci.status <> 'void'
      ), i.due_date)
    ) as late_from,
    case
      when i.status = 'paid' then (select max(p.paid_on) from public.payments p where p.invoice_id = i.id and not p.is_void)
      else public.today_th()
    end as late_until
  from public.invoices i
  join public.contracts c on c.id = i.contract_id and c.status = 'active'
  where i.status in ('unpaid', 'partial', 'paid')
    and exists (select 1 from public.invoice_items it where it.invoice_id = i.id and it.item_type = 'rent')
) x
where x.late_until > x.late_from;

-- เลขมิเตอร์ + คิดเงินไปแล้วหรือยัง (บิลที่ถูกยกเลิก = ยังไม่ได้คิด)
create or replace view public.v_meter_readings
with (security_invoker = true)
as
select
  r.id, r.org_id, r.unit_id, r.kind, r.read_on, r.value, r.invoice_id, r.created_at, r.updated_at,
  (r.invoice_id is not null and exists (
    select 1 from public.invoices i where i.id = r.invoice_id and i.status <> 'void'
  )) as billed
from public.meter_readings r;

grant select on public.v_late_fee_pending to authenticated;
grant select on public.v_meter_readings to authenticated;

notify pgrst, 'reload schema';

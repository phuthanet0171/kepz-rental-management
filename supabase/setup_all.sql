-- =====================================================================
-- Kepz — ตั้งค่าฐานข้อมูลทั้งหมดในครั้งเดียว (รวมไฟล์ migrations 0001–0033 ตามลำดับ)
-- ใช้กับ Supabase project ใหม่ที่ยังว่างเท่านั้น: วางทั้งไฟล์ใน SQL Editor แล้วกด Run ครั้งเดียว
-- ห้ามรันกับฐานข้อมูลที่ใช้งานจริงหรือที่เคยรันไฟล์เหล่านี้แล้ว
-- ไฟล์นี้สร้างจาก supabase/migrations — ถ้าแก้ migration ให้สร้างไฟล์นี้ใหม่
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0001_init.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz Management System — โครงสร้างฐานข้อมูล (Supabase / PostgreSQL)
-- วิธีใช้: คัดลอกทั้งไฟล์ไปวางใน Supabase > SQL Editor แล้วกด Run ครั้งเดียว
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- ผู้ใช้ระบบ: ตอนนี้มีเฉพาะ owner คนเดียว (โครงสร้างพร้อมเพิ่ม staff ภายหลัง)
-- ---------------------------------------------------------------------
create table public.app_users (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  role         text not null default 'owner' check (role in ('owner')),
  display_name text,
  created_at   timestamptz not null default now()
);

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_users
    where user_id = auth.uid() and role = 'owner'
  );
$$;

-- บัญชีแรกที่ถูกสร้างใน Supabase Auth จะได้เป็น owner อัตโนมัติ
-- บัญชีถัดไปจะไม่มีสิทธิ์เข้าถึงข้อมูลใด ๆ
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.app_users) then
    insert into public.app_users (user_id, role, display_name)
    values (new.id, 'owner', coalesce(new.email, 'Owner'));
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- กรณีสร้างบัญชีไว้ก่อนรันไฟล์นี้ ให้บัญชีที่เก่าที่สุดเป็น owner
insert into public.app_users (user_id, role, display_name)
select id, 'owner', coalesce(email, 'Owner')
from auth.users
where not exists (select 1 from public.app_users)
order by created_at
limit 1;

-- วันที่ปัจจุบันตามเวลาประเทศไทย
create or replace function public.today_th()
returns date
language sql
stable
as $$ select (now() at time zone 'Asia/Bangkok')::date; $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- ตั้งค่ากิจการ (มีแถวเดียว)
-- ---------------------------------------------------------------------
create table public.settings (
  id                   int primary key default 1 check (id = 1),
  business_name        text not null default 'Kepz Self Storage',
  business_address     text,
  business_phone       text,
  business_email       text,
  tax_id               text,
  vat_enabled          boolean not null default false,
  vat_rate             numeric(5,2) not null default 7 check (vat_rate >= 0 and vat_rate <= 30),
  vat_inclusive        boolean not null default true,
  invoice_prefix       text not null default 'INV' check (invoice_prefix ~ '^[A-Za-z0-9-]{1,10}$'),
  receipt_prefix       text not null default 'RC'  check (receipt_prefix ~ '^[A-Za-z0-9-]{1,10}$'),
  contract_prefix      text not null default 'CT'  check (contract_prefix ~ '^[A-Za-z0-9-]{1,10}$'),
  payment_instructions text,
  contract_terms       text,
  due_soon_days        int not null default 7  check (due_soon_days between 0 and 90),
  expiring_soon_days   int not null default 30 check (expiring_soon_days between 1 and 180),
  updated_at           timestamptz not null default now()
);
insert into public.settings (id) values (1);

create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- ประเภทห้อง / ที่จอด และราคาตั้งต้น
-- ---------------------------------------------------------------------
create table public.unit_types (
  code                  text primary key,
  name                  text not null,
  kind                  text not null check (kind in ('storage', 'parking')),
  size_label            text,
  code_prefix           text not null check (code_prefix ~ '^[A-Za-z0-9]{1,6}$'),
  default_monthly_price numeric(12,2) not null check (default_monthly_price >= 0),
  sort_order            int not null default 0
);

insert into public.unit_types (code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
  ('XS',      'ห้อง XS',   'storage', null, 'XS', 1200, 1),
  ('S',       'ห้อง S',    'storage', null, 'S',  1600, 2),
  ('M',       'ห้อง M',    'storage', null, 'M',  1700, 3),
  ('L',       'ห้อง L',    'storage', null, 'L',  4000, 4),
  ('PARKING', 'ที่จอดรถ', 'parking', null, 'P',  1990, 5);

-- ---------------------------------------------------------------------
-- สาขา
-- ---------------------------------------------------------------------
create table public.branches (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  address    text,
  phone      text,
  note       text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index branches_name_key on public.branches (lower(trim(name)));

create trigger branches_updated_at before update on public.branches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- ห้อง / ที่จอด
-- ---------------------------------------------------------------------
create table public.units (
  id             uuid primary key default gen_random_uuid(),
  branch_id      uuid not null references public.branches (id) on delete restrict,
  unit_type_code text not null references public.unit_types (code) on delete restrict,
  code           text not null check (length(trim(code)) between 1 and 20),
  monthly_price  numeric(12,2) check (monthly_price is null or monthly_price >= 0),
  is_maintenance boolean not null default false,
  is_active      boolean not null default true,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index units_branch_code_key on public.units (branch_id, upper(trim(code)));
create index units_branch_idx on public.units (branch_id);

create trigger units_updated_at before update on public.units
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- ผู้เช่า
-- ---------------------------------------------------------------------
create table public.tenants (
  id                      uuid primary key default gen_random_uuid(),
  tenant_type             text not null default 'individual' check (tenant_type in ('individual', 'company')),
  full_name               text not null check (length(trim(full_name)) > 0),
  phone                   text not null check (length(trim(phone)) > 0),
  email                   text,
  line_id                 text,
  id_number               text,
  address                 text,
  emergency_contact_name  text,
  emergency_contact_phone text,
  note                    text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index tenants_name_idx on public.tenants (lower(full_name));

create trigger tenants_updated_at before update on public.tenants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- เลขที่เอกสาร: <prefix><ปี พ.ศ.>-<ลำดับ 4 หลัก> เริ่มนับใหม่ทุกปี
-- ---------------------------------------------------------------------
create table public.doc_counters (
  doc_type text not null check (doc_type in ('invoice', 'receipt', 'contract')),
  year_be  int  not null,
  last_no  int  not null default 0,
  primary key (doc_type, year_be)
);

create or replace function public.next_doc_no(p_doc_type text)
returns text
language plpgsql
as $$
declare
  v_prefix text;
  v_year   int := extract(year from public.today_th())::int + 543;
  v_no     int;
begin
  select case p_doc_type
           when 'invoice'  then invoice_prefix
           when 'receipt'  then receipt_prefix
           when 'contract' then contract_prefix
         end
    into v_prefix
  from public.settings where id = 1;

  if v_prefix is null then
    raise exception 'ไม่รู้จักประเภทเอกสาร %', p_doc_type;
  end if;

  insert into public.doc_counters as c (doc_type, year_be, last_no)
  values (p_doc_type, v_year, 1)
  on conflict (doc_type, year_be) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  return v_prefix || v_year::text || '-' || lpad(v_no::text, greatest(4, length(v_no::text)), '0');
end;
$$;

-- ---------------------------------------------------------------------
-- สัญญาเช่า
-- ---------------------------------------------------------------------
create table public.contracts (
  id             uuid primary key default gen_random_uuid(),
  contract_no    text not null unique,
  unit_id        uuid not null references public.units (id) on delete restrict,
  tenant_id      uuid not null references public.tenants (id) on delete restrict,
  start_date     date not null,
  end_date       date not null,
  billing_cycle  text not null check (billing_cycle in ('monthly', 'semiannual', 'annual')),
  monthly_rent   numeric(12,2) not null check (monthly_rent >= 0),
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  status         text not null default 'active' check (status in ('active', 'ended', 'cancelled')),
  ended_on       date,
  end_reason     text,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (end_date >= start_date),
  check ((status = 'active') = (ended_on is null))
);
-- หนึ่งห้องมีสัญญาที่ใช้งานอยู่ได้เพียงสัญญาเดียว
create unique index contracts_one_active_per_unit on public.contracts (unit_id) where status = 'active';
create index contracts_tenant_idx on public.contracts (tenant_id);

create trigger contracts_updated_at before update on public.contracts
  for each row execute function public.set_updated_at();

create table public.contract_renewals (
  id                uuid primary key default gen_random_uuid(),
  contract_id       uuid not null references public.contracts (id) on delete cascade,
  previous_end_date date not null,
  new_end_date      date not null,
  previous_rent     numeric(12,2) not null,
  new_rent          numeric(12,2) not null,
  note              text,
  created_at        timestamptz not null default now()
);
create index contract_renewals_contract_idx on public.contract_renewals (contract_id);

-- ---------------------------------------------------------------------
-- เงินประกัน: รับ / คืน / หัก
-- ---------------------------------------------------------------------
create table public.deposit_transactions (
  id          uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete restrict,
  txn_type    text not null check (txn_type in ('receive', 'refund', 'deduct')),
  amount      numeric(12,2) not null check (amount > 0),
  txn_date    date not null,
  method      text check (method in ('transfer', 'credit_card')),
  reference   text,
  note        text,
  created_at  timestamptz not null default now(),
  check (txn_type = 'deduct' or method is not null)
);
create index deposit_transactions_contract_idx on public.deposit_transactions (contract_id);

-- ---------------------------------------------------------------------
-- ใบแจ้งหนี้
-- ---------------------------------------------------------------------
create table public.invoices (
  id            uuid primary key default gen_random_uuid(),
  invoice_no    text not null unique,
  contract_id   uuid not null references public.contracts (id) on delete restrict,
  period_start  date,
  period_end    date,
  issue_date    date not null,
  due_date      date not null,
  subtotal      numeric(12,2) not null,
  vat_rate      numeric(5,2) not null default 0,
  vat_inclusive boolean not null default true,
  vat_amount    numeric(12,2) not null default 0,
  total         numeric(12,2) not null check (total >= 0),
  paid_amount   numeric(12,2) not null default 0 check (paid_amount >= 0),
  status        text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'void')),
  note          text,
  void_reason   text,
  voided_at     timestamptz,
  created_at    timestamptz not null default now(),
  check (due_date >= issue_date),
  check ((period_start is null) = (period_end is null)),
  check (period_end is null or period_end >= period_start),
  check (paid_amount <= total)
);
create index invoices_contract_idx on public.invoices (contract_id);
create index invoices_status_due_idx on public.invoices (status, due_date);

create table public.invoice_items (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  sort_order  int not null default 0,
  item_type   text not null check (item_type in ('rent', 'late_fee', 'other', 'discount')),
  description text not null check (length(trim(description)) > 0),
  quantity    numeric(10,2) not null check (quantity > 0),
  unit_price  numeric(12,2) not null,
  amount      numeric(12,2) not null,
  check ((item_type = 'discount') = (amount < 0) or amount = 0)
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);

-- ---------------------------------------------------------------------
-- การรับชำระ (ใบเสร็จ 1 ใบต่อการชำระ 1 ครั้ง)
-- ---------------------------------------------------------------------
create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  receipt_no  text not null unique,
  invoice_id  uuid not null references public.invoices (id) on delete restrict,
  paid_on     date not null,
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null check (method in ('transfer', 'credit_card')),
  reference   text,
  slip_path   text,
  note        text,
  is_void     boolean not null default false,
  void_reason text,
  voided_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_paid_on_idx on public.payments (paid_on);

-- คำนวณยอดชำระและสถานะของใบแจ้งหนี้ใหม่ทุกครั้งที่การชำระเปลี่ยน
create or replace function public.recompute_invoice_paid()
returns trigger
language plpgsql
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_paid  numeric(12,2);
  v_total numeric(12,2);
  v_status text;
begin
  select total, status into v_total, v_status
  from public.invoices where id = v_invoice_id for update;

  select coalesce(sum(amount), 0) into v_paid
  from public.payments where invoice_id = v_invoice_id and not is_void;

  if v_paid > v_total then
    raise exception 'ยอดรับชำระรวม (% บาท) เกินยอดใบแจ้งหนี้ (% บาท)', v_paid, v_total;
  end if;

  if v_status = 'void' and v_paid > 0 then
    raise exception 'ใบแจ้งหนี้นี้ถูกยกเลิกแล้ว ไม่สามารถรับชำระได้';
  end if;

  update public.invoices
  set paid_amount = v_paid,
      status = case
                 when status = 'void' then 'void'
                 when v_paid = 0 then 'unpaid'
                 when v_paid < total then 'partial'
                 else 'paid'
               end
  where id = v_invoice_id;

  return null;
end;
$$;

create trigger payments_recompute_invoice
  after insert or update or delete on public.payments
  for each row execute function public.recompute_invoice_paid();

-- ---------------------------------------------------------------------
-- ประวัติการแก้ไขข้อมูล
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigserial primary key,
  table_name  text not null,
  record_id   text,
  action      text not null,
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id);
create index audit_logs_changed_at_idx on public.audit_logs (changed_at desc);

create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  insert into public.audit_logs (table_name, record_id, action, old_data, new_data, changed_by)
  values (
    tg_table_name,
    coalesce(v_new, v_old) ->> case when tg_table_name = 'unit_types' then 'code' else 'id' end,
    lower(tg_op),
    v_old,
    v_new,
    auth.uid()
  );
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'unit_types', 'branches', 'units', 'tenants', 'contracts',
    'contract_renewals', 'deposit_transactions', 'invoices', 'invoice_items', 'payments'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_trigger()',
      t || '_audit', t);
  end loop;
end;
$$;

-- =====================================================================
-- ฟังก์ชันงานธุรกิจ (เรียกจากแอปผ่าน supabase.rpc)
-- ทุกฟังก์ชันเป็น security invoker จึงอยู่ภายใต้ RLS ด้านล่าง
-- =====================================================================

create or replace function public.assert_owner()
returns void
language plpgsql
stable
as $$
begin
  if not public.is_owner() then
    raise exception 'ไม่มีสิทธิ์ดำเนินการ' using errcode = '42501';
  end if;
end;
$$;

-- เพิ่มห้องตามจำนวน โดยรันเลขต่อจากรหัสเดิมของประเภทนั้นในสาขา เช่น XS-01, XS-02
create or replace function public.add_units(p_branch_id uuid, p_unit_type_code text, p_count int)
returns int
language plpgsql
as $$
declare
  v_prefix text;
  v_max    int;
  i        int;
  v_no     int;
begin
  perform public.assert_owner();

  if p_count is null or p_count < 0 or p_count > 500 then
    raise exception 'จำนวนต้องอยู่ระหว่าง 0 ถึง 500';
  end if;
  if p_count = 0 then
    return 0;
  end if;

  select code_prefix into v_prefix from public.unit_types where code = p_unit_type_code;
  if v_prefix is null then
    raise exception 'ไม่พบประเภทห้อง %', p_unit_type_code;
  end if;

  perform 1 from public.branches where id = p_branch_id for update;
  if not found then
    raise exception 'ไม่พบสาขา';
  end if;

  select coalesce(max(substring(upper(code) from '^' || upper(v_prefix) || '-([0-9]+)$')::int), 0)
    into v_max
  from public.units
  where branch_id = p_branch_id;

  for i in 1..p_count loop
    v_no := v_max + i;
    insert into public.units (branch_id, unit_type_code, code)
    values (
      p_branch_id,
      p_unit_type_code,
      upper(v_prefix) || '-' || lpad(v_no::text, greatest(2, length(v_no::text)), '0')
    );
  end loop;

  return p_count;
end;
$$;

-- สร้างสาขาพร้อมห้องตามจำนวนที่ระบุ เช่น p_counts = {"XS": 10, "S": 8, "PARKING": 20}
create or replace function public.create_branch(
  p_name text,
  p_address text,
  p_phone text,
  p_note text,
  p_counts jsonb
)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
  t    record;
begin
  perform public.assert_owner();

  insert into public.branches (name, address, phone, note)
  values (trim(p_name), nullif(trim(p_address), ''), nullif(trim(p_phone), ''), nullif(trim(p_note), ''))
  returning id into v_id;

  for t in select code from public.unit_types order by sort_order loop
    perform public.add_units(v_id, t.code, coalesce((p_counts ->> t.code)::int, 0));
  end loop;

  return v_id;
end;
$$;

create or replace function public.billing_cycle_months(p_cycle text)
returns int
language sql
immutable
as $$
  select case p_cycle when 'monthly' then 1 when 'semiannual' then 6 when 'annual' then 12 end;
$$;

-- รอบบิลถัดไปของสัญญา นับรอบจากวันเริ่มสัญญาเสมอ (ไม่เลื่อนวันเมื่อเจอเดือนสั้น)
-- ไม่คืนแถวเมื่อออกบิลค่าเช่าครบถึงวันสิ้นสุดสัญญาแล้ว
-- months = จำนวนเดือนที่คิดค่าเช่า (เดือนที่ไม่เต็มนับเป็น 1 เดือน)
-- is_partial = รอบนี้สั้นกว่ารอบปกติ (เช่นรอบสุดท้ายก่อนหมดสัญญา) ควรตรวจยอดก่อนออกบิล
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

create or replace function public.create_contract(
  p_unit_id uuid,
  p_tenant_id uuid,
  p_start_date date,
  p_end_date date,
  p_billing_cycle text,
  p_monthly_rent numeric,
  p_deposit_amount numeric,
  p_note text,
  p_deposit_received_on date,
  p_deposit_method text,
  p_deposit_reference text
)
returns uuid
language plpgsql
as $$
declare
  u    public.units;
  v_id uuid;
begin
  perform public.assert_owner();

  select * into u from public.units where id = p_unit_id for update;
  if not found then
    raise exception 'ไม่พบห้อง';
  end if;
  if not u.is_active then
    raise exception 'ห้อง % ถูกปิดใช้งานแล้ว', u.code;
  end if;
  if u.is_maintenance then
    raise exception 'ห้อง % อยู่ระหว่างปิดปรับปรุง', u.code;
  end if;
  if exists (select 1 from public.contracts where unit_id = p_unit_id and status = 'active') then
    raise exception 'ห้อง % มีผู้เช่าอยู่แล้ว', u.code;
  end if;

  insert into public.contracts (
    contract_no, unit_id, tenant_id, start_date, end_date,
    billing_cycle, monthly_rent, deposit_amount, note
  ) values (
    public.next_doc_no('contract'), p_unit_id, p_tenant_id, p_start_date, p_end_date,
    p_billing_cycle, p_monthly_rent, coalesce(p_deposit_amount, 0), nullif(trim(p_note), '')
  ) returning id into v_id;

  if p_deposit_received_on is not null and coalesce(p_deposit_amount, 0) > 0 then
    insert into public.deposit_transactions (contract_id, txn_type, amount, txn_date, method, reference)
    values (v_id, 'receive', p_deposit_amount, p_deposit_received_on, p_deposit_method, nullif(trim(p_deposit_reference), ''));
  end if;

  return v_id;
end;
$$;

create or replace function public.renew_contract(
  p_contract_id uuid,
  p_new_end_date date,
  p_new_rent numeric,
  p_note text
)
returns void
language plpgsql
as $$
declare
  c public.contracts;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status <> 'active' then
    raise exception 'ต่อสัญญาได้เฉพาะสัญญาที่ยังใช้งานอยู่';
  end if;
  if p_new_end_date <= c.end_date then
    raise exception 'วันสิ้นสุดใหม่ต้องอยู่หลังวันสิ้นสุดเดิม (%)', to_char(c.end_date, 'DD/MM/YYYY');
  end if;
  if p_new_rent is null or p_new_rent < 0 then
    raise exception 'ค่าเช่าไม่ถูกต้อง';
  end if;

  insert into public.contract_renewals (contract_id, previous_end_date, new_end_date, previous_rent, new_rent, note)
  values (c.id, c.end_date, p_new_end_date, c.monthly_rent, p_new_rent, nullif(trim(p_note), ''));

  update public.contracts
  set end_date = p_new_end_date, monthly_rent = p_new_rent
  where id = c.id;
end;
$$;

create or replace function public.end_contract(
  p_contract_id uuid,
  p_status text,
  p_ended_on date,
  p_reason text
)
returns void
language plpgsql
as $$
declare
  c public.contracts;
begin
  perform public.assert_owner();

  if p_status not in ('ended', 'cancelled') then
    raise exception 'สถานะไม่ถูกต้อง';
  end if;

  select * into c from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status <> 'active' then
    raise exception 'สัญญานี้สิ้นสุดไปแล้ว';
  end if;
  if p_ended_on is null or p_ended_on < c.start_date then
    raise exception 'วันที่สิ้นสุดต้องไม่ก่อนวันเริ่มสัญญา';
  end if;

  update public.contracts
  set status = p_status, ended_on = p_ended_on, end_reason = nullif(trim(p_reason), '')
  where id = c.id;
end;
$$;

create or replace function public.deposit_balance(p_contract_id uuid)
returns numeric
language sql
stable
as $$
  select coalesce(sum(case txn_type when 'receive' then amount else -amount end), 0)
  from public.deposit_transactions
  where contract_id = p_contract_id;
$$;

create or replace function public.record_deposit(
  p_contract_id uuid,
  p_txn_type text,
  p_amount numeric,
  p_txn_date date,
  p_method text,
  p_reference text,
  p_note text
)
returns uuid
language plpgsql
as $$
declare
  c         public.contracts;
  v_balance numeric;
  v_id      uuid;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;

  v_balance := public.deposit_balance(c.id);

  if p_txn_type = 'receive' then
    if v_balance + p_amount > c.deposit_amount then
      raise exception 'ยอดรับเงินประกันรวมเกินยอดที่ระบุในสัญญา (% บาท)', c.deposit_amount;
    end if;
  elsif p_txn_type in ('refund', 'deduct') then
    if p_amount > v_balance then
      raise exception 'ยอดเกินเงินประกันคงเหลือ (% บาท)', v_balance;
    end if;
  else
    raise exception 'ประเภทรายการไม่ถูกต้อง';
  end if;

  insert into public.deposit_transactions (contract_id, txn_type, amount, txn_date, method, reference, note)
  values (
    c.id, p_txn_type, p_amount, p_txn_date,
    case when p_txn_type = 'deduct' then null else p_method end,
    nullif(trim(p_reference), ''), nullif(trim(p_note), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- สร้างใบแจ้งหนี้ p_items = [{"item_type":"rent","description":"...","quantity":1,"unit_price":1200}, ...]
create or replace function public.create_invoice(
  p_contract_id uuid,
  p_period_start date,
  p_period_end date,
  p_issue_date date,
  p_due_date date,
  p_items jsonb,
  p_note text
)
returns uuid
language plpgsql
as $$
declare
  c         public.contracts;
  s         public.settings;
  v_id      uuid;
  v_sum     numeric(12,2) := 0;
  v_vat     numeric(12,2) := 0;
  v_sub     numeric(12,2);
  v_total   numeric(12,2);
  v_rate    numeric(5,2);
  v_has_rent boolean := false;
  it        jsonb;
  v_qty     numeric;
  v_price   numeric;
  v_amount  numeric(12,2);
  v_type    text;
  v_order   int := 0;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status = 'cancelled' then
    raise exception 'สัญญานี้ถูกยกเลิกแล้ว';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ต้องมีรายการอย่างน้อย 1 รายการ';
  end if;

  if (p_period_start is null) <> (p_period_end is null) then
    raise exception 'ต้องระบุรอบบิลทั้งวันเริ่มและวันสิ้นสุด';
  end if;
  if p_period_start is not null then
    if p_period_end < p_period_start then
      raise exception 'วันสิ้นสุดรอบบิลต้องไม่ก่อนวันเริ่ม';
    end if;
    if p_period_start < c.start_date or p_period_end > c.end_date then
      raise exception 'รอบบิลต้องอยู่ในช่วงสัญญา (% ถึง %)',
        to_char(c.start_date, 'DD/MM/YYYY'), to_char(c.end_date, 'DD/MM/YYYY');
    end if;
  end if;

  select * into s from public.settings where id = 1;
  v_rate := case when s.vat_enabled then s.vat_rate else 0 end;

  insert into public.invoices (
    invoice_no, contract_id, period_start, period_end, issue_date, due_date,
    subtotal, vat_rate, vat_inclusive, vat_amount, total, note
  ) values (
    public.next_doc_no('invoice'), c.id, p_period_start, p_period_end, p_issue_date, p_due_date,
    0, v_rate, s.vat_inclusive, 0, 0, nullif(trim(p_note), '')
  ) returning id into v_id;

  for it in select value from jsonb_array_elements(p_items) loop
    v_type  := it ->> 'item_type';
    v_qty   := (it ->> 'quantity')::numeric;
    v_price := abs((it ->> 'unit_price')::numeric);
    if v_type not in ('rent', 'late_fee', 'other', 'discount') then
      raise exception 'ประเภทรายการไม่ถูกต้อง';
    end if;
    if v_qty is null or v_qty <= 0 then
      raise exception 'จำนวนต้องมากกว่า 0';
    end if;
    if v_price is null or v_price = 0 then
      raise exception 'ราคาต่อหน่วยต้องมากกว่า 0';
    end if;
    v_amount := round(v_qty * v_price, 2);
    if v_type = 'discount' then
      v_amount := -v_amount;
      v_price  := -v_price;
    end if;
    if v_type = 'rent' then
      v_has_rent := true;
    end if;
    v_order := v_order + 1;

    insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
    values (v_id, v_order, v_type, trim(it ->> 'description'), v_qty, v_price, v_amount);

    v_sum := v_sum + v_amount;
  end loop;

  if v_sum < 0 then
    raise exception 'ยอดรวมต้องไม่ติดลบ';
  end if;

  if v_has_rent and p_period_start is null then
    raise exception 'รายการค่าเช่าต้องระบุรอบบิล';
  end if;

  -- กันออกบิลค่าเช่าซ้อนรอบเดิม
  if v_has_rent and exists (
    select 1
    from public.invoices i
    where i.contract_id = c.id
      and i.id <> v_id
      and i.status <> 'void'
      and i.period_start is not null
      and i.period_start <= p_period_end
      and i.period_end >= p_period_start
      and exists (select 1 from public.invoice_items x where x.invoice_id = i.id and x.item_type = 'rent')
  ) then
    raise exception 'มีใบแจ้งหนี้ค่าเช่าที่ครอบคลุมช่วง % ถึง % อยู่แล้ว',
      to_char(p_period_start, 'DD/MM/YYYY'), to_char(p_period_end, 'DD/MM/YYYY');
  end if;

  if v_rate = 0 then
    v_sub := v_sum; v_vat := 0; v_total := v_sum;
  elsif s.vat_inclusive then
    v_total := v_sum;
    v_vat   := round(v_sum * v_rate / (100 + v_rate), 2);
    v_sub   := v_total - v_vat;
  else
    v_sub   := v_sum;
    v_vat   := round(v_sum * v_rate / 100, 2);
    v_total := v_sub + v_vat;
  end if;

  update public.invoices
  set subtotal = v_sub, vat_amount = v_vat, total = v_total,
      status = case when v_total = 0 then 'paid' else 'unpaid' end
  where id = v_id;

  return v_id;
end;
$$;

create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql
as $$
declare
  inv public.invoices;
begin
  perform public.assert_owner();

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'ไม่พบใบแจ้งหนี้';
  end if;
  if inv.status = 'void' then
    raise exception 'ใบแจ้งหนี้นี้ถูกยกเลิกไปแล้ว';
  end if;
  if exists (select 1 from public.payments where invoice_id = inv.id and not is_void) then
    raise exception 'มีการรับชำระแล้ว ต้องยกเลิกใบเสร็จทั้งหมดก่อน';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'กรุณาระบุเหตุผลการยกเลิก';
  end if;

  update public.invoices
  set status = 'void', void_reason = trim(p_reason), voided_at = now()
  where id = inv.id;
end;
$$;

create or replace function public.record_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_paid_on date,
  p_method text,
  p_reference text,
  p_slip_path text,
  p_note text
)
returns uuid
language plpgsql
as $$
declare
  inv  public.invoices;
  v_id uuid;
begin
  perform public.assert_owner();

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'ไม่พบใบแจ้งหนี้';
  end if;
  if inv.status = 'void' then
    raise exception 'ใบแจ้งหนี้นี้ถูกยกเลิกแล้ว';
  end if;
  if inv.status = 'paid' then
    raise exception 'ใบแจ้งหนี้นี้ชำระครบแล้ว';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'ยอดชำระต้องมากกว่า 0';
  end if;
  if p_amount > inv.total - inv.paid_amount then
    raise exception 'ยอดชำระเกินยอดค้าง (% บาท)', inv.total - inv.paid_amount;
  end if;

  insert into public.payments (receipt_no, invoice_id, paid_on, amount, method, reference, slip_path, note)
  values (
    public.next_doc_no('receipt'), inv.id, p_paid_on, p_amount, p_method,
    nullif(trim(p_reference), ''), nullif(trim(p_slip_path), ''), nullif(trim(p_note), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
as $$
declare
  p public.payments;
begin
  perform public.assert_owner();

  select * into p from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'ไม่พบรายการชำระ';
  end if;
  if p.is_void then
    raise exception 'รายการนี้ถูกยกเลิกไปแล้ว';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'กรุณาระบุเหตุผลการยกเลิก';
  end if;

  update public.payments
  set is_void = true, void_reason = trim(p_reason), voided_at = now()
  where id = p.id;
end;
$$;

-- =====================================================================
-- Views (security_invoker: ใช้สิทธิ์ของผู้เรียก จึงอยู่ภายใต้ RLS)
-- =====================================================================

create or replace view public.v_units
with (security_invoker = true)
as
select
  u.id,
  u.branch_id,
  b.name as branch_name,
  u.unit_type_code,
  t.name as unit_type_name,
  t.kind,
  t.sort_order as type_sort,
  u.code,
  u.monthly_price,
  coalesce(u.monthly_price, t.default_monthly_price) as effective_price,
  u.is_maintenance,
  u.is_active,
  u.note,
  c.id as contract_id,
  c.contract_no,
  c.end_date as contract_end_date,
  c.monthly_rent as contract_rent,
  tn.id as tenant_id,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone,
  case
    when not u.is_active then 'inactive'
    when c.id is not null then 'occupied'
    when u.is_maintenance then 'maintenance'
    else 'available'
  end as status,
  (c.id is not null and c.end_date <= public.today_th() + (select expiring_soon_days from public.settings where id = 1))
    as is_expiring
from public.units u
join public.branches b on b.id = u.branch_id
join public.unit_types t on t.code = u.unit_type_code
left join public.contracts c on c.unit_id = u.id and c.status = 'active'
left join public.tenants tn on tn.id = c.tenant_id;

create or replace view public.v_invoices
with (security_invoker = true)
as
select
  i.*,
  i.total - i.paid_amount as outstanding,
  (i.status in ('unpaid', 'partial') and i.due_date < public.today_th()) as is_overdue,
  greatest(public.today_th() - i.due_date, 0) as days_overdue,
  c.contract_no,
  c.unit_id,
  u.code as unit_code,
  u.branch_id,
  b.name as branch_name,
  c.tenant_id,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone
from public.invoices i
join public.contracts c on c.id = i.contract_id
join public.units u on u.id = c.unit_id
join public.branches b on b.id = u.branch_id
join public.tenants tn on tn.id = c.tenant_id;

create or replace view public.v_contracts
with (security_invoker = true)
as
select
  c.*,
  u.code as unit_code,
  u.unit_type_code,
  ut.name as unit_type_name,
  u.branch_id,
  b.name as branch_name,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone,
  public.deposit_balance(c.id) as deposit_balance,
  (c.status = 'active' and c.end_date <= public.today_th() + (select expiring_soon_days from public.settings where id = 1))
    as is_expiring,
  (select coalesce(sum(i.total - i.paid_amount), 0)
     from public.invoices i
    where i.contract_id = c.id and i.status in ('unpaid', 'partial')) as outstanding
from public.contracts c
join public.units u on u.id = c.unit_id
join public.unit_types ut on ut.code = u.unit_type_code
join public.branches b on b.id = u.branch_id
join public.tenants tn on tn.id = c.tenant_id;

-- สัญญาที่ใช้งานอยู่พร้อมรอบบิลถัดไป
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
  (p.period_start <= public.today_th() + (select due_soon_days from public.settings where id = 1)) as is_due
from public.v_contracts vc
cross join lateral public.next_billing_period(vc.id) p
where vc.status = 'active';

-- =====================================================================
-- Row Level Security: เฉพาะ owner ที่ล็อกอินแล้ว
-- ตารางการเงินไม่มีสิทธิ์ลบ (ใช้การยกเลิกแทน)
-- =====================================================================

alter table public.app_users            enable row level security;
alter table public.settings             enable row level security;
alter table public.unit_types           enable row level security;
alter table public.branches             enable row level security;
alter table public.units                enable row level security;
alter table public.tenants              enable row level security;
alter table public.doc_counters         enable row level security;
alter table public.contracts            enable row level security;
alter table public.contract_renewals    enable row level security;
alter table public.deposit_transactions enable row level security;
alter table public.invoices             enable row level security;
alter table public.invoice_items        enable row level security;
alter table public.payments             enable row level security;
alter table public.audit_logs           enable row level security;

create policy app_users_self on public.app_users
  for select to authenticated using (user_id = auth.uid());

create policy settings_select on public.settings for select to authenticated using (public.is_owner());
create policy settings_update on public.settings for update to authenticated using (public.is_owner()) with check (public.is_owner());

create policy unit_types_select on public.unit_types for select to authenticated using (public.is_owner());
create policy unit_types_update on public.unit_types for update to authenticated using (public.is_owner()) with check (public.is_owner());

do $$
declare
  t text;
begin
  -- ตารางที่ owner อ่าน เพิ่ม แก้ และลบได้ (FK กันการลบข้อมูลที่ถูกอ้างถึง)
  foreach t in array array['branches', 'units', 'tenants'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_owner())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner()) with check (public.is_owner())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_owner())', t || '_delete', t);
  end loop;

  -- ตารางที่อ่าน เพิ่ม แก้ได้ แต่ห้ามลบ
  foreach t in array array['doc_counters', 'contracts', 'invoices', 'payments'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_owner())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner()) with check (public.is_owner())', t || '_update', t);
  end loop;

  -- ตารางที่บันทึกแล้วห้ามแก้ไขหรือลบ
  foreach t in array array['contract_renewals', 'deposit_transactions', 'invoice_items'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_owner())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner())', t || '_insert', t);
  end loop;
end;
$$;

create policy audit_logs_select on public.audit_logs for select to authenticated using (public.is_owner());

-- ผู้ที่ไม่ได้ล็อกอินไม่มีสิทธิ์ใด ๆ
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated;

-- =====================================================================
-- ที่เก็บสลิปการโอน (private bucket)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slips', 'slips', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy slips_select on storage.objects for select to authenticated
  using (bucket_id = 'slips' and public.is_owner());
create policy slips_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'slips' and public.is_owner());

-- ---------------------------------------------------------------------
-- 0002_floor_plans.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ผังสถานที่ (Floor plans) และการอัปเดตแบบเรียลไทม์
-- วิธีใช้: รันไฟล์นี้ใน Supabase > SQL Editor หลังจากรัน 0001_init.sql แล้ว (รันครั้งเดียว)
-- หน่วยของตำแหน่งและขนาดคือ "ช่องตาราง" (grid cell) ไม่ใช่ pixel
-- =====================================================================

-- ผังแต่ละชั้น / โซนของสาขา
create table public.floor_plans (
  id         uuid primary key default gen_random_uuid(),
  branch_id  uuid not null references public.branches (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 50),
  cols       int  not null default 48 check (cols between 10 and 300),
  rows       int  not null default 32 check (rows between 10 and 300),
  sort_order int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index floor_plans_branch_name_key on public.floor_plans (branch_id, lower(trim(name)));
create index floor_plans_branch_idx on public.floor_plans (branch_id, sort_order);

create trigger floor_plans_updated_at before update on public.floor_plans
  for each row execute function public.set_updated_at();

-- ตำแหน่งของห้องบนผัง (หนึ่งห้องอยู่ได้ผังเดียว)
create table public.unit_placements (
  unit_id       uuid primary key references public.units (id) on delete cascade,
  floor_plan_id uuid not null references public.floor_plans (id) on delete cascade,
  x             int not null check (x >= 0),
  y             int not null check (y >= 0),
  w             int not null check (w between 1 and 100),
  h             int not null check (h between 1 and 100),
  updated_at    timestamptz not null default now()
);
create index unit_placements_plan_idx on public.unit_placements (floor_plan_id);

-- ห้องต้องอยู่ในผังของสาขาเดียวกันเท่านั้น และต้องอยู่ภายในขอบผัง
create or replace function public.check_unit_placement()
returns trigger
language plpgsql
as $$
declare
  v_plan public.floor_plans;
  v_unit_branch uuid;
begin
  select * into v_plan from public.floor_plans where id = new.floor_plan_id;
  select branch_id into v_unit_branch from public.units where id = new.unit_id;
  if v_plan.branch_id <> v_unit_branch then
    raise exception 'ห้องนี้ไม่ได้อยู่ในสาขาของผังนี้';
  end if;
  if new.x + new.w > v_plan.cols or new.y + new.h > v_plan.rows then
    raise exception 'ตำแหน่งห้องเกินขอบผัง';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger unit_placements_check before insert or update on public.unit_placements
  for each row execute function public.check_unit_placement();

-- บันทึกผังทั้งแผ่นในครั้งเดียว
-- p_placements = [{"unit_id":"...","x":0,"y":0,"w":2,"h":2}, ...]
-- ห้องที่เคยอยู่ในผังนี้แต่ไม่มีในรายการ จะถูกนำออกจากผัง
create or replace function public.save_floor_plan(
  p_plan_id uuid,
  p_name text,
  p_cols int,
  p_rows int,
  p_placements jsonb
)
returns void
language plpgsql
as $$
declare
  v_ids uuid[];
begin
  perform public.assert_owner();

  perform 1 from public.floor_plans where id = p_plan_id for update;
  if not found then
    raise exception 'ไม่พบผัง';
  end if;

  if jsonb_typeof(p_placements) <> 'array' then
    raise exception 'ข้อมูลผังไม่ถูกต้อง';
  end if;

  select coalesce(array_agg((e ->> 'unit_id')::uuid), '{}')
    into v_ids
  from jsonb_array_elements(p_placements) e;

  if cardinality(v_ids) <> (select count(distinct u) from unnest(v_ids) u) then
    raise exception 'มีห้องซ้ำกันในผัง';
  end if;

  -- ตรวจกล่องทับกัน
  if exists (
    select 1
    from jsonb_array_elements(p_placements) a
    cross join jsonb_array_elements(p_placements) b
    where (a ->> 'unit_id') < (b ->> 'unit_id')
      and (a ->> 'x')::int < (b ->> 'x')::int + (b ->> 'w')::int
      and (b ->> 'x')::int < (a ->> 'x')::int + (a ->> 'w')::int
      and (a ->> 'y')::int < (b ->> 'y')::int + (b ->> 'h')::int
      and (b ->> 'y')::int < (a ->> 'y')::int + (a ->> 'h')::int
  ) then
    raise exception 'มีห้องวางทับกันอยู่ กรุณาจัดให้ไม่ซ้อนกันก่อนบันทึก';
  end if;

  update public.floor_plans
  set name = trim(p_name), cols = p_cols, rows = p_rows
  where id = p_plan_id;

  delete from public.unit_placements
  where floor_plan_id = p_plan_id and not (unit_id = any (v_ids));

  insert into public.unit_placements (unit_id, floor_plan_id, x, y, w, h)
  select (e ->> 'unit_id')::uuid, p_plan_id, (e ->> 'x')::int, (e ->> 'y')::int, (e ->> 'w')::int, (e ->> 'h')::int
  from jsonb_array_elements(p_placements) e
  on conflict (unit_id) do update
    set floor_plan_id = excluded.floor_plan_id,
        x = excluded.x, y = excluded.y, w = excluded.w, h = excluded.h;
end;
$$;

-- RLS
alter table public.floor_plans     enable row level security;
alter table public.unit_placements enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['floor_plans', 'unit_placements'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_owner())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner()) with check (public.is_owner())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_owner())', t || '_delete', t);
  end loop;
end;
$$;

create trigger floor_plans_audit after insert or update or delete on public.floor_plans
  for each row execute function public.audit_trigger();

revoke all on public.floor_plans, public.unit_placements from anon;
revoke execute on function public.save_floor_plan(uuid, text, int, int, jsonb) from anon, public;
revoke execute on function public.check_unit_placement() from anon, public;
grant execute on function public.save_floor_plan(uuid, text, int, int, jsonb) to authenticated;

-- เปิด Realtime: เมื่อข้อมูลเหล่านี้เปลี่ยน หน้าจอผังของทุกเครื่องจะอัปเดตทันที
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['units', 'contracts', 'invoices', 'payments', 'floor_plans', 'unit_placements'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 0003_users_roles.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ผู้ใช้หลายคน: Owner / Staff
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0001 และ 0002 แล้ว (รันครั้งเดียว)
--
-- Owner : ทำได้ทุกอย่าง รวมถึงเพิ่ม/ปิดบัญชีผู้ใช้ ตั้งค่า สาขา ผังสถานที่ และรายงาน
-- Staff : จัดการผู้เช่า สัญญา ใบแจ้งหนี้ รับชำระ และสถานะห้องได้ทุกสาขา
--         แต่สร้าง/ลบสาขา ห้อง ผังสถานที่ แก้การตั้งค่า และดูประวัติการแก้ไขไม่ได้
--         (หน้ารายได้รวมและรายงานถูกซ่อนจาก Staff ที่ฝั่งแอป)
-- บัญชีใหม่สร้างโดย Owner ผ่านแอปเท่านั้น ไม่มีการสมัครเอง
-- =====================================================================

alter table public.app_users drop constraint if exists app_users_role_check;
alter table public.app_users add constraint app_users_role_check check (role in ('owner', 'staff'));
alter table public.app_users alter column role set default 'staff';
alter table public.app_users add column if not exists email text;
alter table public.app_users add column if not exists is_active boolean not null default true;

update public.app_users a set email = u.email from auth.users u where u.id = a.user_id and a.email is null;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_users
    where user_id = auth.uid() and role = 'owner' and is_active
  );
$$;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_users
    where user_id = auth.uid() and is_active
  );
$$;

-- ฟังก์ชันงานธุรกิจทั้งหมดเรียก assert_owner() ไว้ตั้งแต่ 0001
-- ตอนนี้เปลี่ยนให้ผ่านสำหรับผู้ใช้ที่ยังใช้งานอยู่ทุกคน ส่วนงานที่เป็นของ Owner เท่านั้น
-- (สร้างสาขา เพิ่มห้อง บันทึกผัง) ถูกกันด้วย RLS ด้านล่าง เพราะทุกฟังก์ชันเป็น security invoker
create or replace function public.assert_owner()
returns void
language plpgsql
stable
as $$
begin
  if not public.is_member() then
    raise exception 'ไม่มีสิทธิ์ดำเนินการ' using errcode = '42501';
  end if;
end;
$$;

-- กันไม่ให้ระบบเหลือ Owner ที่ใช้งานได้น้อยกว่า 1 คน
create or replace function public.keep_one_owner()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.app_users where role = 'owner' and is_active) then
    raise exception 'ต้องมี Owner ที่ใช้งานได้อย่างน้อย 1 คน';
  end if;
  return null;
end;
$$;

drop trigger if exists app_users_keep_owner on public.app_users;
create constraint trigger app_users_keep_owner
  after update or delete on public.app_users
  deferrable initially deferred
  for each row execute function public.keep_one_owner();

create trigger app_users_audit after insert or update or delete on public.app_users
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- RLS: ลบ policy เดิมทั้งหมดแล้วกำหนดใหม่ตามบทบาท
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end;
$$;

-- app_users: ทุกคนเห็นบัญชีตัวเอง Owner เห็นทุกบัญชี (การแก้ไขทำผ่านเซิร์ฟเวอร์ด้วย secret key เท่านั้น)
create policy app_users_select on public.app_users for select to authenticated
  using (user_id = auth.uid() or public.is_owner());

do $$
declare
  t text;
begin
  -- อ่านได้ทุกคน แก้ได้เฉพาะ Owner
  foreach t in array array['settings', 'unit_types'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_select', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner()) with check (public.is_owner())', t || '_update', t);
  end loop;

  -- อ่านได้ทุกคน เพิ่ม/แก้/ลบได้เฉพาะ Owner
  foreach t in array array['branches', 'floor_plans', 'unit_placements'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner()) with check (public.is_owner())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_owner())', t || '_delete', t);
  end loop;

  -- ห้อง: ทุกคนแก้สถานะ/หมายเหตุได้ เพิ่มและลบห้องได้เฉพาะ Owner
  execute 'create policy units_select on public.units for select to authenticated using (public.is_member())';
  execute 'create policy units_update on public.units for update to authenticated using (public.is_member()) with check (public.is_member())';
  execute 'create policy units_insert on public.units for insert to authenticated with check (public.is_owner())';
  execute 'create policy units_delete on public.units for delete to authenticated using (public.is_owner())';

  -- ผู้เช่า: ทุกคนเพิ่ม/แก้ได้ ลบได้เฉพาะ Owner
  execute 'create policy tenants_select on public.tenants for select to authenticated using (public.is_member())';
  execute 'create policy tenants_insert on public.tenants for insert to authenticated with check (public.is_member())';
  execute 'create policy tenants_update on public.tenants for update to authenticated using (public.is_member()) with check (public.is_member())';
  execute 'create policy tenants_delete on public.tenants for delete to authenticated using (public.is_owner())';

  -- งานประจำวัน: ทุกคนอ่าน เพิ่ม แก้ได้ ห้ามลบ
  foreach t in array array['doc_counters', 'contracts', 'invoices', 'payments'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member()) with check (public.is_member())', t || '_update', t);
  end loop;

  -- บันทึกแล้วห้ามแก้ไขหรือลบ
  foreach t in array array['contract_renewals', 'deposit_transactions', 'invoice_items'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member())', t || '_insert', t);
  end loop;
end;
$$;

create policy audit_logs_select on public.audit_logs for select to authenticated using (public.is_owner());

-- สลิป
drop policy if exists slips_select on storage.objects;
drop policy if exists slips_insert on storage.objects;
create policy slips_select on storage.objects for select to authenticated
  using (bucket_id = 'slips' and public.is_member());
create policy slips_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'slips' and public.is_member());

revoke execute on function public.is_member() from anon, public;
grant execute on function public.is_member() to authenticated;
revoke execute on function public.keep_one_owner() from anon, public;

-- ---------------------------------------------------------------------
-- 0004_purge.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ลบถาวรพร้อมประวัติ (เฉพาะ Owner)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0001–0003 แล้ว (รันครั้งเดียว)
--
-- ลบผู้เช่าหรือสาขา พร้อมสัญญา ใบแจ้งหนี้ ใบเสร็จ เงินประกัน และประวัติการต่อสัญญาที่เกี่ยวข้อง
-- กู้คืนไม่ได้ (ยกเว้นข้อมูลที่ยังอยู่ในตาราง audit_logs) เลขเอกสารที่ถูกลบจะไม่ถูกนำกลับมาใช้
-- ตารางการเงินปกติห้ามลบผ่าน RLS ฟังก์ชันเหล่านี้จึงเป็น security definer และตรวจสิทธิ์ Owner เอง
-- =====================================================================

-- สรุปสิ่งที่จะถูกลบ ใช้แสดงให้ผู้ใช้ยืนยันก่อน
create or replace function public.purge_preview(p_kind text, p_id uuid)
returns table (contracts int, active_contracts int, invoices int, payments int, paid_total numeric, units int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_contracts uuid[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  if p_kind = 'tenant' then
    select coalesce(array_agg(id), '{}') into v_contracts from contracts where tenant_id = p_id;
    units := 0;
  elsif p_kind = 'branch' then
    select coalesce(array_agg(c.id), '{}') into v_contracts
    from contracts c join units u on u.id = c.unit_id where u.branch_id = p_id;
    select count(*) into units from units where branch_id = p_id;
  else
    raise exception 'ประเภทไม่ถูกต้อง';
  end if;

  contracts := cardinality(v_contracts);
  select count(*) into active_contracts from contracts c where c.id = any (v_contracts) and c.status = 'active';
  select count(*) into invoices from invoices i where i.contract_id = any (v_contracts);
  select count(*), coalesce(sum(p.amount) filter (where not p.is_void), 0)
    into payments, paid_total
  from payments p join invoices i on i.id = p.invoice_id
  where i.contract_id = any (v_contracts);

  return next;
end;
$$;

-- ลบข้อมูลการเงินทั้งหมดของสัญญาที่ระบุ คืนรายการ path ของสลิปเพื่อให้แอปลบไฟล์ต่อ
create or replace function public.purge_contracts_internal(p_contracts uuid[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slips text[];
begin
  select coalesce(array_agg(p.slip_path) filter (where p.slip_path is not null), '{}')
    into v_slips
  from payments p join invoices i on i.id = p.invoice_id
  where i.contract_id = any (p_contracts);

  delete from payments p using invoices i where p.invoice_id = i.id and i.contract_id = any (p_contracts);
  delete from invoices where contract_id = any (p_contracts);          -- invoice_items ถูกลบตาม (cascade)
  delete from deposit_transactions where contract_id = any (p_contracts);
  delete from contracts where id = any (p_contracts);                 -- contract_renewals ถูกลบตาม (cascade)

  return v_slips;
end;
$$;

create or replace function public.purge_tenant(p_tenant_id uuid, p_confirm_name text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_contracts uuid[];
  v_slips text[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  select full_name into v_name from tenants where id = p_tenant_id for update;
  if not found then
    raise exception 'ไม่พบผู้เช่า';
  end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(v_name) then
    raise exception 'ชื่อที่พิมพ์ยืนยันไม่ตรงกัน';
  end if;

  select coalesce(array_agg(id), '{}') into v_contracts from contracts where tenant_id = p_tenant_id;
  v_slips := public.purge_contracts_internal(v_contracts);
  delete from tenants where id = p_tenant_id;
  return v_slips;
end;
$$;

create or replace function public.purge_branch(p_branch_id uuid, p_confirm_name text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_contracts uuid[];
  v_slips text[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  select name into v_name from branches where id = p_branch_id for update;
  if not found then
    raise exception 'ไม่พบสาขา';
  end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(v_name) then
    raise exception 'ชื่อที่พิมพ์ยืนยันไม่ตรงกัน';
  end if;

  select coalesce(array_agg(c.id), '{}') into v_contracts
  from contracts c join units u on u.id = c.unit_id where u.branch_id = p_branch_id;
  v_slips := public.purge_contracts_internal(v_contracts);

  delete from floor_plans where branch_id = p_branch_id;   -- unit_placements ถูกลบตาม (cascade)
  delete from units where branch_id = p_branch_id;
  delete from branches where id = p_branch_id;
  -- ผู้เช่ายังอยู่ในระบบ (อาจเช่าสาขาอื่นอยู่) ลบแยกได้ที่หน้าผู้เช่า
  return v_slips;
end;
$$;

revoke execute on function public.purge_preview(text, uuid) from anon, public;
revoke execute on function public.purge_contracts_internal(uuid[]) from anon, public, authenticated;
revoke execute on function public.purge_tenant(uuid, text) from anon, public;
revoke execute on function public.purge_branch(uuid, text) from anon, public;
grant execute on function public.purge_preview(text, uuid) to authenticated;
grant execute on function public.purge_tenant(uuid, text) to authenticated;
grant execute on function public.purge_branch(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 0005_fix_auth_triggers.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — แก้การลบ/สร้างบัญชีผู้ใช้ผ่านหน้า "ผู้ใช้งาน" ไม่สำเร็จ ("Unexpected failure")
-- วิธีใช้: รันใน Supabase > SQL Editor (รันครั้งเดียว)
--
-- สาเหตุ: เมื่อลบบัญชี Supabase Auth ทำงานด้วย role supabase_auth_admin
-- trigger ที่ตรวจว่า "ต้องมี Owner อย่างน้อย 1 คน" จึงรันด้วยสิทธิ์ของ role นั้น
-- ซึ่งอ่านตาราง app_users ไม่ได้ (RLS) เลยมองไม่เห็น Owner และปฏิเสธการลบทุกครั้ง
-- แก้โดยให้ฟังก์ชันที่ถูกเรียกจาก trigger รันด้วยสิทธิ์ของเจ้าของตาราง (security definer)
-- =====================================================================

create or replace function public.keep_one_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.app_users where role = 'owner' and is_active) then
    raise exception 'ต้องมี Owner ที่ใช้งานได้อย่างน้อย 1 คน';
  end if;
  return null;
end;
$$;

-- updated_at trigger ไม่ต้องอ่านตารางอื่น แต่กำหนด search_path ให้ปลอดภัยเมื่อรันจาก role อื่น
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.keep_one_owner() from anon, public, authenticated;

-- ---------------------------------------------------------------------
-- 0006_contract_template.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — แม่แบบสัญญาเช่า (แก้ถ้อยคำได้เอง) + ข้อมูลที่ใช้ในสัญญา
-- วิธีใช้: รันใน Supabase > SQL Editor (รันครั้งเดียว)
-- =====================================================================

-- ค่ากลางที่ใช้ในสัญญา (ทุกสาขา)
alter table public.settings
  add column if not exists lessor_name                text,
  add column if not exists bank_account               text,
  add column if not exists rent_due_day               int not null default 5
    check (rent_due_day between 1 and 31),
  add column if not exists late_fee_per_day           numeric(12,2) not null default 100
    check (late_fee_per_day >= 0),
  add column if not exists reclaim_day                int not null default 30
    check (reclaim_day between 1 and 31),
  add column if not exists overstay_fee_per_day       numeric(12,2) not null default 300
    check (overstay_fee_per_day >= 0),
  -- null = ใช้แม่แบบตั้งต้นของระบบ
  add column if not exists contract_template_storage  text,
  add column if not exists contract_template_parking  text;

-- ค่าเฉพาะสาขา: เว้นว่าง (null) = ใช้ค่ากลางจากตั้งค่า
alter table public.branches
  add column if not exists lessor_name          text,
  add column if not exists bank_account         text,
  add column if not exists rent_due_day         int check (rent_due_day between 1 and 31),
  add column if not exists late_fee_per_day     numeric(12,2) check (late_fee_per_day >= 0),
  add column if not exists reclaim_day          int check (reclaim_day between 1 and 31),
  add column if not exists overstay_fee_per_day numeric(12,2) check (overstay_fee_per_day >= 0);

-- สิ่งของที่เก็บ (ห้องเก็บของ) หรือทะเบียนรถ (ที่จอดรถ)
alter table public.contracts
  add column if not exists purpose text;

-- ให้ Supabase API เห็นคอลัมน์ใหม่ทันที
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0007_remove_amount_words.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — เอายอดเงินตัวอักษร เช่น (หนึ่งพันหกร้อยบาทถ้วน) ออกจากแม่แบบสัญญาที่บันทึกไว้
-- วิธีใช้: รันใน Supabase > SQL Editor (รันครั้งเดียว รันซ้ำได้ไม่มีผลเสีย)
-- ถ้ายังไม่เคยกดบันทึกแม่แบบ ไม่ต้องรันไฟล์นี้ก็ได้
-- =====================================================================
update public.settings
set contract_template_storage = regexp_replace(
      contract_template_storage,
      '\s*\(\{(ค่าเช่า|ค่าเช่าต่องวด|เงินประกัน|ค่าเช่าล่วงหน้า|ชำระแรกเข้ารวม)ตัวอักษร\}\)', '', 'g'),
    contract_template_parking = regexp_replace(
      contract_template_parking,
      '\s*\(\{(ค่าเช่า|ค่าเช่าต่องวด|เงินประกัน|ค่าเช่าล่วงหน้า|ชำระแรกเข้ารวม)ตัวอักษร\}\)', '', 'g')
where id = 1;

-- ---------------------------------------------------------------------
-- 0008_bill_tax_options.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- 0008 เลือกภาษีได้ทีละใบวางบิล: VAT 7% และ/หรือ หัก ณ ที่จ่าย 5%
--
-- ยอด total ของใบวางบิล = ยอดที่ลูกค้าต้องโอนจริง (หลังหัก ณ ที่จ่าย)
--   มูลค่าก่อนภาษี (subtotal) + VAT (vat_amount) − หัก ณ ที่จ่าย (wht_amount) = total
-- การรับชำระ ยอดค้าง และรายงานเดิมจึงทำงานต่อได้โดยไม่ต้องแก้
-- รันซ้ำได้
-- =====================================================================

alter table public.invoices
  add column if not exists wht_rate   numeric(5,2)  not null default 0,
  add column if not exists wht_amount numeric(12,2) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invoices_wht_check') then
    alter table public.invoices
      add constraint invoices_wht_check check (wht_rate >= 0 and wht_rate <= 15 and wht_amount >= 0);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- คำนวณยอดภาษีจากรายการในบิล (ใช้ทั้งตอนสร้างและตอนเปลี่ยนภาษี)
-- ---------------------------------------------------------------------
create or replace function public.apply_invoice_tax(
  p_invoice_id uuid,
  p_vat_rate numeric,
  p_vat_inclusive boolean,
  p_wht_rate numeric
)
returns void
language plpgsql
as $$
declare
  v_sum   numeric(12,2);
  v_sub   numeric(12,2);
  v_vat   numeric(12,2) := 0;
  v_wht   numeric(12,2) := 0;
  v_total numeric(12,2);
  v_paid  numeric(12,2);
begin
  perform public.assert_owner();

  select coalesce(sum(amount), 0) into v_sum from public.invoice_items where invoice_id = p_invoice_id;

  if coalesce(p_vat_rate, 0) = 0 then
    v_sub := v_sum;
  elsif p_vat_inclusive then
    v_vat := round(v_sum * p_vat_rate / (100 + p_vat_rate), 2);
    v_sub := v_sum - v_vat;
  else
    v_sub := v_sum;
    v_vat := round(v_sum * p_vat_rate / 100, 2);
  end if;

  if coalesce(p_wht_rate, 0) > 0 then
    v_wht := round(v_sub * p_wht_rate / 100, 2);
  end if;
  v_total := v_sub + v_vat - v_wht;

  select paid_amount into v_paid from public.invoices where id = p_invoice_id;
  if v_paid > v_total then
    raise exception 'ยอดชำระแล้ว (% บาท) มากกว่ายอดใบวางบิลใหม่ (% บาท)', v_paid, v_total;
  end if;

  update public.invoices
  set subtotal = v_sub,
      vat_rate = coalesce(p_vat_rate, 0),
      vat_inclusive = coalesce(p_vat_inclusive, true),
      vat_amount = v_vat,
      wht_rate = coalesce(p_wht_rate, 0),
      wht_amount = v_wht,
      total = v_total,
      status = case
                 when status = 'void' then 'void'
                 when v_total = 0 or paid_amount >= v_total then 'paid'
                 when paid_amount > 0 then 'partial'
                 else 'unpaid'
               end
  where id = p_invoice_id;
end;
$$;

-- ---------------------------------------------------------------------
-- สร้างใบวางบิล (เพิ่มตัวเลือกภาษี; ไม่ส่ง = ใช้แบบเดียวกับใบล่าสุดของสัญญานี้)
-- ---------------------------------------------------------------------
drop function if exists public.create_invoice(uuid, date, date, date, date, jsonb, text);

create or replace function public.create_invoice(
  p_contract_id uuid,
  p_period_start date,
  p_period_end date,
  p_issue_date date,
  p_due_date date,
  p_items jsonb,
  p_note text,
  p_vat boolean default null,
  p_vat_inclusive boolean default null,
  p_wht boolean default null
)
returns uuid
language plpgsql
as $$
declare
  c          public.contracts;
  s          public.settings;
  last_inv   public.invoices;
  v_id       uuid;
  v_sum      numeric(12,2) := 0;
  v_has_rent boolean := false;
  it         jsonb;
  v_qty      numeric;
  v_price    numeric;
  v_amount   numeric(12,2);
  v_type     text;
  v_order    int := 0;
  v_vat      boolean;
  v_incl     boolean;
  v_wht      boolean;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status = 'cancelled' then
    raise exception 'สัญญานี้ถูกยกเลิกแล้ว';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ต้องมีรายการอย่างน้อย 1 รายการ';
  end if;

  if (p_period_start is null) <> (p_period_end is null) then
    raise exception 'ต้องระบุรอบบิลทั้งวันเริ่มและวันสิ้นสุด';
  end if;
  if p_period_start is not null then
    if p_period_end < p_period_start then
      raise exception 'วันสิ้นสุดรอบบิลต้องไม่ก่อนวันเริ่ม';
    end if;
    if p_period_start < c.start_date or p_period_end > c.end_date then
      raise exception 'รอบบิลต้องอยู่ในช่วงสัญญา (% ถึง %)',
        to_char(c.start_date, 'DD/MM/YYYY'), to_char(c.end_date, 'DD/MM/YYYY');
    end if;
  end if;

  select * into s from public.settings where id = 1;

  -- ค่าเริ่มต้นของภาษี: ตามใบล่าสุดของสัญญานี้ (ลูกค้าบริษัทตั้งครั้งเดียวใช้ต่อได้) ถ้าไม่มี = ไม่มีภาษี
  select * into last_inv from public.invoices
  where contract_id = c.id and status <> 'void'
  order by created_at desc limit 1;
  v_vat  := coalesce(p_vat, coalesce(last_inv.vat_rate, 0) > 0);
  v_incl := coalesce(p_vat_inclusive, last_inv.vat_inclusive, s.vat_inclusive, true);
  v_wht  := coalesce(p_wht, coalesce(last_inv.wht_rate, 0) > 0);

  insert into public.invoices (
    invoice_no, contract_id, period_start, period_end, issue_date, due_date,
    subtotal, vat_rate, vat_inclusive, vat_amount, total, note
  ) values (
    public.next_doc_no('invoice'), c.id, p_period_start, p_period_end, p_issue_date, p_due_date,
    0, 0, v_incl, 0, 0, nullif(trim(p_note), '')
  ) returning id into v_id;

  for it in select value from jsonb_array_elements(p_items) loop
    v_type  := it ->> 'item_type';
    v_qty   := (it ->> 'quantity')::numeric;
    v_price := abs((it ->> 'unit_price')::numeric);
    if v_type not in ('rent', 'late_fee', 'other', 'discount') then
      raise exception 'ประเภทรายการไม่ถูกต้อง';
    end if;
    if v_qty is null or v_qty <= 0 then
      raise exception 'จำนวนต้องมากกว่า 0';
    end if;
    if v_price is null or v_price = 0 then
      raise exception 'ราคาต่อหน่วยต้องมากกว่า 0';
    end if;
    v_amount := round(v_qty * v_price, 2);
    if v_type = 'discount' then
      v_amount := -v_amount;
      v_price  := -v_price;
    end if;
    if v_type = 'rent' then
      v_has_rent := true;
    end if;
    v_order := v_order + 1;

    insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
    values (v_id, v_order, v_type, trim(it ->> 'description'), v_qty, v_price, v_amount);

    v_sum := v_sum + v_amount;
  end loop;

  if v_sum < 0 then
    raise exception 'ยอดรวมต้องไม่ติดลบ';
  end if;

  if v_has_rent and p_period_start is null then
    raise exception 'รายการค่าเช่าต้องระบุรอบบิล';
  end if;

  -- กันออกบิลค่าเช่าซ้อนรอบเดิม
  if v_has_rent and exists (
    select 1
    from public.invoices i
    where i.contract_id = c.id
      and i.id <> v_id
      and i.status <> 'void'
      and i.period_start is not null
      and i.period_start <= p_period_end
      and i.period_end >= p_period_start
      and exists (select 1 from public.invoice_items x where x.invoice_id = i.id and x.item_type = 'rent')
  ) then
    raise exception 'มีใบวางบิลค่าเช่าที่ครอบคลุมช่วง % ถึง % อยู่แล้ว',
      to_char(p_period_start, 'DD/MM/YYYY'), to_char(p_period_end, 'DD/MM/YYYY');
  end if;

  perform public.apply_invoice_tax(
    v_id,
    case when v_vat then coalesce(nullif(s.vat_rate, 0), 7) else 0 end,
    v_incl,
    case when v_wht then 5 else 0 end
  );

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- เปลี่ยนภาษีของใบวางบิลก่อนพิมพ์/ส่ง (ทำได้เมื่อยังไม่มีการรับชำระ)
-- ---------------------------------------------------------------------
create or replace function public.set_invoice_tax(
  p_invoice_id uuid,
  p_vat boolean,
  p_vat_inclusive boolean,
  p_wht boolean
)
returns void
language plpgsql
as $$
declare
  inv public.invoices;
  s   public.settings;
begin
  perform public.assert_owner();

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'ไม่พบใบวางบิล';
  end if;
  if inv.status = 'void' then
    raise exception 'ใบวางบิลนี้ถูกยกเลิกแล้ว';
  end if;
  if exists (select 1 from public.payments where invoice_id = inv.id and not is_void) then
    raise exception 'มีการรับชำระแล้ว เปลี่ยนภาษีไม่ได้ ต้องยกเลิกใบเสร็จก่อน';
  end if;

  select * into s from public.settings where id = 1;
  perform public.apply_invoice_tax(
    inv.id,
    case when p_vat then coalesce(nullif(s.vat_rate, 0), 7) else 0 end,
    coalesce(p_vat_inclusive, true),
    case when p_wht then 5 else 0 end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- ข้อความแจ้งเตือนเดิม: เปลี่ยนคำว่า "ใบแจ้งหนี้" เป็น "ใบวางบิล"
-- ---------------------------------------------------------------------
create or replace function public.recompute_invoice_paid()
returns trigger
language plpgsql
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_paid  numeric(12,2);
  v_total numeric(12,2);
  v_status text;
begin
  select total, status into v_total, v_status
  from public.invoices where id = v_invoice_id for update;

  select coalesce(sum(amount), 0) into v_paid
  from public.payments where invoice_id = v_invoice_id and not is_void;

  if v_paid > v_total then
    raise exception 'ยอดรับชำระรวม (% บาท) เกินยอดใบวางบิล (% บาท)', v_paid, v_total;
  end if;

  if v_status = 'void' and v_paid > 0 then
    raise exception 'ใบวางบิลนี้ถูกยกเลิกแล้ว ไม่สามารถรับชำระได้';
  end if;

  update public.invoices
  set paid_amount = v_paid,
      status = case
                 when status = 'void' then 'void'
                 when v_paid = 0 then 'unpaid'
                 when v_paid < total then 'partial'
                 else 'paid'
               end
  where id = v_invoice_id;

  return null;
end;
$$;

create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql
as $$
declare
  inv public.invoices;
begin
  perform public.assert_owner();

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'ไม่พบใบวางบิล';
  end if;
  if inv.status = 'void' then
    raise exception 'ใบวางบิลนี้ถูกยกเลิกไปแล้ว';
  end if;
  if exists (select 1 from public.payments where invoice_id = inv.id and not is_void) then
    raise exception 'มีการรับชำระแล้ว ต้องยกเลิกใบเสร็จทั้งหมดก่อน';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'กรุณาระบุเหตุผลการยกเลิก';
  end if;

  update public.invoices
  set status = 'void', void_reason = trim(p_reason), voided_at = now()
  where id = inv.id;
end;
$$;

create or replace function public.record_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_paid_on date,
  p_method text,
  p_reference text,
  p_slip_path text,
  p_note text
)
returns uuid
language plpgsql
as $$
declare
  inv  public.invoices;
  v_id uuid;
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
    raise exception 'ใบวางบิลนี้ชำระครบแล้ว';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'ยอดชำระต้องมากกว่า 0';
  end if;
  if p_amount > inv.total - inv.paid_amount then
    raise exception 'ยอดชำระเกินยอดค้าง (% บาท)', inv.total - inv.paid_amount;
  end if;

  insert into public.payments (receipt_no, invoice_id, paid_on, amount, method, reference, slip_path, note)
  values (
    public.next_doc_no('receipt'), inv.id, p_paid_on, p_amount, p_method,
    nullif(trim(p_reference), ''), nullif(trim(p_slip_path), ''), nullif(trim(p_note), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- view ใบวางบิล: สร้างใหม่ให้มีคอลัมน์หัก ณ ที่จ่าย
-- ---------------------------------------------------------------------
drop view if exists public.v_invoices;
create view public.v_invoices
with (security_invoker = true)
as
select
  i.*,
  i.total - i.paid_amount as outstanding,
  (i.status in ('unpaid', 'partial') and i.due_date < public.today_th()) as is_overdue,
  greatest(public.today_th() - i.due_date, 0) as days_overdue,
  c.contract_no,
  c.unit_id,
  u.code as unit_code,
  u.branch_id,
  b.name as branch_name,
  c.tenant_id,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone
from public.invoices i
join public.contracts c on c.id = i.contract_id
join public.units u on u.id = c.unit_id
join public.branches b on b.id = u.branch_id
join public.tenants tn on tn.id = c.tenant_id;

revoke all on public.v_invoices from anon;
grant select on public.v_invoices to authenticated;

revoke execute on function public.apply_invoice_tax(uuid, numeric, boolean, numeric) from anon, public;
grant execute on function public.apply_invoice_tax(uuid, numeric, boolean, numeric) to authenticated;
revoke execute on function public.create_invoice(uuid, date, date, date, date, jsonb, text, boolean, boolean, boolean) from anon, public;
revoke execute on function public.set_invoice_tax(uuid, boolean, boolean, boolean) from anon, public;
grant execute on function public.create_invoice(uuid, date, date, date, date, jsonb, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.set_invoice_tax(uuid, boolean, boolean, boolean) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0009_doc_watermark.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ลายน้ำรูปภาพบนเอกสาร (สัญญาเช่า ใบวางบิล ใบเสร็จ)
-- วิธีใช้: รันใน Supabase > SQL Editor (รันครั้งเดียว)
--
-- เก็บรูปเป็น data URL ในตารางแยก 1 แถว (ไม่ใส่ใน settings เพราะ settings ถูกโหลดเกือบทุกหน้า)
-- อ่านได้ทุกคนที่ใช้งานระบบ (ต้องใช้ตอนพิมพ์เอกสาร) แก้ได้เฉพาะ Owner
-- =====================================================================

create table if not exists public.doc_watermark (
  id         int primary key default 1 check (id = 1),
  image      text,
  enabled    boolean  not null default true,
  opacity    smallint not null default 8  check (opacity between 2 and 30),   -- ความเข้ม %
  size       smallint not null default 60 check (size between 20 and 90),     -- ความกว้าง % ของหน้ากระดาษ
  updated_at timestamptz not null default now(),
  constraint doc_watermark_image_check check (
    image is null
    or (length(image) <= 2500000 and image ~ '^data:image/(png|jpeg|webp|svg\+xml);base64,')
  )
);

insert into public.doc_watermark (id) values (1) on conflict (id) do nothing;

alter table public.doc_watermark enable row level security;

drop policy if exists doc_watermark_select on public.doc_watermark;
drop policy if exists doc_watermark_update on public.doc_watermark;
create policy doc_watermark_select on public.doc_watermark for select to authenticated using (public.is_member());
create policy doc_watermark_update on public.doc_watermark for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

revoke all on public.doc_watermark from anon, public;
grant select, update on public.doc_watermark to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0010_floor_plan_shapes.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ผังสถานที่: รูปทรงห้อง (สี่เหลี่ยม/วงกลม), สัญลักษณ์บนผัง และสร้างห้องใหม่จากผังได้เลย
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0002_floor_plans.sql แล้ว (รันครั้งเดียว)
-- ผังเดิมที่จัดไว้ยังอยู่ครบ (ห้องเดิมเป็นสี่เหลี่ยมทั้งหมด)
-- =====================================================================

-- รูปทรงของห้องบนผัง
alter table public.unit_placements
  add column if not exists shape text not null default 'rect';
alter table public.unit_placements drop constraint if exists unit_placements_shape_check;
alter table public.unit_placements
  add constraint unit_placements_shape_check check (shape in ('rect', 'circle'));

-- สัญลักษณ์ที่ไม่ใช่ห้องเช่า เช่น ทางเข้า ลิฟต์ บันได เสา ป้ายโซน
create table if not exists public.plan_objects (
  id            uuid primary key default gen_random_uuid(),
  floor_plan_id uuid not null references public.floor_plans (id) on delete cascade,
  label         text not null default '' check (length(label) <= 40),
  shape         text not null default 'rect' check (shape in ('rect', 'circle')),
  color         text not null default 'gray'
                check (color in ('gray', 'yellow', 'black', 'blue', 'green', 'red', 'orange', 'none')),
  x             int not null check (x >= 0),
  y             int not null check (y >= 0),
  w             int not null check (w between 1 and 300),
  h             int not null check (h between 1 and 300)
);
create index if not exists plan_objects_plan_idx on public.plan_objects (floor_plan_id);

alter table public.plan_objects enable row level security;
drop policy if exists plan_objects_select on public.plan_objects;
drop policy if exists plan_objects_write on public.plan_objects;
-- ทุกคนในระบบดูผังได้ (หน้า "ห้องและที่จอด") แก้ได้เฉพาะ Owner
create policy plan_objects_select on public.plan_objects for select to authenticated using (public.is_member());
create policy plan_objects_write on public.plan_objects for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
revoke all on public.plan_objects from anon, public;
grant select, insert, update, delete on public.plan_objects to authenticated;

-- บันทึกผังทั้งแผ่นในครั้งเดียว
-- p_placements = [{"unit_id","x","y","w","h","shape"}]       ตำแหน่งห้องบนผังนี้ (ห้องที่ไม่อยู่ในรายการจะถูกนำออกจากผัง)
-- p_objects    = [{"id","label","shape","color","x","y","w","h"}] สัญลักษณ์ทั้งหมดของผังนี้
-- p_new_units  = [{"id","code","unit_type_code"}]            ห้องใหม่ที่วาดบนผัง (id สร้างจากหน้าจอ)
-- p_renames    = [{"id","code"}]                             เปลี่ยนชื่อ (รหัส) ห้องเดิม
create or replace function public.save_floor_plan_v2(
  p_plan_id uuid,
  p_name text,
  p_cols int,
  p_rows int,
  p_placements jsonb,
  p_objects jsonb,
  p_new_units jsonb,
  p_renames jsonb
)
returns void
language plpgsql
as $$
declare
  v_branch uuid;
  v_ids uuid[];
  e jsonb;
  v_code text;
begin
  perform public.assert_owner();

  select branch_id into v_branch from public.floor_plans where id = p_plan_id for update;
  if v_branch is null then
    raise exception 'ไม่พบผัง';
  end if;

  if jsonb_typeof(p_placements) <> 'array' or jsonb_typeof(p_objects) <> 'array'
     or jsonb_typeof(p_new_units) <> 'array' or jsonb_typeof(p_renames) <> 'array' then
    raise exception 'ข้อมูลผังไม่ถูกต้อง';
  end if;

  -- เปลี่ยนชื่อห้องเดิม (เฉพาะห้องของสาขานี้)
  for e in select * from jsonb_array_elements(p_renames) loop
    v_code := upper(trim(e ->> 'code'));
    if v_code is null or length(v_code) not between 1 and 20 then
      raise exception 'ชื่อห้องต้องมี 1–20 ตัวอักษร';
    end if;
    update public.units set code = v_code
    where id = (e ->> 'id')::uuid and branch_id = v_branch and code is distinct from v_code;
  end loop;

  -- สร้างห้องใหม่ที่วาดบนผัง
  for e in select * from jsonb_array_elements(p_new_units) loop
    v_code := upper(trim(e ->> 'code'));
    if v_code is null or length(v_code) not between 1 and 20 then
      raise exception 'ชื่อห้องต้องมี 1–20 ตัวอักษร';
    end if;
    if not exists (select 1 from public.unit_types where code = e ->> 'unit_type_code') then
      raise exception 'ไม่พบประเภทห้อง %', e ->> 'unit_type_code';
    end if;
    insert into public.units (id, branch_id, unit_type_code, code)
    values ((e ->> 'id')::uuid, v_branch, e ->> 'unit_type_code', v_code);
  end loop;

  select coalesce(array_agg((x ->> 'unit_id')::uuid), '{}')
    into v_ids
  from jsonb_array_elements(p_placements) x;

  if cardinality(v_ids) <> (select count(distinct u) from unnest(v_ids) u) then
    raise exception 'มีห้องซ้ำกันในผัง';
  end if;

  -- ห้องวางทับกันไม่ได้ (สัญลักษณ์วางทับได้)
  if exists (
    select 1
    from jsonb_array_elements(p_placements) a
    cross join jsonb_array_elements(p_placements) b
    where (a ->> 'unit_id') < (b ->> 'unit_id')
      and (a ->> 'x')::int < (b ->> 'x')::int + (b ->> 'w')::int
      and (b ->> 'x')::int < (a ->> 'x')::int + (a ->> 'w')::int
      and (a ->> 'y')::int < (b ->> 'y')::int + (b ->> 'h')::int
      and (b ->> 'y')::int < (a ->> 'y')::int + (a ->> 'h')::int
  ) then
    raise exception 'มีห้องวางทับกันอยู่ กรุณาจัดให้ไม่ซ้อนกันก่อนบันทึก';
  end if;

  update public.floor_plans
  set name = trim(p_name), cols = p_cols, rows = p_rows
  where id = p_plan_id;

  delete from public.unit_placements
  where floor_plan_id = p_plan_id and not (unit_id = any (v_ids));

  insert into public.unit_placements (unit_id, floor_plan_id, x, y, w, h, shape)
  select (x ->> 'unit_id')::uuid, p_plan_id, (x ->> 'x')::int, (x ->> 'y')::int, (x ->> 'w')::int, (x ->> 'h')::int,
         coalesce(x ->> 'shape', 'rect')
  from jsonb_array_elements(p_placements) x
  on conflict (unit_id) do update
    set floor_plan_id = excluded.floor_plan_id,
        x = excluded.x, y = excluded.y, w = excluded.w, h = excluded.h, shape = excluded.shape;

  -- สัญลักษณ์: แทนที่ทั้งหมดของผังนี้
  delete from public.plan_objects where floor_plan_id = p_plan_id;
  insert into public.plan_objects (id, floor_plan_id, label, shape, color, x, y, w, h)
  select (o ->> 'id')::uuid, p_plan_id, coalesce(trim(o ->> 'label'), ''), coalesce(o ->> 'shape', 'rect'),
         coalesce(o ->> 'color', 'gray'), (o ->> 'x')::int, (o ->> 'y')::int, (o ->> 'w')::int, (o ->> 'h')::int
  from jsonb_array_elements(p_objects) o;
  if exists (
    select 1 from public.plan_objects
    where floor_plan_id = p_plan_id and (x + w > p_cols or y + h > p_rows)
  ) then
    raise exception 'มีสัญลักษณ์เกินขอบผัง';
  end if;
end;
$$;

revoke execute on function public.save_floor_plan_v2(uuid, text, int, int, jsonb, jsonb, jsonb, jsonb) from anon, public;
grant execute on function public.save_floor_plan_v2(uuid, text, int, int, jsonb, jsonb, jsonb, jsonb) to authenticated;

-- ผังเรียลไทม์อัปเดตเมื่อสัญลักษณ์เปลี่ยน
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plan_objects'
  ) then
    alter publication supabase_realtime add table public.plan_objects;
  end if;
end;
$$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0011_plan_colors.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ผังสถานที่: สีของแต่ละห้องบนผัง + สีเพิ่มเติม + เปลี่ยนประเภทห้องจากผัง
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0010_floor_plan_shapes.sql แล้ว (รันครั้งเดียว)
-- =====================================================================

-- สีที่ใช้ได้บนผัง
alter table public.plan_objects drop constraint if exists plan_objects_color_check;
alter table public.plan_objects add constraint plan_objects_color_check check (
  color in ('yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'teal', 'green', 'gray', 'black', 'white', 'none')
);

-- สีของห้องบนผัง (ว่าง = ใช้สีตั้งต้นตามประเภทห้อง)
alter table public.unit_placements add column if not exists color text;
alter table public.unit_placements drop constraint if exists unit_placements_color_check;
alter table public.unit_placements add constraint unit_placements_color_check check (
  color is null or color in ('yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'teal', 'green', 'gray', 'black', 'white')
);

-- บันทึกผังทั้งแผ่น (แทนที่ฉบับ 0010)
-- p_placements = [{"unit_id","x","y","w","h","shape","color"}]
-- p_objects    = [{"id","label","shape","color","x","y","w","h"}]
-- p_new_units  = [{"id","code","unit_type_code"}]
-- p_renames    = [{"id","code","unit_type_code"}]   เปลี่ยนชื่อ/ประเภทห้องเดิม
create or replace function public.save_floor_plan_v2(
  p_plan_id uuid,
  p_name text,
  p_cols int,
  p_rows int,
  p_placements jsonb,
  p_objects jsonb,
  p_new_units jsonb,
  p_renames jsonb
)
returns void
language plpgsql
as $$
declare
  v_branch uuid;
  v_ids uuid[];
  e jsonb;
  v_code text;
  v_type text;
  v_unit public.units;
begin
  perform public.assert_owner();

  select branch_id into v_branch from public.floor_plans where id = p_plan_id for update;
  if v_branch is null then
    raise exception 'ไม่พบผัง';
  end if;

  if jsonb_typeof(p_placements) <> 'array' or jsonb_typeof(p_objects) <> 'array'
     or jsonb_typeof(p_new_units) <> 'array' or jsonb_typeof(p_renames) <> 'array' then
    raise exception 'ข้อมูลผังไม่ถูกต้อง';
  end if;

  -- เปลี่ยนชื่อ / ประเภทห้องเดิม (เฉพาะห้องของสาขานี้)
  for e in select * from jsonb_array_elements(p_renames) loop
    select * into v_unit from public.units where id = (e ->> 'id')::uuid and branch_id = v_branch;
    if v_unit.id is null then
      continue;
    end if;
    v_code := upper(trim(coalesce(e ->> 'code', v_unit.code)));
    v_type := coalesce(e ->> 'unit_type_code', v_unit.unit_type_code);
    if length(v_code) not between 1 and 20 then
      raise exception 'ชื่อห้องต้องมี 1–20 ตัวอักษร';
    end if;
    if v_type <> v_unit.unit_type_code then
      if not exists (select 1 from public.unit_types where code = v_type) then
        raise exception 'ไม่พบประเภทห้อง %', v_type;
      end if;
      if exists (select 1 from public.contracts where unit_id = v_unit.id and status = 'active') then
        raise exception 'ห้อง % มีผู้เช่าอยู่ เปลี่ยนประเภทไม่ได้', v_unit.code;
      end if;
    end if;
    update public.units set code = v_code, unit_type_code = v_type
    where id = v_unit.id and (code is distinct from v_code or unit_type_code is distinct from v_type);
  end loop;

  -- สร้างห้องใหม่ที่วาดบนผัง
  for e in select * from jsonb_array_elements(p_new_units) loop
    v_code := upper(trim(e ->> 'code'));
    if v_code is null or length(v_code) not between 1 and 20 then
      raise exception 'ชื่อห้องต้องมี 1–20 ตัวอักษร';
    end if;
    if not exists (select 1 from public.unit_types where code = e ->> 'unit_type_code') then
      raise exception 'ไม่พบประเภทห้อง %', e ->> 'unit_type_code';
    end if;
    insert into public.units (id, branch_id, unit_type_code, code)
    values ((e ->> 'id')::uuid, v_branch, e ->> 'unit_type_code', v_code);
  end loop;

  select coalesce(array_agg((x ->> 'unit_id')::uuid), '{}')
    into v_ids
  from jsonb_array_elements(p_placements) x;

  if cardinality(v_ids) <> (select count(distinct u) from unnest(v_ids) u) then
    raise exception 'มีห้องซ้ำกันในผัง';
  end if;

  -- ห้องเช่าวางทับกันไม่ได้ (รูปที่ไม่ใช่ห้องเช่าวางทับได้)
  if exists (
    select 1
    from jsonb_array_elements(p_placements) a
    cross join jsonb_array_elements(p_placements) b
    where (a ->> 'unit_id') < (b ->> 'unit_id')
      and (a ->> 'x')::int < (b ->> 'x')::int + (b ->> 'w')::int
      and (b ->> 'x')::int < (a ->> 'x')::int + (a ->> 'w')::int
      and (a ->> 'y')::int < (b ->> 'y')::int + (b ->> 'h')::int
      and (b ->> 'y')::int < (a ->> 'y')::int + (a ->> 'h')::int
  ) then
    raise exception 'มีห้องวางทับกันอยู่ กรุณาจัดให้ไม่ซ้อนกันก่อนบันทึก';
  end if;

  update public.floor_plans
  set name = trim(p_name), cols = p_cols, rows = p_rows
  where id = p_plan_id;

  delete from public.unit_placements
  where floor_plan_id = p_plan_id and not (unit_id = any (v_ids));

  insert into public.unit_placements (unit_id, floor_plan_id, x, y, w, h, shape, color)
  select (x ->> 'unit_id')::uuid, p_plan_id, (x ->> 'x')::int, (x ->> 'y')::int, (x ->> 'w')::int, (x ->> 'h')::int,
         coalesce(x ->> 'shape', 'rect'), nullif(x ->> 'color', '')
  from jsonb_array_elements(p_placements) x
  on conflict (unit_id) do update
    set floor_plan_id = excluded.floor_plan_id,
        x = excluded.x, y = excluded.y, w = excluded.w, h = excluded.h,
        shape = excluded.shape, color = excluded.color;

  delete from public.plan_objects where floor_plan_id = p_plan_id;
  insert into public.plan_objects (id, floor_plan_id, label, shape, color, x, y, w, h)
  select (o ->> 'id')::uuid, p_plan_id, coalesce(trim(o ->> 'label'), ''), coalesce(o ->> 'shape', 'rect'),
         coalesce(o ->> 'color', 'gray'), (o ->> 'x')::int, (o ->> 'y')::int, (o ->> 'w')::int, (o ->> 'h')::int
  from jsonb_array_elements(p_objects) o;
  if exists (
    select 1 from public.plan_objects
    where floor_plan_id = p_plan_id and (x + w > p_cols or y + h > p_rows)
  ) then
    raise exception 'มีรูปเกินขอบผัง';
  end if;
end;
$$;

revoke execute on function public.save_floor_plan_v2(uuid, text, int, int, jsonb, jsonb, jsonb, jsonb) from anon, public;
grant execute on function public.save_floor_plan_v2(uuid, text, int, int, jsonb, jsonb, jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0012_branch_prices.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ราคาและขนาดห้องแยกตามสาขา (แต่ละสาขาตั้งราคาเองได้)
-- วิธีใช้: รันใน Supabase > SQL Editor (รันครั้งเดียว)
-- สาขาเดิมจะได้ราคาเท่าเดิม (คัดลอกจากราคาตั้งต้นเดิมให้อัตโนมัติ)
-- ลำดับราคาที่ใช้: ราคาเฉพาะห้อง → ราคาของสาขา → ราคาตั้งต้นของระบบ
-- =====================================================================

create table if not exists public.branch_unit_types (
  branch_id      uuid not null references public.branches (id) on delete cascade,
  unit_type_code text not null references public.unit_types (code) on delete cascade,
  monthly_price  numeric(12,2) not null check (monthly_price >= 0),
  size_label     text check (size_label is null or length(size_label) <= 60),
  primary key (branch_id, unit_type_code)
);

-- สาขาเดิม: ใช้ราคาและขนาดเดิม
insert into public.branch_unit_types (branch_id, unit_type_code, monthly_price, size_label)
select b.id, t.code, t.default_monthly_price, t.size_label
from public.branches b cross join public.unit_types t
on conflict do nothing;

-- สาขาใหม่: ใส่ราคาตั้งต้นให้ก่อน แล้วหน้าเว็บจะบันทึกราคาที่กรอกทับ
create or replace function public.branch_unit_types_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.branch_unit_types (branch_id, unit_type_code, monthly_price, size_label)
  select new.id, t.code, t.default_monthly_price, t.size_label from public.unit_types t
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists branches_unit_types_defaults on public.branches;
create trigger branches_unit_types_defaults after insert on public.branches
  for each row execute function public.branch_unit_types_defaults();
revoke execute on function public.branch_unit_types_defaults() from anon, public;

alter table public.branch_unit_types enable row level security;
drop policy if exists branch_unit_types_select on public.branch_unit_types;
drop policy if exists branch_unit_types_write on public.branch_unit_types;
create policy branch_unit_types_select on public.branch_unit_types for select to authenticated using (public.is_member());
create policy branch_unit_types_write on public.branch_unit_types for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
revoke all on public.branch_unit_types from anon, public;
grant select, insert, update, delete on public.branch_unit_types to authenticated;

-- ราคาที่ใช้จริงของห้อง: ราคาเฉพาะห้อง → ราคาของสาขา → ราคาตั้งต้น
create or replace view public.v_units
with (security_invoker = true)
as
select
  u.id,
  u.branch_id,
  b.name as branch_name,
  u.unit_type_code,
  t.name as unit_type_name,
  t.kind,
  t.sort_order as type_sort,
  u.code,
  u.monthly_price,
  coalesce(u.monthly_price, bt.monthly_price, t.default_monthly_price) as effective_price,
  u.is_maintenance,
  u.is_active,
  u.note,
  c.id as contract_id,
  c.contract_no,
  c.end_date as contract_end_date,
  c.monthly_rent as contract_rent,
  tn.id as tenant_id,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone,
  case
    when not u.is_active then 'inactive'
    when c.id is not null then 'occupied'
    when u.is_maintenance then 'maintenance'
    else 'available'
  end as status,
  (c.id is not null and c.end_date <= public.today_th() + (select expiring_soon_days from public.settings where id = 1))
    as is_expiring
from public.units u
join public.branches b on b.id = u.branch_id
join public.unit_types t on t.code = u.unit_type_code
left join public.branch_unit_types bt on bt.branch_id = u.branch_id and bt.unit_type_code = u.unit_type_code
left join public.contracts c on c.unit_id = u.id and c.status = 'active'
left join public.tenants tn on tn.id = c.tenant_id;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0013_watermark_position.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ตำแหน่งลายน้ำบนเอกสาร (เลื่อนได้เองในหน้าตั้งค่า)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0009_doc_watermark.sql แล้ว (รันครั้งเดียว)
-- pos_x / pos_y = ตำแหน่งจุดกึ่งกลางของรูป เป็น % ของความกว้าง/ความสูงหน้ากระดาษ (50, 50 = กลางหน้า)
-- =====================================================================

alter table public.doc_watermark add column if not exists pos_x smallint not null default 50;
alter table public.doc_watermark add column if not exists pos_y smallint not null default 50;
alter table public.doc_watermark drop constraint if exists doc_watermark_pos_check;
alter table public.doc_watermark add constraint doc_watermark_pos_check
  check (pos_x between 0 and 100 and pos_y between 0 and 100);

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0014_deposit_on_bill.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — เงินประกันอยู่ในใบวางบิลและใบเสร็จ
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0008 แล้ว (รันครั้งเดียว)
--
-- * รายการในบิลมีประเภทใหม่ 'deposit' (เงินประกัน) ไม่คิด VAT / หัก ณ ที่จ่าย
-- * เมื่อใบวางบิลที่มีเงินประกันชำระครบ ระบบบันทึก "รับเงินประกัน" ให้อัตโนมัติ
--   ถ้ายกเลิกใบเสร็จจนบิลไม่ครบ รายการรับเงินประกันนั้นจะถูกถอนออก
-- =====================================================================

alter table public.invoice_items drop constraint if exists invoice_items_item_type_check;
alter table public.invoice_items add constraint invoice_items_item_type_check
  check (item_type in ('rent', 'late_fee', 'other', 'discount', 'deposit'));

-- เงินประกันที่รับผ่านใบวางบิล (ผูกกับบิล เพื่อถอนออกได้เมื่อยกเลิกใบเสร็จ)
alter table public.deposit_transactions add column if not exists invoice_id uuid references public.invoices (id) on delete set null;
create unique index if not exists deposit_transactions_invoice_key on public.deposit_transactions (invoice_id) where invoice_id is not null;

-- ภาษีคิดจากรายการที่ไม่ใช่เงินประกัน · subtotal รวมเงินประกันด้วย (subtotal + VAT − หัก ณ ที่จ่าย = total)
create or replace function public.apply_invoice_tax(
  p_invoice_id uuid,
  p_vat_rate numeric,
  p_vat_inclusive boolean,
  p_wht_rate numeric
)
returns void
language plpgsql
as $$
declare
  v_sum   numeric(12,2);
  v_dep   numeric(12,2);
  v_sub   numeric(12,2);
  v_vat   numeric(12,2) := 0;
  v_wht   numeric(12,2) := 0;
  v_total numeric(12,2);
  v_paid  numeric(12,2);
begin
  perform public.assert_owner();

  select coalesce(sum(amount) filter (where item_type <> 'deposit'), 0),
         coalesce(sum(amount) filter (where item_type = 'deposit'), 0)
    into v_sum, v_dep
  from public.invoice_items where invoice_id = p_invoice_id;

  if coalesce(p_vat_rate, 0) = 0 then
    v_sub := v_sum;
  elsif p_vat_inclusive then
    v_vat := round(v_sum * p_vat_rate / (100 + p_vat_rate), 2);
    v_sub := v_sum - v_vat;
  else
    v_sub := v_sum;
    v_vat := round(v_sum * p_vat_rate / 100, 2);
  end if;

  if coalesce(p_wht_rate, 0) > 0 then
    v_wht := round(v_sub * p_wht_rate / 100, 2);
  end if;
  v_total := v_sub + v_vat - v_wht + v_dep;

  select paid_amount into v_paid from public.invoices where id = p_invoice_id;
  if v_paid > v_total then
    raise exception 'ยอดชำระแล้ว (% บาท) มากกว่ายอดใบวางบิลใหม่ (% บาท)', v_paid, v_total;
  end if;

  update public.invoices
  set subtotal = v_sub + v_dep,
      vat_rate = coalesce(p_vat_rate, 0),
      vat_inclusive = coalesce(p_vat_inclusive, true),
      vat_amount = v_vat,
      wht_rate = coalesce(p_wht_rate, 0),
      wht_amount = v_wht,
      total = v_total,
      status = case
                 when status = 'void' then 'void'
                 when v_total = 0 or paid_amount >= v_total then 'paid'
                 when paid_amount > 0 then 'partial'
                 else 'unpaid'
               end
  where id = p_invoice_id;
end;
$$;

-- สร้างใบวางบิล: รับรายการประเภทเงินประกันได้
create or replace function public.create_invoice(
  p_contract_id uuid,
  p_period_start date,
  p_period_end date,
  p_issue_date date,
  p_due_date date,
  p_items jsonb,
  p_note text,
  p_vat boolean default null,
  p_vat_inclusive boolean default null,
  p_wht boolean default null
)
returns uuid
language plpgsql
as $$
declare
  c          public.contracts;
  s          public.settings;
  last_inv   public.invoices;
  v_id       uuid;
  v_sum      numeric(12,2) := 0;
  v_has_rent boolean := false;
  it         jsonb;
  v_qty      numeric;
  v_price    numeric;
  v_amount   numeric(12,2);
  v_type     text;
  v_order    int := 0;
  v_vat      boolean;
  v_incl     boolean;
  v_wht      boolean;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status = 'cancelled' then
    raise exception 'สัญญานี้ถูกยกเลิกแล้ว';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ต้องมีรายการอย่างน้อย 1 รายการ';
  end if;

  if (p_period_start is null) <> (p_period_end is null) then
    raise exception 'ต้องระบุรอบบิลทั้งวันเริ่มและวันสิ้นสุด';
  end if;
  if p_period_start is not null then
    if p_period_end < p_period_start then
      raise exception 'วันสิ้นสุดรอบบิลต้องไม่ก่อนวันเริ่ม';
    end if;
    if p_period_start < c.start_date or p_period_end > c.end_date then
      raise exception 'รอบบิลต้องอยู่ในช่วงสัญญา (% ถึง %)',
        to_char(c.start_date, 'DD/MM/YYYY'), to_char(c.end_date, 'DD/MM/YYYY');
    end if;
  end if;

  select * into s from public.settings where id = 1;

  -- ค่าเริ่มต้นของภาษี: ตามใบล่าสุดของสัญญานี้ (ลูกค้าบริษัทตั้งครั้งเดียวใช้ต่อได้) ถ้าไม่มี = ไม่มีภาษี
  select * into last_inv from public.invoices
  where contract_id = c.id and status <> 'void'
  order by created_at desc limit 1;
  v_vat  := coalesce(p_vat, coalesce(last_inv.vat_rate, 0) > 0);
  v_incl := coalesce(p_vat_inclusive, last_inv.vat_inclusive, s.vat_inclusive, true);
  v_wht  := coalesce(p_wht, coalesce(last_inv.wht_rate, 0) > 0);

  insert into public.invoices (
    invoice_no, contract_id, period_start, period_end, issue_date, due_date,
    subtotal, vat_rate, vat_inclusive, vat_amount, total, note
  ) values (
    public.next_doc_no('invoice'), c.id, p_period_start, p_period_end, p_issue_date, p_due_date,
    0, 0, v_incl, 0, 0, nullif(trim(p_note), '')
  ) returning id into v_id;

  for it in select value from jsonb_array_elements(p_items) loop
    v_type  := it ->> 'item_type';
    v_qty   := (it ->> 'quantity')::numeric;
    v_price := abs((it ->> 'unit_price')::numeric);
    if v_type not in ('rent', 'late_fee', 'other', 'discount', 'deposit') then
      raise exception 'ประเภทรายการไม่ถูกต้อง';
    end if;
    if v_qty is null or v_qty <= 0 then
      raise exception 'จำนวนต้องมากกว่า 0';
    end if;
    if v_price is null or v_price = 0 then
      raise exception 'ราคาต่อหน่วยต้องมากกว่า 0';
    end if;
    v_amount := round(v_qty * v_price, 2);
    if v_type = 'discount' then
      v_amount := -v_amount;
      v_price  := -v_price;
    end if;
    if v_type = 'rent' then
      v_has_rent := true;
    end if;
    v_order := v_order + 1;

    insert into public.invoice_items (invoice_id, sort_order, item_type, description, quantity, unit_price, amount)
    values (v_id, v_order, v_type, trim(it ->> 'description'), v_qty, v_price, v_amount);

    v_sum := v_sum + v_amount;
  end loop;

  if v_sum < 0 then
    raise exception 'ยอดรวมต้องไม่ติดลบ';
  end if;

  if v_has_rent and p_period_start is null then
    raise exception 'รายการค่าเช่าต้องระบุรอบบิล';
  end if;

  -- กันออกบิลค่าเช่าซ้อนรอบเดิม
  if v_has_rent and exists (
    select 1
    from public.invoices i
    where i.contract_id = c.id
      and i.id <> v_id
      and i.status <> 'void'
      and i.period_start is not null
      and i.period_start <= p_period_end
      and i.period_end >= p_period_start
      and exists (select 1 from public.invoice_items x where x.invoice_id = i.id and x.item_type = 'rent')
  ) then
    raise exception 'มีใบวางบิลค่าเช่าที่ครอบคลุมช่วง % ถึง % อยู่แล้ว',
      to_char(p_period_start, 'DD/MM/YYYY'), to_char(p_period_end, 'DD/MM/YYYY');
  end if;

  perform public.apply_invoice_tax(
    v_id,
    case when v_vat then coalesce(nullif(s.vat_rate, 0), 7) else 0 end,
    v_incl,
    case when v_wht then 5 else 0 end
  );

  return v_id;
end;
$$;

-- บิลที่มีเงินประกันชำระครบ → บันทึกรับเงินประกัน · กลับเป็นไม่ครบ/ยกเลิก → ถอนรายการนั้น
create or replace function public.sync_invoice_deposit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep     numeric(12,2);
  v_room    numeric(12,2);
  v_pay     public.payments;
  v_deposit numeric(12,2);
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    select coalesce(sum(amount), 0) into v_dep from invoice_items where invoice_id = new.id and item_type = 'deposit';
    if v_dep <= 0 or exists (select 1 from deposit_transactions where invoice_id = new.id) then
      return new;
    end if;
    select deposit_amount into v_deposit from contracts where id = new.contract_id;
    v_room := v_deposit - public.deposit_balance(new.contract_id);
    v_dep := least(v_dep, v_room);
    if v_dep <= 0 then
      return new;
    end if;
    select * into v_pay from payments where invoice_id = new.id and not is_void order by paid_on desc, created_at desc limit 1;
    insert into deposit_transactions (contract_id, txn_type, amount, txn_date, method, reference, note, invoice_id)
    values (new.contract_id, 'receive', v_dep, coalesce(v_pay.paid_on, public.today_th()), coalesce(v_pay.method, 'transfer'),
            v_pay.reference, 'รับพร้อมใบวางบิล ' || new.invoice_no, new.id);
  elsif old.status = 'paid' and new.status is distinct from 'paid' then
    delete from deposit_transactions where invoice_id = new.id and txn_type = 'receive';
  end if;
  return new;
end;
$$;
revoke execute on function public.sync_invoice_deposit() from anon, public;

drop trigger if exists invoices_sync_deposit on public.invoices;
create trigger invoices_sync_deposit after update of status on public.invoices
  for each row execute function public.sync_invoice_deposit();

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0015_edit_contract.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — แก้ไขสัญญาที่ทำผิด (ผู้เช่า ห้อง ค่าเช่า เงินประกัน วันที่ รอบชำระ)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0014 แล้ว (รันครั้งเดียว)
--
-- แก้ได้เมื่อสัญญายังใช้งานอยู่และยังไม่มีการรับชำระ (ไม่มีใบเสร็จที่ใช้งานอยู่)
-- ใบวางบิลที่ยังไม่ชำระของสัญญานี้จะถูกยกเลิก แล้วหน้าเว็บออกใบวางบิลแรกใหม่ตามข้อมูลที่แก้
-- =====================================================================

create or replace function public.update_contract_core(
  p_contract_id uuid,
  p_unit_id uuid,
  p_tenant_id uuid,
  p_start_date date,
  p_end_date date,
  p_billing_cycle text,
  p_monthly_rent numeric,
  p_deposit_amount numeric
)
returns int
language plpgsql
as $$
declare
  c       public.contracts;
  u       public.units;
  v_voids int;
begin
  perform public.assert_owner();

  select * into c from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'ไม่พบสัญญา';
  end if;
  if c.status <> 'active' then
    raise exception 'แก้ไขได้เฉพาะสัญญาที่ยังใช้งานอยู่';
  end if;
  if exists (
    select 1 from public.payments p join public.invoices i on i.id = p.invoice_id
    where i.contract_id = c.id and not p.is_void
  ) then
    raise exception 'สัญญานี้มีการรับชำระแล้ว แก้ผู้เช่า ห้อง ค่าเช่า หรือเงินประกันไม่ได้ ต้องยกเลิกใบเสร็จก่อน';
  end if;

  if p_end_date is null or p_start_date is null or p_end_date < p_start_date then
    raise exception 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มสัญญา';
  end if;
  if p_billing_cycle not in ('monthly', 'semiannual', 'annual') then
    raise exception 'รอบการชำระไม่ถูกต้อง';
  end if;
  if p_monthly_rent is null or p_monthly_rent <= 0 then
    raise exception 'ค่าเช่าต่อเดือนต้องมากกว่า 0';
  end if;
  if p_deposit_amount is null or p_deposit_amount < 0 then
    raise exception 'ยอดเงินประกันไม่ถูกต้อง';
  end if;
  if p_deposit_amount < public.deposit_balance(c.id) then
    raise exception 'เงินประกันต้องไม่น้อยกว่ายอดที่รับไว้แล้ว (% บาท)', public.deposit_balance(c.id);
  end if;
  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'ไม่พบผู้เช่า';
  end if;

  if p_unit_id <> c.unit_id then
    select * into u from public.units where id = p_unit_id for update;
    if not found then
      raise exception 'ไม่พบห้อง';
    end if;
    if not u.is_active then
      raise exception 'ห้อง % ถูกปิดใช้งานแล้ว', u.code;
    end if;
    if u.is_maintenance then
      raise exception 'ห้อง % อยู่ระหว่างปิดปรับปรุง', u.code;
    end if;
    if exists (select 1 from public.contracts where unit_id = p_unit_id and status = 'active' and id <> c.id) then
      raise exception 'ห้อง % มีผู้เช่าอยู่แล้ว', u.code;
    end if;
  end if;

  -- ใบวางบิลที่ออกตามข้อมูลเดิมยกเลิกทั้งหมด (ยังไม่มีการชำระ)
  update public.invoices
  set status = 'void', void_reason = 'แก้ไขข้อมูลสัญญา', voided_at = now()
  where contract_id = c.id and status in ('unpaid', 'partial');
  get diagnostics v_voids = row_count;

  update public.contracts
  set unit_id = p_unit_id,
      tenant_id = p_tenant_id,
      start_date = p_start_date,
      end_date = p_end_date,
      billing_cycle = p_billing_cycle,
      monthly_rent = p_monthly_rent,
      deposit_amount = p_deposit_amount
  where id = c.id;

  return v_voids;
end;
$$;

revoke execute on function public.update_contract_core(uuid, uuid, uuid, date, date, text, numeric, numeric) from anon, public;
grant execute on function public.update_contract_core(uuid, uuid, uuid, date, date, text, numeric, numeric) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0016_deposit_partial_audit.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — เงินประกันนับตามยอดที่ชำระจริง + บันทึกประวัติการแก้ไขเพิ่ม
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0015 แล้ว (รันซ้ำได้)
--
-- 1) บิลที่มีเงินประกัน: ยอดที่ชำระจะนับเป็นเงินประกันก่อน (ไม่ต้องรอชำระครบ)
--    เช่น บิล ค่าเช่า 1,200 + เงินประกัน 2,400 จ่ายมา 1,000 → รับเงินประกันแล้ว 1,000
--    ยกเลิกใบเสร็จ/ยกเลิกบิล → ยอดเงินประกันที่รับจากบิลนั้นปรับตามอัตโนมัติ
-- 2) บันทึกประวัติการแก้ไขของ ผังสถานที่ ราคาห้องแต่ละสาขา และบัญชีผู้ใช้ ด้วย
-- =====================================================================

create or replace function public.sync_invoice_deposit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep     numeric(12,2);
  v_want    numeric(12,2);
  v_have    numeric(12,2);
  v_room    numeric(12,2);
  v_deposit numeric(12,2);
  v_pay     public.payments;
begin
  select coalesce(sum(amount), 0) into v_dep from invoice_items where invoice_id = new.id and item_type = 'deposit';
  if v_dep <= 0 then
    return new;
  end if;

  -- ยอดที่ชำระนับเป็นเงินประกันก่อน
  v_want := case when new.status = 'void' then 0 else least(v_dep, new.paid_amount) end;
  select coalesce(sum(amount), 0) into v_have
  from deposit_transactions where invoice_id = new.id and txn_type = 'receive';
  if v_want = v_have then
    return new;
  end if;

  delete from deposit_transactions where invoice_id = new.id and txn_type = 'receive';
  if v_want <= 0 then
    return new;
  end if;

  select deposit_amount into v_deposit from contracts where id = new.contract_id;
  v_room := v_deposit - public.deposit_balance(new.contract_id);
  v_want := least(v_want, v_room);
  if v_want <= 0 then
    return new;
  end if;

  select * into v_pay from payments where invoice_id = new.id and not is_void order by paid_on desc, created_at desc limit 1;
  insert into deposit_transactions (contract_id, txn_type, amount, txn_date, method, reference, note, invoice_id)
  values (
    new.contract_id, 'receive', v_want, coalesce(v_pay.paid_on, public.today_th()), coalesce(v_pay.method, 'transfer'),
    v_pay.reference,
    'รับพร้อมใบวางบิล ' || new.invoice_no || case when v_want < v_dep then ' (บางส่วน)' else '' end,
    new.id
  );
  return new;
end;
$$;
revoke execute on function public.sync_invoice_deposit() from anon, public;

drop trigger if exists invoices_sync_deposit on public.invoices;
create trigger invoices_sync_deposit after update of status, paid_amount on public.invoices
  for each row execute function public.sync_invoice_deposit();

-- ปรับบิลที่ชำระบางส่วนอยู่แล้วให้นับเงินประกันตามยอดที่จ่าย
update public.invoices set paid_amount = paid_amount
where status = 'partial'
  and exists (select 1 from public.invoice_items x where x.invoice_id = invoices.id and x.item_type = 'deposit');

-- ---------------------------------------------------------------------
-- ประวัติการแก้ไข: รองรับตารางที่ไม่มีคอลัมน์ id
-- ---------------------------------------------------------------------
create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb;
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;
  v_row := coalesce(v_new, v_old);

  insert into public.audit_logs (table_name, record_id, action, old_data, new_data, changed_by)
  values (
    tg_table_name,
    coalesce(
      v_row ->> 'id',
      v_row ->> 'user_id',
      case when v_row ? 'branch_id' and v_row ? 'unit_type_code' then (v_row ->> 'branch_id') || ':' || (v_row ->> 'unit_type_code') end,
      v_row ->> 'code'
    ),
    lower(tg_op),
    v_old,
    v_new,
    auth.uid()
  );
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['floor_plans', 'branch_unit_types', 'app_users'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_trigger()',
      t || '_audit', t);
  end loop;
end;
$$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0017_branch_and_bill_date.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — สาขาของผู้เช่า + วันวางบิลของสัญญา
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0016 แล้ว (รันครั้งเดียว)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (ช่องสาขา/วันวางบิลยังบันทึกไม่ได้)
--
-- 1) tenants.branch_id: ตอนเพิ่มผู้เช่าเลือกได้ว่าอยู่สาขาไหน
-- 2) contracts.bill_date: วันวางบิลรอบแรก รอบต่อไปเลื่อนตามรอบบิลเท่ากันทุกรอบ
--    ถึงวันวางบิลแล้ว v_billing_due.is_due = true → ห้องขึ้นป้าย ฿ จนกว่าบิลรอบนั้นจะชำระ
--    ไม่ใส่ = ใช้แบบเดิม (เตือนก่อนวันเริ่มรอบตามค่า "แจ้งล่วงหน้า" ในตั้งค่า)
-- =====================================================================

alter table public.tenants
  add column if not exists branch_id uuid references public.branches (id) on delete set null;
create index if not exists tenants_branch_idx on public.tenants (branch_id);

alter table public.contracts
  add column if not exists bill_date date;

-- เพิ่มคอลัมน์ next_bill_date ไว้ท้ายสุด (create or replace view เพิ่มคอลัมน์ได้เฉพาะท้าย)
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
    -- วันวางบิลของรอบนี้ = วันเริ่มรอบ + (วันวางบิลที่ตั้ง − วันเริ่มสัญญา)
    when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) <= public.today_th()
    else p.period_start <= public.today_th() + (select due_soon_days from public.settings where id = 1)
  end as is_due,
  case when c.bill_date is not null then p.period_start + (c.bill_date - c.start_date) end as next_bill_date
from public.v_contracts vc
join public.contracts c on c.id = vc.id
cross join lateral public.next_billing_period(vc.id) p
where vc.status = 'active';

-- ---------------------------------------------------------------------
-- 0018_branch_photo.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — รูปสาขา (แสดงบนการ์ดรายได้รายสาขาในหน้าภาพรวม)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0017 แล้ว (รันครั้งเดียว)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (การ์ดสาขาแสดงกรอบสีแทนรูป)
--
-- เก็บรูปใน bucket แบบ private: ผู้ใช้ในระบบดูได้ (ผ่านลิงก์ชั่วคราว) เจ้าของเท่านั้นที่เพิ่ม/ลบรูป
-- =====================================================================

alter table public.branches
  add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branch-photos', 'branch-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists branch_photos_select on storage.objects;
drop policy if exists branch_photos_insert on storage.objects;
drop policy if exists branch_photos_delete on storage.objects;

create policy branch_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'branch-photos' and public.is_member());
create policy branch_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'branch-photos' and public.is_owner());
create policy branch_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branch-photos' and public.is_owner());

-- ---------------------------------------------------------------------
-- 0019_multi_tenant.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — หลายกิจการในระบบเดียว (สมัครใช้งานเองได้ แต่ละกิจการเห็นเฉพาะข้อมูลของตัวเอง)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0001–0018 แล้ว (รันครั้งเดียว)
--
-- หลักการ
-- 1) ตาราง orgs = กิจการ · ผู้ใช้ทุกคน (app_users) สังกัดกิจการเดียว
-- 2) ทุกตารางธุรกิจมีคอลัมน์ org_id ค่าตั้งต้น = กิจการของผู้ใช้ที่กำลังใช้งาน
-- 3) กฎความปลอดภัยแบบ "ต้องผ่านเสมอ" (restrictive RLS): เห็น/แก้ได้เฉพาะแถวของกิจการตัวเอง
--    ซ้อนทับกฎเดิมเรื่อง Owner/Staff (กฎเดิมยังใช้ตามปกติ)
-- 4) สมัครผ่านหน้าเว็บ (metadata kepz_signup) = สร้างกิจการใหม่ + เป็น Owner ของกิจการนั้น
--    บัญชีพนักงานที่ Owner สร้างให้ = เข้ากิจการเดียวกับ Owner (แอปใส่ org_id ให้)
-- 5) ข้อมูลที่มีอยู่ก่อนรันไฟล์นี้ (ถ้ามี) ย้ายเข้ากิจการแรก "กิจการของฉัน"
-- =====================================================================

create table if not exists public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
alter table public.orgs enable row level security;

-- กิจการแรก: รับข้อมูลเดิมทั้งหมด (ฐานข้อมูลใหม่ก็มีแค่ค่าตั้งต้นจากไฟล์ก่อนหน้า)
insert into public.orgs (id, name)
values ('00000000-0000-4000-8000-0000000000a1', 'กิจการของฉัน')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- ผู้ใช้สังกัดกิจการ
-- ---------------------------------------------------------------------
alter table public.app_users add column if not exists org_id uuid references public.orgs (id) on delete cascade;
update public.app_users set org_id = '00000000-0000-4000-8000-0000000000a1' where org_id is null;
alter table public.app_users alter column org_id set not null;
create index if not exists app_users_org_idx on public.app_users (org_id);

-- กิจการของผู้ใช้ที่กำลังใช้งาน (security definer: อ่าน app_users ได้โดยไม่ติดกฎของตารางเอง)
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.app_users where user_id = auth.uid() and is_active limit 1;
$$;
revoke execute on function public.current_org_id() from anon, public;
grant execute on function public.current_org_id() to authenticated;

-- ---------------------------------------------------------------------
-- org_id ในทุกตารางธุรกิจ
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'doc_watermark', 'unit_types', 'branches', 'branch_unit_types', 'units', 'tenants',
    'doc_counters', 'contracts', 'contract_renewals', 'deposit_transactions', 'invoices', 'invoice_items',
    'payments', 'floor_plans', 'unit_placements', 'plan_objects', 'audit_logs'
  ] loop
    execute format('alter table public.%I add column if not exists org_id uuid references public.orgs (id) on delete cascade', t);
    execute format('update public.%I set org_id = %L where org_id is null', t, '00000000-0000-4000-8000-0000000000a1');
    execute format('alter table public.%I alter column org_id set default public.current_org_id()', t);
    execute format('create index if not exists %I on public.%I (org_id)', t || '_org_idx', t);
    if t <> 'audit_logs' then
      execute format('alter table public.%I alter column org_id set not null', t);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- ค่าตั้งค่า / ลายน้ำ: หนึ่งแถวต่อกิจการ
-- คอลัมน์ id = 1 คงไว้ ฟังก์ชันและหน้าเว็บที่อ่าน "where id = 1" ได้แถวของกิจการตัวเองผ่าน RLS
-- ---------------------------------------------------------------------
alter table public.settings drop constraint if exists settings_pkey;
alter table public.settings add primary key (org_id);
alter table public.doc_watermark drop constraint if exists doc_watermark_pkey;
alter table public.doc_watermark add primary key (org_id);

-- ---------------------------------------------------------------------
-- ประเภทห้อง: รหัสซ้ำกันได้ระหว่างกิจการ
-- ---------------------------------------------------------------------
alter table public.units drop constraint if exists units_unit_type_code_fkey;
alter table public.branch_unit_types drop constraint if exists branch_unit_types_unit_type_code_fkey;
alter table public.unit_types drop constraint if exists unit_types_pkey;
alter table public.unit_types add primary key (org_id, code);
alter table public.units
  add constraint units_unit_type_fkey foreign key (org_id, unit_type_code) references public.unit_types (org_id, code) on delete restrict;
alter table public.branch_unit_types
  add constraint branch_unit_types_unit_type_fkey foreign key (org_id, unit_type_code) references public.unit_types (org_id, code) on delete cascade;

-- ---------------------------------------------------------------------
-- ชื่อ/เลขเอกสารไม่ซ้ำ "ภายในกิจการเดียวกัน"
-- ---------------------------------------------------------------------
drop index if exists public.branches_name_key;
create unique index branches_name_key on public.branches (org_id, lower(trim(name)));

alter table public.contracts drop constraint if exists contracts_contract_no_key;
create unique index if not exists contracts_org_no_key on public.contracts (org_id, contract_no);
alter table public.invoices drop constraint if exists invoices_invoice_no_key;
create unique index if not exists invoices_org_no_key on public.invoices (org_id, invoice_no);
alter table public.payments drop constraint if exists payments_receipt_no_key;
create unique index if not exists payments_org_no_key on public.payments (org_id, receipt_no);

alter table public.doc_counters drop constraint if exists doc_counters_pkey;
alter table public.doc_counters add primary key (org_id, doc_type, year_be);

-- เลขเอกสารนับแยกแต่ละกิจการ
create or replace function public.next_doc_no(p_doc_type text)
returns text
language plpgsql
as $$
declare
  v_org    uuid := public.current_org_id();
  v_prefix text;
  v_year   int := extract(year from public.today_th())::int + 543;
  v_no     int;
begin
  if v_org is null then
    raise exception 'ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่';
  end if;

  select case p_doc_type
           when 'invoice'  then invoice_prefix
           when 'receipt'  then receipt_prefix
           when 'contract' then contract_prefix
         end
    into v_prefix
  from public.settings where org_id = v_org;

  if v_prefix is null then
    raise exception 'ไม่รู้จักประเภทเอกสาร %', p_doc_type;
  end if;

  insert into public.doc_counters as c (org_id, doc_type, year_be, last_no)
  values (v_org, p_doc_type, v_year, 1)
  on conflict (org_id, doc_type, year_be) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  return v_prefix || v_year::text || '-' || lpad(v_no::text, greatest(4, length(v_no::text)), '0');
end;
$$;

-- ---------------------------------------------------------------------
-- กฎแยกกิจการ (restrictive: ต้องผ่านเสมอ ซ้อนกับกฎ Owner/Staff เดิม)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'app_users', 'settings', 'doc_watermark', 'unit_types', 'branches', 'branch_unit_types', 'units', 'tenants',
    'doc_counters', 'contracts', 'contract_renewals', 'deposit_transactions', 'invoices', 'invoice_items',
    'payments', 'floor_plans', 'unit_placements', 'plan_objects', 'audit_logs'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_org_only', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (org_id = public.current_org_id()) with check (org_id = public.current_org_id())',
      t || '_org_only', t);
  end loop;
end;
$$;

-- ประเภทห้อง: Owner เพิ่ม/ลบของกิจการตัวเองได้ (ตอนตั้งค่ากิจการครั้งแรก กำหนดของที่ให้เช่าเอง)
drop policy if exists unit_types_insert on public.unit_types;
drop policy if exists unit_types_delete on public.unit_types;
create policy unit_types_insert on public.unit_types for insert to authenticated with check (public.is_owner());
create policy unit_types_delete on public.unit_types for delete to authenticated using (public.is_owner());

-- เห็นชื่อกิจการของตัวเอง · Owner แก้ชื่อได้
drop policy if exists orgs_select on public.orgs;
drop policy if exists orgs_update on public.orgs;
create policy orgs_select on public.orgs for select to authenticated using (id = public.current_org_id());
create policy orgs_update on public.orgs for update to authenticated
  using (id = public.current_org_id() and public.is_owner()) with check (id = public.current_org_id());

-- ไฟล์สลิป ({invoice_id}/...) และรูปสาขา ({branch_id}/...): เปิดได้เฉพาะไฟล์ของกิจการตัวเอง
drop policy if exists slips_org_only on storage.objects;
create policy slips_org_only on storage.objects as restrictive for all to authenticated
  using (
    bucket_id <> 'slips'
    or exists (select 1 from public.invoices i where i.id::text = (storage.foldername(name))[1] and i.org_id = public.current_org_id())
  )
  with check (
    bucket_id <> 'slips'
    or exists (select 1 from public.invoices i where i.id::text = (storage.foldername(name))[1] and i.org_id = public.current_org_id())
  );
drop policy if exists branch_photos_org_only on storage.objects;
create policy branch_photos_org_only on storage.objects as restrictive for all to authenticated
  using (
    bucket_id <> 'branch-photos'
    or exists (select 1 from public.branches b where b.id::text = (storage.foldername(name))[1] and b.org_id = public.current_org_id())
  )
  with check (
    bucket_id <> 'branch-photos'
    or exists (select 1 from public.branches b where b.id::text = (storage.foldername(name))[1] and b.org_id = public.current_org_id())
  );

-- ---------------------------------------------------------------------
-- ฟังก์ชัน security definer (ไม่ผ่าน RLS) ต้องตรวจกิจการเอง
-- ---------------------------------------------------------------------

-- ประวัติการแก้ไข: บันทึกกิจการของแถวนั้น
create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb;
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;
  v_row := coalesce(v_new, v_old);

  insert into public.audit_logs (org_id, table_name, record_id, action, old_data, new_data, changed_by)
  values (
    coalesce((v_row ->> 'org_id')::uuid, public.current_org_id()),
    tg_table_name,
    coalesce(
      v_row ->> 'id',
      v_row ->> 'user_id',
      case when v_row ? 'branch_id' and v_row ? 'unit_type_code' then (v_row ->> 'branch_id') || ':' || (v_row ->> 'unit_type_code') end,
      v_row ->> 'code'
    ),
    lower(tg_op),
    v_old,
    v_new,
    auth.uid()
  );
  return null;
end;
$$;

-- ต้องมี Owner อย่างน้อย 1 คน "ในแต่ละกิจการ"
create or replace function public.keep_one_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.orgs where id = old.org_id)
     and exists (select 1 from public.app_users where org_id = old.org_id)
     and not exists (select 1 from public.app_users where org_id = old.org_id and role = 'owner' and is_active) then
    raise exception 'ต้องมี Owner ที่ใช้งานได้อย่างน้อย 1 คน';
  end if;
  return null;
end;
$$;

-- สาขาใหม่: ราคาตั้งต้นจากประเภทห้องของกิจการเดียวกันเท่านั้น
create or replace function public.branch_unit_types_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.branch_unit_types (org_id, branch_id, unit_type_code, monthly_price, size_label)
  select new.org_id, new.id, t.code, t.default_monthly_price, t.size_label
  from public.unit_types t
  where t.org_id = new.org_id
  on conflict do nothing;
  return new;
end;
$$;

-- ลบถาวร: เป้าหมายต้องเป็นของกิจการตัวเอง
create or replace function public.purge_preview(p_kind text, p_id uuid)
returns table (contracts int, active_contracts int, invoices int, payments int, paid_total numeric, units int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_contracts uuid[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  if p_kind = 'tenant' then
    if not exists (select 1 from tenants where id = p_id and org_id = v_org) then
      raise exception 'ไม่พบผู้เช่า';
    end if;
    select coalesce(array_agg(id), '{}') into v_contracts from contracts where tenant_id = p_id and org_id = v_org;
    units := 0;
  elsif p_kind = 'branch' then
    if not exists (select 1 from branches where id = p_id and org_id = v_org) then
      raise exception 'ไม่พบสาขา';
    end if;
    select coalesce(array_agg(c.id), '{}') into v_contracts
    from contracts c join units u on u.id = c.unit_id where u.branch_id = p_id and c.org_id = v_org;
    select count(*) into units from units where branch_id = p_id and org_id = v_org;
  else
    raise exception 'ประเภทไม่ถูกต้อง';
  end if;

  contracts := cardinality(v_contracts);
  select count(*) into active_contracts from contracts c where c.id = any (v_contracts) and c.status = 'active';
  select count(*) into invoices from invoices i where i.contract_id = any (v_contracts);
  select count(*), coalesce(sum(p.amount) filter (where not p.is_void), 0)
    into payments, paid_total
  from payments p join invoices i on i.id = p.invoice_id
  where i.contract_id = any (v_contracts);

  return next;
end;
$$;

create or replace function public.purge_tenant(p_tenant_id uuid, p_confirm_name text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_name text;
  v_contracts uuid[];
  v_slips text[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  select full_name into v_name from tenants where id = p_tenant_id and org_id = v_org for update;
  if not found then
    raise exception 'ไม่พบผู้เช่า';
  end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(v_name) then
    raise exception 'ชื่อที่พิมพ์ยืนยันไม่ตรงกัน';
  end if;

  select coalesce(array_agg(id), '{}') into v_contracts from contracts where tenant_id = p_tenant_id and org_id = v_org;
  v_slips := public.purge_contracts_internal(v_contracts);
  delete from tenants where id = p_tenant_id and org_id = v_org;
  return v_slips;
end;
$$;

create or replace function public.purge_branch(p_branch_id uuid, p_confirm_name text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_name text;
  v_contracts uuid[];
  v_slips text[];
begin
  if not public.is_owner() then
    raise exception 'ทำรายการนี้ได้เฉพาะ Owner' using errcode = '42501';
  end if;

  select name into v_name from branches where id = p_branch_id and org_id = v_org for update;
  if not found then
    raise exception 'ไม่พบสาขา';
  end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(v_name) then
    raise exception 'ชื่อที่พิมพ์ยืนยันไม่ตรงกัน';
  end if;

  select coalesce(array_agg(c.id), '{}') into v_contracts
  from contracts c join units u on u.id = c.unit_id where u.branch_id = p_branch_id and c.org_id = v_org;
  v_slips := public.purge_contracts_internal(v_contracts);

  delete from floor_plans where branch_id = p_branch_id and org_id = v_org;
  delete from units where branch_id = p_branch_id and org_id = v_org;
  delete from branches where id = p_branch_id and org_id = v_org;
  return v_slips;
end;
$$;

-- ---------------------------------------------------------------------
-- สมัครใช้งานผ่านหน้าเว็บ: สร้างกิจการใหม่ + ค่าตั้งต้น แล้วผู้สมัครเป็น Owner
-- (บัญชีที่ Owner สร้างให้พนักงานไม่มี kepz_signup: แอปผูกเข้ากิจการเดิมเอง)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org  uuid;
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'กิจการของฉัน');
  v_who  text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), new.email, 'Owner');
begin
  if coalesce(new.raw_user_meta_data ->> 'kepz_signup', '') <> 'true' then
    return new;
  end if;

  insert into public.orgs (name) values (v_name) returning id into v_org;
  insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
  values (new.id, v_org, 'owner', v_who, new.email, true);
  insert into public.settings (org_id, business_name, lessor_name) values (v_org, v_name, v_name);
  insert into public.doc_watermark (org_id) values (v_org) on conflict do nothing;
  insert into public.unit_types (org_id, code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
    (v_org, 'S',       'ห้องเล็ก',  'storage', null, 'S', 1600, 1),
    (v_org, 'M',       'ห้องกลาง', 'storage', null, 'M', 2500, 2),
    (v_org, 'L',       'ห้องใหญ่',  'storage', null, 'L', 4000, 3),
    (v_org, 'PARKING', 'ที่จอดรถ',  'parking', null, 'P', 1500, 4);
  return new;
end;
$$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0020_short_rentals.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — เช่าระยะสั้น (รายวัน / รายชั่วโมง) เช่น ชุด กล้อง อุปกรณ์ รถ
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0019 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- หลักการ
-- 1) ประเภทของให้เช่า (unit_types) บอกว่าคิดราคา "ต่อเดือน / ต่อวัน / ต่อชั่วโมง"
--    รายเดือน = ทำสัญญาและออกบิลแบบเดิม · รายวัน/ชั่วโมง = ใช้การจอง (bookings)
-- 2) การจอง 1 รายการ = ของ 1 ชิ้น ช่วงเวลาหนึ่ง ฐานข้อมูลกันไม่ให้ของชิ้นเดียวกันถูกจองเวลาซ้อนกัน
-- 3) ขั้นตอน: จองไว้ → ส่งของแล้ว (บันทึกสภาพ+รูป) → รับคืนแล้ว (ตรวจสภาพ ค่าปรับ คืนมัดจำ) หรือ ยกเลิก
-- 4) เงิน: รับเงินจากลูกค้า (ค่าเช่า+มัดจำ) สะสมใน received_amount
--    ตอนรับคืน: ยอดที่ต้องจ่ายจริง = ค่าเช่า + ค่าปรับคืนช้า + ค่าเสียหาย
--    ส่วนเกินคืนลูกค้า (refund_amount) · ส่วนที่ขาดเก็บเพิ่ม (extra_received)
-- =====================================================================

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------
-- ประเภทของให้เช่า: วิธีคิดราคา มัดจำต่อชิ้น และค่าปรับคืนช้า
-- ---------------------------------------------------------------------
alter table public.unit_types add column if not exists rate_period text not null default 'month';
alter table public.unit_types drop constraint if exists unit_types_rate_period_check;
alter table public.unit_types add constraint unit_types_rate_period_check check (rate_period in ('month', 'day', 'hour'));
alter table public.unit_types add column if not exists default_deposit numeric(12,2) not null default 0;
alter table public.unit_types drop constraint if exists unit_types_default_deposit_check;
alter table public.unit_types add constraint unit_types_default_deposit_check check (default_deposit >= 0);
-- ค่าปรับคืนช้า ต่อหน่วยเวลาเดียวกับราคา (รายวัน = บาทต่อวันที่เลย, รายชั่วโมง = บาทต่อชั่วโมงที่เลย)
alter table public.unit_types add column if not exists late_fee numeric(12,2) not null default 0;
alter table public.unit_types drop constraint if exists unit_types_late_fee_check;
alter table public.unit_types add constraint unit_types_late_fee_check check (late_fee >= 0);

-- กิจการที่ตั้งค่าไปก่อนหน้านี้ ชื่อมี "(ราคาต่อวัน)" / "(ราคาต่อชั่วโมง)" ต่อท้าย: แปลงเป็นวิธีคิดราคาแล้วตัดคำออก
update public.unit_types
set rate_period = 'day', name = trim(replace(name, '(ราคาต่อวัน)', ''))
where name like '%(ราคาต่อวัน)%';
update public.unit_types
set rate_period = 'hour', name = trim(replace(name, '(ราคาต่อชั่วโมง)', ''))
where name like '%(ราคาต่อชั่วโมง)%';

-- ---------------------------------------------------------------------
-- เลขที่การจอง: <prefix><ปี พ.ศ.>-<ลำดับ> เช่น BK2569-0001
-- ---------------------------------------------------------------------
alter table public.settings add column if not exists booking_prefix text not null default 'BK';
alter table public.settings drop constraint if exists settings_booking_prefix_check;
alter table public.settings add constraint settings_booking_prefix_check check (booking_prefix ~ '^[A-Za-z0-9-]{1,10}$');

alter table public.doc_counters drop constraint if exists doc_counters_doc_type_check;
alter table public.doc_counters add constraint doc_counters_doc_type_check
  check (doc_type in ('invoice', 'receipt', 'contract', 'booking'));

create or replace function public.next_doc_no(p_doc_type text)
returns text
language plpgsql
as $$
declare
  v_org    uuid := public.current_org_id();
  v_prefix text;
  v_year   int := extract(year from public.today_th())::int + 543;
  v_no     int;
begin
  if v_org is null then
    raise exception 'ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่';
  end if;

  select case p_doc_type
           when 'invoice'  then invoice_prefix
           when 'receipt'  then receipt_prefix
           when 'contract' then contract_prefix
           when 'booking'  then booking_prefix
         end
    into v_prefix
  from public.settings where org_id = v_org;

  if v_prefix is null then
    raise exception 'ไม่รู้จักประเภทเอกสาร %', p_doc_type;
  end if;

  insert into public.doc_counters as c (org_id, doc_type, year_be, last_no)
  values (v_org, p_doc_type, v_year, 1)
  on conflict (org_id, doc_type, year_be) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  return v_prefix || v_year::text || '-' || lpad(v_no::text, greatest(4, length(v_no::text)), '0');
end;
$$;

-- ---------------------------------------------------------------------
-- การจอง
-- ---------------------------------------------------------------------
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  booking_no      text not null,
  unit_id         uuid not null references public.units (id) on delete restrict,
  tenant_id       uuid not null references public.tenants (id) on delete restrict,
  start_at        timestamptz not null,
  end_at          timestamptz not null,
  rate_period     text not null check (rate_period in ('day', 'hour')),
  rate            numeric(12,2) not null check (rate >= 0),
  rent_amount     numeric(12,2) not null check (rent_amount >= 0),
  deposit_amount  numeric(12,2) not null default 0 check (deposit_amount >= 0),
  late_fee_rate   numeric(12,2) not null default 0 check (late_fee_rate >= 0),
  received_amount numeric(12,2) not null default 0 check (received_amount >= 0),
  status          text not null default 'reserved' check (status in ('reserved', 'out', 'returned', 'cancelled')),
  -- ส่งของ
  picked_up_at    timestamptz,
  out_condition   text,
  out_photos      text[] not null default '{}',
  -- รับคืน
  returned_at     timestamptz,
  in_condition    text,
  in_photos       text[] not null default '{}',
  late_fee        numeric(12,2) not null default 0 check (late_fee >= 0),
  damage_fee      numeric(12,2) not null default 0 check (damage_fee >= 0),
  refund_amount   numeric(12,2) not null default 0 check (refund_amount >= 0),
  extra_received  numeric(12,2) not null default 0 check (extra_received >= 0),
  -- ยกเลิก
  cancelled_at    timestamptz,
  cancel_reason   text,
  note            text,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_at > start_at),
  check ((status in ('out', 'returned')) = (picked_up_at is not null)),
  check ((status = 'returned') = (returned_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null))
);

-- ของชิ้นเดียวกันจองเวลาซ้อนกันไม่ได้ (นับเฉพาะที่ยังจองอยู่หรือกำลังเช่า)
alter table public.bookings drop constraint if exists bookings_no_overlap;
alter table public.bookings add constraint bookings_no_overlap
  exclude using gist (unit_id with =, tstzrange(start_at, end_at, '[)') with &&)
  where (status in ('reserved', 'out'));

create unique index if not exists bookings_org_no_key on public.bookings (org_id, booking_no);
create index if not exists bookings_org_idx on public.bookings (org_id);
create index if not exists bookings_unit_idx on public.bookings (unit_id, start_at);
create index if not exists bookings_tenant_idx on public.bookings (tenant_id);
create index if not exists bookings_status_idx on public.bookings (org_id, status, start_at);

drop trigger if exists bookings_updated_at on public.bookings;
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

-- เลขที่การจองออกให้อัตโนมัติ · สถานะเปลี่ยนได้ตามลำดับเท่านั้น
create or replace function public.bookings_guard()
returns trigger
language plpgsql
as $$
begin
  -- ของและลูกค้าต้องเป็นของกิจการเดียวกับการจอง
  -- (foreign key ไม่ผ่านกฎแยกกิจการ ถ้าไม่ตรวจ กิจการอื่นจะจองทับของเราได้ทั้งที่มองไม่เห็น)
  if tg_op = 'INSERT' or new.unit_id <> old.unit_id or new.tenant_id <> old.tenant_id then
    if not exists (select 1 from public.units where id = new.unit_id and org_id = new.org_id) then
      raise exception 'ไม่พบของชิ้นนี้ในกิจการของคุณ';
    end if;
    if not exists (select 1 from public.tenants where id = new.tenant_id and org_id = new.org_id) then
      raise exception 'ไม่พบลูกค้ารายนี้ในกิจการของคุณ';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'reserved' then
      raise exception 'การจองใหม่ต้องเริ่มที่สถานะ "จองไว้"';
    end if;
    if coalesce(new.booking_no, '') = '' then
      new.booking_no := public.next_doc_no('booking');
    end if;
    return new;
  end if;

  if new.booking_no <> old.booking_no or new.org_id <> old.org_id then
    raise exception 'แก้เลขที่การจองไม่ได้';
  end if;
  if old.status in ('returned', 'cancelled') and (new.status <> old.status) then
    raise exception 'การจองนี้ปิดไปแล้ว แก้สถานะไม่ได้';
  end if;
  if old.status = 'reserved' and new.status not in ('reserved', 'out', 'cancelled') then
    raise exception 'ต้องส่งของก่อน จึงรับคืนได้';
  end if;
  if old.status = 'out' and new.status not in ('out', 'returned') then
    raise exception 'ส่งของไปแล้ว ยกเลิกไม่ได้ ให้กดรับคืนแทน';
  end if;
  -- เปลี่ยนของหรือช่วงเวลาได้เฉพาะตอนยังไม่ส่งของ
  if old.status <> 'reserved' and (new.unit_id <> old.unit_id or new.start_at <> old.start_at) then
    raise exception 'ส่งของไปแล้ว เปลี่ยนของหรือเวลาเริ่มไม่ได้';
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard before insert or update on public.bookings
  for each row execute function public.bookings_guard();

drop trigger if exists bookings_audit on public.bookings;
create trigger bookings_audit after insert or update or delete on public.bookings
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- สิทธิ์: Owner และ Staff จอง/ส่ง/รับคืนได้ · ลบได้เฉพาะ Owner · เห็นเฉพาะกิจการตัวเอง
-- ---------------------------------------------------------------------
alter table public.bookings enable row level security;

drop policy if exists bookings_select on public.bookings;
drop policy if exists bookings_insert on public.bookings;
drop policy if exists bookings_update on public.bookings;
drop policy if exists bookings_delete on public.bookings;
drop policy if exists bookings_org_only on public.bookings;

create policy bookings_select on public.bookings for select to authenticated using (public.is_member());
create policy bookings_insert on public.bookings for insert to authenticated with check (public.is_member());
create policy bookings_update on public.bookings for update to authenticated using (public.is_member()) with check (public.is_member());
create policy bookings_delete on public.bookings for delete to authenticated using (public.is_owner());
create policy bookings_org_only on public.bookings as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

-- ---------------------------------------------------------------------
-- รูปสภาพของตอนส่งและตอนรับคืน: bucket "booking-photos" ไฟล์ {booking_id}/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booking-photos', 'booking-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists booking_photos_select on storage.objects;
drop policy if exists booking_photos_insert on storage.objects;
drop policy if exists booking_photos_delete on storage.objects;
drop policy if exists booking_photos_org_only on storage.objects;

create policy booking_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'booking-photos' and public.is_member());
create policy booking_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'booking-photos' and public.is_member());
create policy booking_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'booking-photos' and public.is_owner());
create policy booking_photos_org_only on storage.objects as restrictive for all to authenticated
  using (
    bucket_id <> 'booking-photos'
    or exists (select 1 from public.bookings k where k.id::text = (storage.foldername(name))[1] and k.org_id = public.current_org_id())
  )
  with check (
    bucket_id <> 'booking-photos'
    or exists (select 1 from public.bookings k where k.id::text = (storage.foldername(name))[1] and k.org_id = public.current_org_id())
  );

-- ---------------------------------------------------------------------
-- รายการจองพร้อมชื่อของ ลูกค้า สาขา (สิทธิ์ตามผู้ใช้ที่เรียก)
-- ---------------------------------------------------------------------
create or replace view public.v_bookings
with (security_invoker = true)
as
select
  k.*,
  u.code as unit_code,
  u.branch_id,
  b.name as branch_name,
  t.name as unit_type_name,
  tn.full_name as tenant_name,
  tn.phone as tenant_phone,
  -- ยอดที่ต้องรับจากลูกค้าก่อนส่งของ (ค่าเช่า + มัดจำ - ที่รับแล้ว)
  greatest(k.rent_amount + k.deposit_amount - k.received_amount, 0) as due_amount,
  (k.status = 'out' and k.end_at < now()) as is_overdue,
  (k.status = 'reserved' and k.start_at < now()) as is_late_pickup
from public.bookings k
join public.units u on u.id = k.unit_id
join public.branches b on b.id = u.branch_id
join public.unit_types t on t.org_id = u.org_id and t.code = u.unit_type_code
join public.tenants tn on tn.id = k.tenant_id;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0021_same_org_refs.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — กันการอ้างถึงข้อมูลข้ามกิจการ
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0020 แล้ว (รันซ้ำได้)
--
-- ปัญหา: foreign key ตรวจแค่ว่าแถวที่อ้างถึง "มีอยู่" แต่ไม่ผ่านกฎแยกกิจการ (RLS)
-- กิจการ B ที่รู้ id ของห้องกิจการ A จึงทำสัญญาลงห้องของ A ได้ ทั้งที่มองไม่เห็นห้องนั้น
-- ผลคือห้องของ A ขึ้นว่าไม่ว่าง ทำสัญญาไม่ได้ (และแบบเดียวกันกับบิล ใบเสร็จ ผัง ฯลฯ)
--
-- วิธีแก้: ทุกตารางที่อ้างถึงแถวของตารางอื่น ตรวจตอนเพิ่ม/แก้ว่าแถวนั้นอยู่กิจการเดียวกัน
-- =====================================================================

-- ตรวจทีละคู่ (คอลัมน์, ตารางที่อ้างถึง) ที่ส่งมาเป็นอาร์กิวเมนต์ของ trigger
-- security definer: เห็นทุกแถวเพื่อเทียบ org_id ได้จริง (ไม่ขึ้นกับว่าผู้ใช้มองเห็นแถวไหน)
create or replace function public.same_org_refs()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  i      int := 0;
  v_col  text;
  v_tbl  text;
  v_new  jsonb := to_jsonb(new);
  v_old  jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  v_id   uuid;
  v_ok   boolean;
begin
  while i < tg_nargs loop
    v_col := tg_argv[i];
    v_tbl := tg_argv[i + 1];
    i := i + 2;

    v_id := (v_new ->> v_col)::uuid;
    continue when v_id is null;
    -- แก้แถวโดยไม่ได้เปลี่ยนตัวที่อ้างถึงและกิจการ: ไม่ต้องตรวจซ้ำ
    continue when tg_op = 'UPDATE'
      and (v_old ->> v_col) is not distinct from (v_new ->> v_col)
      and (v_old ->> 'org_id') is not distinct from (v_new ->> 'org_id');

    execute format('select exists (select 1 from public.%I where id = $1 and org_id = $2)', v_tbl)
      into v_ok
      using v_id, (v_new ->> 'org_id')::uuid;
    if not v_ok then
      raise exception 'ไม่พบข้อมูลที่อ้างถึงในกิจการของคุณ กรุณารีเฟรชหน้าแล้วลองใหม่'
        using errcode = '42501', detail = format('%s.%s -> %s', tg_table_name, v_col, v_tbl);
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.same_org_refs() from anon, authenticated, public;

-- หนึ่ง trigger ต่อตาราง รวมทุกคอลัมน์ที่อ้างถึง
-- (tenants.branch_id มาจาก 0017 · ทุกไฟล์ก่อนหน้าต้องรันแล้ว)
drop trigger if exists same_org_refs on public.units;
create trigger same_org_refs before insert or update on public.units
  for each row execute function public.same_org_refs('branch_id', 'branches');

drop trigger if exists same_org_refs on public.branch_unit_types;
create trigger same_org_refs before insert or update on public.branch_unit_types
  for each row execute function public.same_org_refs('branch_id', 'branches');

drop trigger if exists same_org_refs on public.tenants;
create trigger same_org_refs before insert or update on public.tenants
  for each row execute function public.same_org_refs('branch_id', 'branches');

drop trigger if exists same_org_refs on public.floor_plans;
create trigger same_org_refs before insert or update on public.floor_plans
  for each row execute function public.same_org_refs('branch_id', 'branches');

drop trigger if exists same_org_refs on public.contracts;
create trigger same_org_refs before insert or update on public.contracts
  for each row execute function public.same_org_refs('unit_id', 'units', 'tenant_id', 'tenants');

drop trigger if exists same_org_refs on public.contract_renewals;
create trigger same_org_refs before insert or update on public.contract_renewals
  for each row execute function public.same_org_refs('contract_id', 'contracts');

drop trigger if exists same_org_refs on public.invoices;
create trigger same_org_refs before insert or update on public.invoices
  for each row execute function public.same_org_refs('contract_id', 'contracts');

drop trigger if exists same_org_refs on public.invoice_items;
create trigger same_org_refs before insert or update on public.invoice_items
  for each row execute function public.same_org_refs('invoice_id', 'invoices');

drop trigger if exists same_org_refs on public.payments;
create trigger same_org_refs before insert or update on public.payments
  for each row execute function public.same_org_refs('invoice_id', 'invoices');

drop trigger if exists same_org_refs on public.deposit_transactions;
create trigger same_org_refs before insert or update on public.deposit_transactions
  for each row execute function public.same_org_refs('contract_id', 'contracts', 'invoice_id', 'invoices');

drop trigger if exists same_org_refs on public.unit_placements;
create trigger same_org_refs before insert or update on public.unit_placements
  for each row execute function public.same_org_refs('unit_id', 'units', 'floor_plan_id', 'floor_plans');

drop trigger if exists same_org_refs on public.plan_objects;
create trigger same_org_refs before insert or update on public.plan_objects
  for each row execute function public.same_org_refs('floor_plan_id', 'floor_plans');

drop trigger if exists same_org_refs on public.bookings;
create trigger same_org_refs before insert or update on public.bookings
  for each row execute function public.same_org_refs('unit_id', 'units', 'tenant_id', 'tenants');

-- ---------------------------------------------------------------------
-- รายงานข้อมูลข้ามกิจการที่อาจเกิดขึ้นแล้วก่อนรันไฟล์นี้ (ดูในแท็บ Messages / Notices)
-- ไม่ลบหรือแก้ให้อัตโนมัติ ถ้าเจอ ให้ตรวจสอบก่อน
-- ---------------------------------------------------------------------
do $$
declare
  r     record;
  n     int;
  total int := 0;
begin
  for r in
    select * from (values
      ('units', 'branch_id', 'branches'), ('branch_unit_types', 'branch_id', 'branches'),
      ('tenants', 'branch_id', 'branches'), ('floor_plans', 'branch_id', 'branches'),
      ('contracts', 'unit_id', 'units'), ('contracts', 'tenant_id', 'tenants'),
      ('contract_renewals', 'contract_id', 'contracts'), ('invoices', 'contract_id', 'contracts'),
      ('invoice_items', 'invoice_id', 'invoices'), ('payments', 'invoice_id', 'invoices'),
      ('deposit_transactions', 'contract_id', 'contracts'), ('deposit_transactions', 'invoice_id', 'invoices'),
      ('unit_placements', 'unit_id', 'units'), ('unit_placements', 'floor_plan_id', 'floor_plans'),
      ('plan_objects', 'floor_plan_id', 'floor_plans'),
      ('bookings', 'unit_id', 'units'), ('bookings', 'tenant_id', 'tenants')
    ) as v(tbl, col, ref)
  loop
    execute format(
      'select count(*) from public.%I a join public.%I b on b.id = a.%I where a.org_id <> b.org_id',
      r.tbl, r.ref, r.col) into n;
    if n > 0 then
      raise notice 'พบ % แถวใน %.% ที่อ้างถึง % ของกิจการอื่น', n, r.tbl, r.col, r.ref;
      total := total + n;
    end if;
  end loop;
  if total = 0 then
    raise notice 'ตรวจแล้ว ไม่พบข้อมูลข้ามกิจการ';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 0022_explicit_grants.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ให้สิทธิ์ใช้ตารางกับผู้ใช้ที่เข้าสู่ระบบอย่างชัดเจน
-- วิธีใช้: รันใน Supabase > SQL Editor (รันซ้ำได้ ไม่แก้ข้อมูล)
--
-- ปัญหา: Supabase project ใหม่ไม่ให้สิทธิ์ตารางใน public กับ role "authenticated" อัตโนมัติแล้ว
-- (ไฟล์ก่อนหน้านี้พึ่งสิทธิ์อัตโนมัตินั้น) เว็บจึงอ่านอะไรไม่ได้เลย: "permission denied for table app_users"
--
-- หลักการ
-- - ผู้ใช้ที่เข้าสู่ระบบ: อ่าน/เพิ่ม/แก้/ลบ ได้ทุกตารางและ view แต่กฎ RLS ยังจำกัดให้เห็นเฉพาะกิจการตัวเอง
--   และเฉพาะสิ่งที่ Owner/Staff ทำได้ (ไม่ให้ TRUNCATE ซึ่งข้าม RLS)
-- - คนที่ไม่ได้เข้าสู่ระบบ (anon): ไม่ได้สิทธิ์ตารางใดๆ (สมัคร/เข้าสู่ระบบผ่าน Supabase Auth ไม่ต้องใช้ตาราง)
-- - service_role (ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น เช่น สร้างบัญชีพนักงาน): ใช้ได้ทุกตาราง
-- - ตาราง/ฟังก์ชันที่สร้างในอนาคตได้สิทธิ์แบบเดียวกันอัตโนมัติ
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ตารางที่ anon ห้ามแตะ (ตามไฟล์ 0001) — ย้ำอีกครั้งเผื่อ project ให้สิทธิ์ไว้
revoke all on all tables in schema public from anon;

-- ฟังก์ชันที่แอปเรียก (rpc) และที่กฎ RLS / view ใช้
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'add_units', 'apply_invoice_tax', 'assert_owner', 'billing_cycle_months', 'create_branch', 'create_contract',
        'create_invoice', 'current_org_id', 'deposit_balance', 'end_contract', 'is_member', 'is_owner',
        'next_billing_period', 'next_doc_no', 'purge_branch', 'purge_preview', 'purge_tenant', 'record_deposit',
        'record_payment', 'renew_contract', 'save_floor_plan', 'save_floor_plan_v2', 'set_invoice_tax', 'today_th',
        'update_contract_core', 'void_invoice', 'void_payment'
      )
  loop
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

-- ของที่สร้างในอนาคต (โดย role ที่รันไฟล์นี้ ปกติคือ postgres)
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0023_revoke_truncate.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ถอนสิทธิ์ "ล้างทั้งตาราง" (TRUNCATE) จากผู้ใช้
-- วิธีใช้: รันใน Supabase > SQL Editor (รันซ้ำได้ ไม่แก้ข้อมูล)
--
-- Supabase ให้สิทธิ์ทุกอย่าง (ALL) กับ anon / authenticated เป็นค่าตั้งต้น ซึ่งรวม TRUNCATE
-- TRUNCATE ไม่ผ่านกฎแยกกิจการ (RLS) ถ้ามีทางเรียกได้ จะลบข้อมูลทุกกิจการในคำสั่งเดียว
-- ผู้ใช้ต้องการแค่ อ่าน/เพิ่ม/แก้/ลบ (ได้จาก 0022) จึงถอน TRUNCATE, REFERENCES, TRIGGER ออก
-- (service_role ฝั่งเซิร์ฟเวอร์ยังใช้ได้ทุกอย่าง)
-- =====================================================================

revoke truncate, references, trigger on all tables in schema public from authenticated, anon, public;

-- ตารางที่สร้างในอนาคตก็ไม่ได้สิทธิ์เหล่านี้
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated, anon, public;

-- ---------------------------------------------------------------------
-- 0024_staff_members.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ข้อมูลพนักงานเก็บในฐานข้อมูล แยกตามกิจการ (เดิมเก็บในเบราว์เซอร์ของเครื่องที่กรอก)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0023 แล้ว (รันซ้ำได้)
--
-- - 1 แถว = พนักงาน 1 คน (ประวัติ เงินเดือน OT เบิกล่วงหน้า ขาดลาสาย ประเมิน รูป) เก็บเป็น jsonb
-- - มีข้อมูลส่วนบุคคล (รูปบัตรประชาชน ที่อยู่ เงินเดือน): เห็น/แก้ได้เฉพาะ Owner ของกิจการนั้น
-- =====================================================================

create table if not exists public.staff_members (
  org_id     uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 3000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, id)
);
create index if not exists staff_members_org_idx on public.staff_members (org_id);

drop trigger if exists staff_members_updated_at on public.staff_members;
create trigger staff_members_updated_at before update on public.staff_members
  for each row execute function public.set_updated_at();

drop trigger if exists staff_members_audit on public.staff_members;
create trigger staff_members_audit after insert or update or delete on public.staff_members
  for each row execute function public.audit_trigger();

alter table public.staff_members enable row level security;

drop policy if exists staff_members_owner on public.staff_members;
drop policy if exists staff_members_org_only on public.staff_members;
create policy staff_members_owner on public.staff_members for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy staff_members_org_only on public.staff_members as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

revoke all on public.staff_members from anon, public;
grant select, insert, update, delete on public.staff_members to authenticated;
grant all on public.staff_members to service_role;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0025_categories_templates.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — แยกหมวดของให้เช่า + แม่แบบสัญญาของแต่ละกิจการ แยกตามหมวด
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0024 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (ยังไม่แยกหมวด และใช้แม่แบบสัญญาแบบเดิม)
--
-- 1) unit_types.category: ของแต่ละแบบอยู่หมวดไหน (หอพัก ที่จอดรถ ชุดและอุปกรณ์ ...)
--    หน้า "ของให้เช่า" ผังสถานที่ และแม่แบบสัญญา แยกตามหมวด ไม่ปนกัน
-- 2) floor_plans.category: ผังแต่ละผังเป็นของหมวดไหน (ผังหอพัก ผังลานจอด)
-- 3) contract_templates: เนื้อหาสัญญาของแต่ละกิจการ แยกตามหมวด และแยกสัญญารายเดือน / สัญญาเช่ารายวัน-ชั่วโมง (การจอง)
--    (เดิมเก็บใน settings ได้แค่ 2 แบบ ห้องเก็บของ / ที่จอดรถ)
-- 4) settings.deposit_months: เก็บเงินประกันกี่เดือน (ใช้เติมให้ตอนทำสัญญาใหม่)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) หมวดของประเภทของให้เช่า
-- ---------------------------------------------------------------------
alter table public.unit_types add column if not exists category text not null default 'storage';
alter table public.unit_types drop constraint if exists unit_types_category_check;
alter table public.unit_types add constraint unit_types_category_check
  check (category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'equipment', 'other'));

-- เดาหมวดของข้อมูลเดิมจากวิธีคิดราคา ชนิด และชื่อ (เจ้าของแก้ได้ในหน้าตั้งค่า)
update public.unit_types set category = case
    when rate_period in ('day', 'hour') and name ~ '(รถ|มอเตอร์ไซค์|จักรยาน)' then 'vehicle'
    when name ~ '(แผง|บูธ|ล็อก|ล็อค)' then 'market'
    when rate_period in ('day', 'hour') then 'equipment'
    when kind = 'parking' or name ~ 'จอด' then 'parking'
    when name ~ '(หอ|ห้องพัก|ห้องแอร์|ห้องพัดลม|อพาร์ต|คอนโด|บ้านเช่า|ห้องเช่า|แอร์|พัดลม)' then 'dorm'
    else 'storage'
  end
where category = 'storage';

-- ---------------------------------------------------------------------
-- 2) หมวดของผังสถานที่ (null = ยังไม่ระบุ แสดงทุกหมวด)
-- ---------------------------------------------------------------------
alter table public.floor_plans add column if not exists category text;
alter table public.floor_plans drop constraint if exists floor_plans_category_check;
alter table public.floor_plans add constraint floor_plans_category_check
  check (category is null or category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'equipment', 'other'));

-- ผังเดิม: ใช้หมวดที่มีของวางอยู่บนผังมากที่สุด
update public.floor_plans fp set category = pick.category
from (
  select distinct on (p.floor_plan_id) p.floor_plan_id, t.category
  from public.unit_placements p
  join public.units u on u.id = p.unit_id
  join public.unit_types t on t.org_id = u.org_id and t.code = u.unit_type_code
  group by p.floor_plan_id, t.category
  order by p.floor_plan_id, count(*) desc, t.category
) pick
where pick.floor_plan_id = fp.id and fp.category is null;

-- ชื่อผังซ้ำกันได้ถ้าอยู่คนละหมวด (เช่น "ชั้น 1" ของหอพัก กับ "ชั้น 1" ของลานจอด)
drop index if exists public.floor_plans_branch_name_key;
create unique index floor_plans_branch_name_key
  on public.floor_plans (branch_id, coalesce(category, ''), lower(trim(name)));

-- ---------------------------------------------------------------------
-- 3) แม่แบบสัญญาของแต่ละกิจการ แยกตามหมวด
-- ---------------------------------------------------------------------
create table if not exists public.contract_templates (
  org_id     uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  category   text not null check (category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'equipment', 'other')),
  -- month = สัญญาเช่ารายเดือน · short = สัญญาเช่ารายวัน/ชั่วโมง (พิมพ์จากการจอง)
  period     text not null default 'month' check (period in ('month', 'short')),
  body       text not null check (length(body) between 1 and 100000),
  updated_at timestamptz not null default now(),
  primary key (org_id, category, period)
);

drop trigger if exists contract_templates_updated_at on public.contract_templates;
create trigger contract_templates_updated_at before update on public.contract_templates
  for each row execute function public.set_updated_at();

drop trigger if exists contract_templates_audit on public.contract_templates;
create trigger contract_templates_audit after insert or update or delete on public.contract_templates
  for each row execute function public.audit_trigger();

alter table public.contract_templates enable row level security;

drop policy if exists contract_templates_select on public.contract_templates;
drop policy if exists contract_templates_owner on public.contract_templates;
drop policy if exists contract_templates_org_only on public.contract_templates;
-- ทุกคนในกิจการอ่านได้ (พนักงานต้องพิมพ์สัญญา) · แก้ได้เฉพาะ Owner
create policy contract_templates_select on public.contract_templates for select to authenticated
  using (public.is_member());
create policy contract_templates_owner on public.contract_templates for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy contract_templates_org_only on public.contract_templates as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

revoke all on public.contract_templates from anon, public;
grant select, insert, update, delete on public.contract_templates to authenticated;
grant all on public.contract_templates to service_role;

-- ย้ายแม่แบบที่เคยแก้ไว้ใน settings มาเป็นของหมวดนั้น (ของเดิมยังอยู่ ไม่ลบ)
insert into public.contract_templates (org_id, category, body)
select org_id, 'storage', contract_template_storage from public.settings
where nullif(trim(contract_template_storage), '') is not null
on conflict (org_id, category, period) do nothing;
insert into public.contract_templates (org_id, category, body)
select org_id, 'parking', contract_template_parking from public.settings
where nullif(trim(contract_template_parking), '') is not null
on conflict (org_id, category, period) do nothing;

-- ---------------------------------------------------------------------
-- 4) เงินประกันกี่เดือน (ค่าตั้งต้นตอนทำสัญญาใหม่)
-- ---------------------------------------------------------------------
alter table public.settings add column if not exists deposit_months smallint not null default 1;
alter table public.settings drop constraint if exists settings_deposit_months_check;
alter table public.settings add constraint settings_deposit_months_check check (deposit_months between 0 and 12);

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0026_owner_accounts.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ปิดการสมัครเอง: บัญชีเจ้าของกิจการสร้างโดยผู้ดูแลระบบเท่านั้น
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0025 แล้ว (รันซ้ำได้)
--
-- 1) สมัครผ่านหน้าเว็บ/API (metadata kepz_signup) จะไม่สร้างกิจการให้อีก
--    ใครสมัครได้ก็เข้าระบบไม่ได้ (ไม่มีบัญชีใน app_users)
--    ปิดการสมัครที่ Supabase ด้วย: Authentication > Sign In / Providers > ปิด "Allow new users to sign up"
-- 2) เพิ่มบัญชีเจ้าของกิจการใหม่ (ผู้ดูแลระบบทำเอง 2 ขั้น)
--    ขั้น 1: Supabase > Authentication > Users > Add user > Create new user
--            ใส่อีเมล + รหัสผ่าน และติ๊ก "Auto Confirm User"
--    ขั้น 2: SQL Editor รัน
--            select public.kepz_add_owner('อีเมลที่สร้าง', 'ชื่อกิจการ', 'ชื่อเจ้าของ');
--    เจ้าของเข้าสู่ระบบครั้งแรกแล้วจะไปหน้าตั้งค่ากิจการเอง
-- 3) บัญชีพนักงาน: เจ้าของกิจการสร้างเองในหน้า "ผู้ใช้งาน" เหมือนเดิม
--
-- กลับมาเปิดสมัครเองภายหลัง: รันส่วน handle_new_auth_user ใน 0019_multi_tenant.sql ซ้ำ
-- แล้วตั้ง SIGNUP_OPEN = true ใน src/lib/features.ts
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) บัญชีใหม่ใน auth.users ไม่สร้างกิจการเองอีก
-- ---------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- ปิดการสมัครเอง: เจ้าของกิจการสร้างด้วย kepz_add_owner, พนักงานเจ้าของสร้างจากในแอป
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2) ผู้ดูแลระบบเพิ่มเจ้าของกิจการ (สร้างกิจการใหม่ให้บัญชีที่มีอยู่ใน auth.users)
--    เรียกได้จาก SQL Editor เท่านั้น (ผู้ใช้ในแอปและคนที่ไม่ได้ล็อกอินเรียกไม่ได้)
-- ---------------------------------------------------------------------
create or replace function public.kepz_add_owner(
  p_email text,
  p_business_name text default null,
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user  uuid;
  v_email text;
  v_org   uuid;
  v_name  text := coalesce(nullif(trim(p_business_name), ''), 'กิจการของฉัน');
begin
  select id, email into v_user, v_email from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    raise exception 'ไม่พบบัญชี % — สร้างที่ Authentication > Users > Add user ก่อน แล้วรันคำสั่งนี้อีกครั้ง', p_email;
  end if;
  if exists (select 1 from public.app_users where user_id = v_user) then
    raise exception 'บัญชี % มีกิจการอยู่แล้ว (สร้างซ้ำไม่ได้)', v_email;
  end if;

  insert into public.orgs (name) values (v_name) returning id into v_org;
  insert into public.app_users (user_id, org_id, role, display_name, email, is_active)
  values (v_user, v_org, 'owner', coalesce(nullif(trim(p_display_name), ''), v_email), v_email, true);
  insert into public.settings (org_id, business_name, lessor_name) values (v_org, v_name, v_name);
  insert into public.doc_watermark (org_id) values (v_org) on conflict do nothing;
  -- ค่าตั้งต้นชั่วคราว: หน้าตั้งค่ากิจการครั้งแรกจะแทนที่ด้วยของที่เจ้าของเลือก
  insert into public.unit_types (org_id, code, name, kind, size_label, code_prefix, default_monthly_price, sort_order) values
    (v_org, 'S',       'ห้องเล็ก',  'storage', null, 'S', 1600, 1),
    (v_org, 'M',       'ห้องกลาง', 'storage', null, 'M', 2500, 2),
    (v_org, 'L',       'ห้องใหญ่',  'storage', null, 'L', 4000, 3),
    (v_org, 'PARKING', 'ที่จอดรถ',  'parking', null, 'P', 1500, 4);
  update public.unit_types set category = 'parking' where org_id = v_org and kind = 'parking';
  return v_org;
end;
$$;
revoke all on function public.kepz_add_owner(text, text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0027_expenses.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — รายจ่าย (เงินออก) แยกตามสาขาและตามห้อง/ของแต่ละชิ้น
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0026 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- หลักการ
-- 1) รายจ่าย 1 รายการ = จ่ายเงินครั้งหนึ่ง ของสาขาหนึ่ง
--    ระบุห้อง/ของ (unit_id) ได้ ถ้าเป็นค่าใช้จ่ายของห้องนั้นโดยเฉพาะ
--    ไม่ระบุห้อง = ค่าใช้จ่ายรวมของสาขา (เช่น ค่าเช่าที่ ค่าไฟส่วนกลาง เงินเดือนคนดูแล)
-- 2) หมวด (category) เป็นข้อความที่กิจการตั้งเอง แอปมีหมวดแนะนำให้เลือก
--    กิจการแต่ละแห่งทำธุรกิจต่างกัน จึงไม่มีรายการหมวดกลางร่วมกัน
-- 3) รายจ่ายประจำ (expense_plans) เช่น ค่าเช่าที่ที่ต้องจ่ายเจ้าของที่ทุกเดือน
--    แอปเตือนเมื่อถึงกำหนด กด "จ่ายแล้ว" = สร้างรายจ่ายของเดือนนั้น (เดือนละครั้ง ไม่ซ้ำ)
-- 4) เห็นและแก้ได้เฉพาะ Owner ของกิจการนั้น (ข้อมูลการเงิน) · กิจการอื่นมองไม่เห็นเด็ดขาด
-- =====================================================================

-- ---------------------------------------------------------------------
-- รายจ่ายประจำ
-- ---------------------------------------------------------------------
create table if not exists public.expense_plans (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  branch_id     uuid not null references public.branches (id) on delete cascade,
  unit_id       uuid references public.units (id) on delete cascade,
  category      text not null check (length(trim(category)) between 1 and 40),
  amount        numeric(12,2) not null check (amount > 0),
  -- จ่ายทุกวันที่เท่าไรของเดือน (เดือนที่สั้นกว่า = วันสุดท้ายของเดือน)
  day_of_month  int not null default 1 check (day_of_month between 1 and 31),
  -- เดือนแรกและเดือนสุดท้ายที่ต้องจ่าย (วันที่ 1 ของเดือน) · ไม่มีเดือนสุดท้าย = จ่ายไปเรื่อยๆ
  start_month   date not null default date_trunc('month', public.today_th())::date,
  end_month     date,
  is_active     boolean not null default true,
  note          text check (note is null or length(note) <= 300),
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (extract(day from start_month) = 1),
  check (end_month is null or (extract(day from end_month) = 1 and end_month >= start_month))
);

create index if not exists expense_plans_org_idx on public.expense_plans (org_id);
create index if not exists expense_plans_branch_idx on public.expense_plans (branch_id);

-- ---------------------------------------------------------------------
-- รายจ่าย
-- ---------------------------------------------------------------------
create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  branch_id   uuid not null references public.branches (id) on delete cascade,
  -- ห้อง/ของถูกลบ: รายจ่ายยังอยู่ นับเป็นของสาขา
  unit_id     uuid references public.units (id) on delete set null,
  category    text not null check (length(trim(category)) between 1 and 40),
  amount      numeric(12,2) not null check (amount > 0),
  paid_on     date not null default public.today_th(),
  method      text not null default 'cash' check (method in ('cash', 'transfer', 'credit_card', 'other')),
  note        text check (note is null or length(note) <= 300),
  -- มาจากรายจ่ายประจำของเดือนไหน (วันที่ 1 ของเดือน)
  plan_id     uuid references public.expense_plans (id) on delete set null,
  period      date check (period is null or extract(day from period) = 1),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- รายจ่ายประจำ 1 รายการ จ่ายได้เดือนละครั้ง
create unique index if not exists expenses_plan_period_key on public.expenses (plan_id, period) where plan_id is not null;
create index if not exists expenses_org_paid_idx on public.expenses (org_id, paid_on);
create index if not exists expenses_branch_paid_idx on public.expenses (branch_id, paid_on);
create index if not exists expenses_unit_idx on public.expenses (unit_id) where unit_id is not null;

drop trigger if exists expense_plans_updated_at on public.expense_plans;
create trigger expense_plans_updated_at before update on public.expense_plans
  for each row execute function public.set_updated_at();
drop trigger if exists expenses_updated_at on public.expenses;
create trigger expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- สาขา ห้อง และรายจ่ายประจำที่อ้างถึง ต้องเป็นของกิจการเดียวกัน
-- (foreign key ไม่ผ่านกฎแยกกิจการ ถ้าไม่ตรวจ จะอ้างถึงสาขาของกิจการอื่นได้ทั้งที่มองไม่เห็น)
-- ---------------------------------------------------------------------
create or replace function public.expense_plans_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.org_id <> old.org_id then
    raise exception 'ย้ายรายจ่ายไปกิจการอื่นไม่ได้';
  end if;
  if tg_op = 'INSERT' or new.branch_id <> old.branch_id or new.unit_id is distinct from old.unit_id then
    if not exists (select 1 from public.branches where id = new.branch_id and org_id = new.org_id) then
      raise exception 'ไม่พบสาขานี้ในกิจการของคุณ';
    end if;
    if new.unit_id is not null
       and not exists (select 1 from public.units where id = new.unit_id and org_id = new.org_id and branch_id = new.branch_id) then
      raise exception 'ไม่พบห้องหรือของชิ้นนี้ในสาขาที่เลือก';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists expense_plans_guard on public.expense_plans;
create trigger expense_plans_guard before insert or update on public.expense_plans
  for each row execute function public.expense_plans_guard();

create or replace function public.expenses_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.org_id <> old.org_id then
    raise exception 'ย้ายรายจ่ายไปกิจการอื่นไม่ได้';
  end if;
  if tg_op = 'INSERT' or new.branch_id <> old.branch_id or new.unit_id is distinct from old.unit_id then
    if not exists (select 1 from public.branches where id = new.branch_id and org_id = new.org_id) then
      raise exception 'ไม่พบสาขานี้ในกิจการของคุณ';
    end if;
    if new.unit_id is not null
       and not exists (select 1 from public.units where id = new.unit_id and org_id = new.org_id and branch_id = new.branch_id) then
      raise exception 'ไม่พบห้องหรือของชิ้นนี้ในสาขาที่เลือก';
    end if;
  end if;
  if new.plan_id is not null and (tg_op = 'INSERT' or new.plan_id is distinct from old.plan_id) then
    if not exists (select 1 from public.expense_plans where id = new.plan_id and org_id = new.org_id) then
      raise exception 'ไม่พบรายจ่ายประจำนี้ในกิจการของคุณ';
    end if;
    if new.period is null then
      raise exception 'ต้องระบุเดือนของรายจ่ายประจำ';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_guard on public.expenses;
create trigger expenses_guard before insert or update on public.expenses
  for each row execute function public.expenses_guard();

drop trigger if exists expense_plans_audit on public.expense_plans;
create trigger expense_plans_audit after insert or update or delete on public.expense_plans
  for each row execute function public.audit_trigger();
drop trigger if exists expenses_audit on public.expenses;
create trigger expenses_audit after insert or update or delete on public.expenses
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- สิทธิ์: เฉพาะ Owner ของกิจการนั้น · เห็นเฉพาะกิจการตัวเอง
-- ---------------------------------------------------------------------
alter table public.expense_plans enable row level security;
alter table public.expenses enable row level security;

drop policy if exists expense_plans_select on public.expense_plans;
drop policy if exists expense_plans_insert on public.expense_plans;
drop policy if exists expense_plans_update on public.expense_plans;
drop policy if exists expense_plans_delete on public.expense_plans;
drop policy if exists expense_plans_org_only on public.expense_plans;
create policy expense_plans_select on public.expense_plans for select to authenticated using (public.is_owner());
create policy expense_plans_insert on public.expense_plans for insert to authenticated with check (public.is_owner());
create policy expense_plans_update on public.expense_plans for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy expense_plans_delete on public.expense_plans for delete to authenticated using (public.is_owner());
create policy expense_plans_org_only on public.expense_plans as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

drop policy if exists expenses_select on public.expenses;
drop policy if exists expenses_insert on public.expenses;
drop policy if exists expenses_update on public.expenses;
drop policy if exists expenses_delete on public.expenses;
drop policy if exists expenses_org_only on public.expenses;
create policy expenses_select on public.expenses for select to authenticated using (public.is_owner());
create policy expenses_insert on public.expenses for insert to authenticated with check (public.is_owner());
create policy expenses_update on public.expenses for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy expenses_delete on public.expenses for delete to authenticated using (public.is_owner());
create policy expenses_org_only on public.expenses as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());

revoke all on public.expense_plans from anon, public;
revoke all on public.expenses from anon, public;
grant select, insert, update, delete on public.expense_plans to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant all on public.expense_plans to service_role;
grant all on public.expenses to service_role;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0028_billing_meters_moveout.sql
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- 0029_remove_hourly.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — ตัดการเช่ารายชั่วโมงออก (เหลือ รายเดือน / รายวัน)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0028 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- 1) ยังมีการจองรายชั่วโมงที่ยังไม่ปิด (จองไว้ / ส่งของแล้ว) = หยุด ไม่เปลี่ยนอะไร
--    ให้รับของคืนหรือยกเลิกการจองนั้นในหน้าเว็บก่อน แล้วรันไฟล์นี้ใหม่
-- 2) ประเภทของที่คิดราคาต่อชั่วโมง เปลี่ยนเป็นต่อวัน
--    ราคา มัดจำ และค่าปรับคืนช้าเดิมเป็นตัวเลขต่อชั่วโมง ไม่ได้คูณให้
--    → ตั้งราคาต่อวันใหม่ที่หน้าการจอง > "ราคาและค่าปรับ" และราคาของแต่ละสาขา
--    (ไฟล์นี้แสดงรายชื่อประเภทที่เปลี่ยนในแท็บ Messages / Notices)
-- 3) ประเภทของตั้งได้แค่ รายเดือน / รายวัน · การจองใหม่เป็นรายวันเท่านั้น
-- 4) การจองรายชั่วโมงที่ปิดไปแล้วเก็บไว้ตามเดิม เป็นเอกสารการเงิน ไม่แก้ย้อนหลัง
-- =====================================================================

do $$
declare
  v_open text;
  v_types text;
begin
  select string_agg(booking_no, ', ' order by booking_no) into v_open
  from public.bookings
  where rate_period = 'hour' and status in ('reserved', 'out');
  if v_open is not null then
    raise exception 'ยังมีการจองรายชั่วโมงที่ยังไม่ปิด: % · รับของคืนหรือยกเลิกก่อน แล้วรันไฟล์นี้ใหม่', v_open;
  end if;

  select string_agg(name, ', ' order by name) into v_types
  from public.unit_types
  where rate_period = 'hour';
  if v_types is not null then
    raise notice 'เปลี่ยนเป็นรายวันแล้ว กรุณาตั้งราคา/ค่าปรับต่อวันใหม่: %', v_types;
  end if;
end;
$$;

update public.unit_types set rate_period = 'day' where rate_period = 'hour';

alter table public.unit_types drop constraint if exists unit_types_rate_period_check;
alter table public.unit_types add constraint unit_types_rate_period_check check (rate_period in ('month', 'day'));

-- การจองใหม่ (และการจองที่ยังไม่ปิด) ต้องเป็นรายวัน
-- ไม่ใช้ check constraint เพราะการจองรายชั่วโมงเก่าที่ปิดแล้วต้องเก็บไว้ได้
create or replace function public.bookings_day_only()
returns trigger
language plpgsql
as $$
begin
  if new.rate_period <> 'day' and (tg_op = 'INSERT' or new.rate_period is distinct from old.rate_period) then
    raise exception 'การจองคิดราคารายวันเท่านั้น (ยกเลิกการเช่ารายชั่วโมงแล้ว)';
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_day_only on public.bookings;
create trigger bookings_day_only before insert or update on public.bookings
  for each row execute function public.bookings_day_only();

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0030_booking_payments.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — บันทึกการรับ/คืนเงินของการจองทีละครั้ง พร้อมวิธีรับเงิน
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0029 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- เดิมการจองเก็บเงินเป็นยอดรวม (received_amount / extra_received / refund_amount) ไม่รู้ว่ารับวันไหน ด้วยวิธีไหน
-- ตารางนี้เก็บทุกครั้งที่รับหรือคืนเงิน: ตอนจอง ตอนส่งของ รับเพิ่ม เก็บเพิ่มตอนคืนของ และคืนเงิน
--   kind = receive (รับค่าเช่า/มัดจำ) · extra (เก็บเพิ่มตอนคืนของ) · refund (คืนเงินผู้เช่า)
-- ยอดรวมในตาราง bookings ยังใช้เหมือนเดิม (รายงานรายได้ไม่เปลี่ยน) ตารางนี้ใช้แยกวิธีรับเงิน
-- เป็นเอกสารการเงิน: เพิ่มได้ แก้/ลบไม่ได้ · การจองก่อนรันไฟล์นี้ไม่มีรายการ (แสดงเป็น "ไม่ระบุวิธี")
-- =====================================================================

create table if not exists public.booking_payments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  kind        text not null check (kind in ('receive', 'extra', 'refund')),
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null check (method in ('transfer', 'cash', 'credit_card')),
  paid_on     date not null default (now() at time zone 'Asia/Bangkok')::date,
  created_at  timestamptz not null default now()
);
create index if not exists booking_payments_booking_idx on public.booking_payments (booking_id);
create index if not exists booking_payments_paid_on_idx on public.booking_payments (org_id, paid_on);

create or replace function public.booking_payments_guard()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.bookings where id = new.booking_id and org_id = new.org_id) then
    raise exception 'ไม่พบการจองนี้ในกิจการของคุณ';
  end if;
  return new;
end;
$$;
drop trigger if exists booking_payments_guard on public.booking_payments;
create trigger booking_payments_guard before insert or update on public.booking_payments
  for each row execute function public.booking_payments_guard();

drop trigger if exists booking_payments_audit on public.booking_payments;
create trigger booking_payments_audit after insert or update or delete on public.booking_payments
  for each row execute function public.audit_trigger();

alter table public.booking_payments enable row level security;
drop policy if exists booking_payments_select on public.booking_payments;
drop policy if exists booking_payments_insert on public.booking_payments;
drop policy if exists booking_payments_org_only on public.booking_payments;
-- พนักงานรับเงินจากการจองได้ (เหมือนสิทธิ์แก้การจอง) · ไม่มีสิทธิ์แก้/ลบ
create policy booking_payments_select on public.booking_payments for select to authenticated using (public.is_member());
create policy booking_payments_insert on public.booking_payments for insert to authenticated with check (public.is_member());
create policy booking_payments_org_only on public.booking_payments as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.booking_payments from anon, public;
grant select, insert on public.booking_payments to authenticated;
grant all on public.booking_payments to service_role;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0031_move_outs_guard.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Kepz — กันการอ้างข้อมูลข้ามกิจการในตารางย้ายออก (move_outs)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0030 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- พบจากชุดทดสอบแยกกิจการ (npm run test:db): move_outs ไม่มีตัวตรวจแบบตารางอื่น
-- เจ้าของกิจการหนึ่งจึงแก้แถวย้ายออกของตัวเองให้ชี้ไปใบวางบิล/สัญญาของอีกกิจการได้
-- (อ่านข้อมูลของอีกกิจการไม่ได้ เพราะ RLS ของ invoices/contracts ยังกันอยู่ แต่ข้อมูลอ้างข้ามกิจการต้องไม่เกิดขึ้นเลย)
-- ตัวตรวจนี้: สัญญาและบิลสุดท้ายต้องอยู่ในกิจการเดียวกัน บิลสุดท้ายต้องเป็นของสัญญานั้น และย้ายแถวไปสัญญา/กิจการอื่นไม่ได้
-- =====================================================================

create or replace function public.move_outs_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and (new.org_id <> old.org_id or new.contract_id <> old.contract_id) then
    raise exception 'ย้ายข้อมูลการย้ายออกไปสัญญาหรือกิจการอื่นไม่ได้';
  end if;
  if not exists (select 1 from public.contracts where id = new.contract_id and org_id = new.org_id) then
    raise exception 'ไม่พบสัญญานี้ในกิจการของคุณ';
  end if;
  if new.final_invoice_id is not null
     and (tg_op = 'INSERT' or new.final_invoice_id is distinct from old.final_invoice_id)
     and not exists (
       select 1 from public.invoices
       where id = new.final_invoice_id and org_id = new.org_id and contract_id = new.contract_id
     ) then
    raise exception 'ไม่พบใบวางบิลนี้ในสัญญานี้';
  end if;
  return new;
end;
$$;

drop trigger if exists move_outs_guard on public.move_outs;
create trigger move_outs_guard before insert or update on public.move_outs
  for each row execute function public.move_outs_guard();

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0032_places_things.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Kepz — แยก "สถานที่" กับ "สิ่งของ" + เก็บค่าเช่ารายวันของสถานที่
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0031 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- 1) หมวดใหม่ของสิ่งของ: clothing (เสื้อผ้า/ชุด) และ jewelry (เครื่องประดับ)
--    ของเดิมในหมวด "ชุดและอุปกรณ์" ที่ชื่อเป็นชุด/เครื่องประดับ ย้ายเข้าหมวดใหม่ให้
-- 2) daily_fees: ค่าเช่ารายวันของสถานที่ (แผงตลาด ที่จอดรถรายวัน ...)
--    เลือกแผง → ชื่อคนเช่า → รับเงิน → ได้ใบเสร็จ · ไม่มีส่งของ/รับคืน/ค่าปรับ
--    เลขที่ใช้ชุดเดียวกับใบเสร็จค่าเช่า (next_doc_no('receipt')) · สาขาตั้งตามแผงอัตโนมัติ
--    เป็นเอกสารการเงิน: เพิ่มได้ ยกเลิกได้ (ใส่เหตุผล) แก้/ลบไม่ได้
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) หมวดใหม่
-- ---------------------------------------------------------------------
alter table public.unit_types drop constraint if exists unit_types_category_check;
alter table public.unit_types add constraint unit_types_category_check
  check (category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other'));

alter table public.floor_plans drop constraint if exists floor_plans_category_check;
alter table public.floor_plans add constraint floor_plans_category_check
  check (category is null or category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other'));

-- สัญญาของหมวดใหม่ (เช่าชุด / เครื่องประดับ รายวัน)
alter table public.contract_templates drop constraint if exists contract_templates_category_check;
alter table public.contract_templates add constraint contract_templates_category_check
  check (category in ('storage', 'dorm', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other'));

update public.unit_types set category = 'jewelry'
where category = 'equipment' and name ~ '(เครื่องประดับ|แหวน|สร้อย|ต่างหู|กำไล|เพชร|ทอง|มงกุฎ)';
update public.unit_types set category = 'clothing'
where category = 'equipment' and name ~ '(ชุด|เสื้อ|เดรส|ราตรี|เจ้าสาว|กางเกง|กระโปรง|สูท|คอสเพลย์)';

-- ---------------------------------------------------------------------
-- 2) ค่าเช่ารายวันของสถานที่
-- ---------------------------------------------------------------------
create table if not exists public.daily_fees (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.current_org_id() references public.orgs (id) on delete cascade,
  receipt_no  text not null default '',
  unit_id     uuid not null references public.units (id) on delete restrict,
  branch_id   uuid references public.branches (id) on delete restrict,
  fee_date    date not null default (now() at time zone 'Asia/Bangkok')::date,
  payer_name  text not null check (length(trim(payer_name)) between 1 and 120),
  payer_phone text check (payer_phone is null or length(payer_phone) <= 30),
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null check (method in ('transfer', 'cash', 'credit_card')),
  note        text check (note is null or length(note) <= 500),
  is_void     boolean not null default false,
  void_reason text,
  voided_at   timestamptz,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  check (is_void = (voided_at is not null))
);
create unique index if not exists daily_fees_org_no_key on public.daily_fees (org_id, receipt_no);
create index if not exists daily_fees_date_idx on public.daily_fees (org_id, fee_date);
create index if not exists daily_fees_unit_idx on public.daily_fees (unit_id, fee_date);

create or replace function public.daily_fees_guard()
returns trigger
language plpgsql
as $$
declare
  v_branch uuid;
begin
  if tg_op = 'INSERT' then
    select branch_id into v_branch from public.units where id = new.unit_id and org_id = new.org_id;
    if not found then
      raise exception 'ไม่พบแผง/ห้องนี้ในกิจการของคุณ';
    end if;
    new.branch_id := v_branch;
    new.is_void := false;
    new.void_reason := null;
    new.voided_at := null;
    new.created_by := auth.uid();
    new.created_at := now();
    -- เลขใบเสร็จออกโดยฐานข้อมูลเสมอ (ใช้ชุดเดียวกับใบเสร็จรายเดือน) ผู้ใช้กำหนดเองไม่ได้
    new.receipt_no := public.next_doc_no('receipt');
    return new;
  end if;

  -- แก้ได้อย่างเดียว: ยกเลิกใบเสร็จ (ยกเลิกแล้วกลับคืนไม่ได้)
  if old.is_void then
    raise exception 'ใบเสร็จนี้ยกเลิกไปแล้ว';
  end if;
  if new.receipt_no <> old.receipt_no or new.org_id <> old.org_id or new.unit_id <> old.unit_id
     or new.branch_id is distinct from old.branch_id or new.fee_date <> old.fee_date
     or new.payer_name <> old.payer_name or new.payer_phone is distinct from old.payer_phone
     or new.amount <> old.amount or new.method <> old.method or new.note is distinct from old.note
     or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
    raise exception 'แก้ไขใบเสร็จค่าเช่ารายวันไม่ได้ ถ้าบันทึกผิดให้ยกเลิกแล้วบันทึกใหม่';
  end if;
  if not new.is_void then
    return new;
  end if;
  if length(trim(coalesce(new.void_reason, ''))) = 0 then
    raise exception 'กรุณาระบุเหตุผลที่ยกเลิก';
  end if;
  new.voided_at := now();
  return new;
end;
$$;
drop trigger if exists daily_fees_guard on public.daily_fees;
create trigger daily_fees_guard before insert or update on public.daily_fees
  for each row execute function public.daily_fees_guard();

drop trigger if exists daily_fees_audit on public.daily_fees;
create trigger daily_fees_audit after insert or update or delete on public.daily_fees
  for each row execute function public.audit_trigger();

alter table public.daily_fees enable row level security;
drop policy if exists daily_fees_select on public.daily_fees;
drop policy if exists daily_fees_insert on public.daily_fees;
drop policy if exists daily_fees_update on public.daily_fees;
drop policy if exists daily_fees_org_only on public.daily_fees;
-- ทุกคนในกิจการเก็บเงินได้ · ยกเลิกใบเสร็จได้เฉพาะเจ้าของ · ลบไม่ได้
create policy daily_fees_select on public.daily_fees for select to authenticated using (public.is_member());
create policy daily_fees_insert on public.daily_fees for insert to authenticated with check (public.is_member());
create policy daily_fees_update on public.daily_fees for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy daily_fees_org_only on public.daily_fees as restrictive for all to authenticated
  using (org_id = public.current_org_id()) with check (org_id = public.current_org_id());
revoke all on public.daily_fees from anon, public;
grant select, insert, update on public.daily_fees to authenticated;
grant all on public.daily_fees to service_role;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 0033_clause_contracts.sql
-- ---------------------------------------------------------------------

-- =====================================================================
-- Kepz — สัญญาแบบเลือกข้อ: เลิกใช้สัญญาตั้งต้นรุ่นเก่า
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0032 แล้ว (รันซ้ำได้)
--
-- สัญญาตั้งต้นรุ่นเก่าที่หน้าตั้งค่าครั้งแรกบันทึกไว้ให้ทุกกิจการ ถูกแทนด้วยสัญญาแบบเลือกข้อแล้ว
-- 1) ลบแถวใน contract_templates ที่ยังเป็นข้อความตั้งต้นรุ่นเก่าตรงตัว (ไม่ได้แก้เลย)
--    กิจการนั้นจะใช้สัญญาตั้งต้นแบบใหม่ทันที · สัญญาที่กิจการแก้เองแล้วเก็บไว้ตามเดิม
-- 2) ล้างข้อความเดียวกันในช่องเก่าของ settings (contract_template_storage / _parking)
-- 3) ลบเฉพาะ "ข้อความสัญญา" ออกจากประวัติการแก้ไข (audit_logs) ของแถวเหล่านั้น แถวประวัติยังอยู่
--
-- เทียบด้วยลายนิ้วมือ SHA-256 ของข้อความ (เปลี่ยน \r\n เป็น \n แล้วตัดช่องว่างหัวท้าย)
-- ไฟล์นี้ไม่มีเนื้อหาสัญญาเดิม · รายการเดียวกับ src/lib/contract-retired.ts
-- =====================================================================

create or replace function pg_temp.kepz_tpl_hash(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else encode(sha256(convert_to(btrim(replace(p, E'\r', ''), E' \n\t'), 'UTF8')), 'hex') end;
$$;

drop table if exists pg_temp.kepz_retired_templates;
create temp table kepz_retired_templates (h text primary key);
insert into kepz_retired_templates (h) values
  ('0722d5563f97414c76bffe02386dbde084e6303ef58731b9bee9f6c67e49663e'),
  ('1006b2e120e175002be604b54db0dd10c94f6b92a338a44056e1b514fec2ecfa'),
  ('1013f3371bf54c9b4940ccd1d313cc14ee8a45cb49f0cd2a2b7bea384711bc4e'),
  ('1209fa42b11c34db98e77a045b14b0f406ce2b929d9290295d1652f02378bfaf'),
  ('1a4c2c24dd95c3483ae33f36d6699591afb1ef543e9e9b1bb1f3e65780c56e28'),
  ('20c017cf570dad990fc90c54476e665a05a048fee084e65439148816ca770ad9'),
  ('2160903e0d19f8c59018136bbdb21d5264ded47ac2cfb0a5c2ff0c2fa0acee68'),
  ('24e79e6732fb22800354cfedf0eec17f3574c18daad0562e3a96a471cc2af969'),
  ('2d11031b8ec375c6356832af1c12e222b59bb9123571bd1d9a628d44220425e1'),
  ('30640881fb14292fa0e57afab38aaecd75b5f13f9cf531d55d9ca0916cb80104'),
  ('3f5a917a14d593da3bd7da48f3ab70b4d4e297acb79c49e41e65cfca1a077a4b'),
  ('400d0f1250a03acd31c1b27a539b434b06b0dd67c104c855949db2a6cce71092'),
  ('43abf66b0b5ebcc64420e87a21af222d7bf8395c9aa1d879b884ae5b9871a695'),
  ('65b85b48e46a928f1adc0104573c5c8ca317591e141ee66281e92f0fbae3b9fc'),
  ('6ab24b7867156825119dd4a0b6bc4826c5beae0d30b026ffdee71f7e21fe5f5d'),
  ('72b11febd6c8434b105f701cabb1d12381d1418221da609544863fea67a3973a'),
  ('7323a2508fabccf10e892cb089f30add5233b2ac4a08ae523fa84ea3d36cd80b'),
  ('817ac240ab81b5dba44397ea5934e76a4a5b7d5874d18c9cbfabdf276bb5e668'),
  ('81e88d864963ce8f48827666dfad993f9d6d5c40a1fe13e0f5d53b886e102be1'),
  ('9a0fc0ffbedadfe2ccae2f6e925635f58b05f67b47b87690b00fccde625d6f26'),
  ('c132f94cc4ee83c8357a9d20b49beae83cfb7e898716598bd10f852c33572d6f'),
  ('c8779db1b4136200f582764d0981e9c27c2161bc104e1a5143006e1d415a288e'),
  ('d33c11a76b034f04a4188e469937eb8ef09513bb08519890bdfec1c3b3a58521'),
  ('d6273b90532a9edf88b8ced7e958be1fadd8d6a6007df49d61576076176305ab'),
  ('defcab23ea5d3dedf09df4b5639c8a8a3d5ac816cd687782f8258c434b2d8104'),
  ('e432458ffc2eb604d0a2bc6c751d717ba2e6814e64db6b3b7d320dadcac8cab5'),
  ('ecc5a136354be1dfdbd47a31138b06d43df919e223f7ab762c5f8244d324f480'),
  ('fa274121ce9fee65f73ba1dba58cb36165776396fd668242e1930eba862fd9ec')
on conflict do nothing;

-- 1) สัญญาที่ยังเป็นข้อความตั้งต้นรุ่นเก่า
delete from public.contract_templates t
where pg_temp.kepz_tpl_hash(t.body) in (select h from kepz_retired_templates);

-- 2) ช่องเก่าใน settings
update public.settings set contract_template_storage = null
where pg_temp.kepz_tpl_hash(contract_template_storage) in (select h from kepz_retired_templates);
update public.settings set contract_template_parking = null
where pg_temp.kepz_tpl_hash(contract_template_parking) in (select h from kepz_retired_templates);

-- 3) ข้อความสัญญารุ่นเก่าในประวัติการแก้ไข
update public.audit_logs
set old_data = case when pg_temp.kepz_tpl_hash(old_data ->> 'body') in (select h from kepz_retired_templates)
                    then old_data - 'body' else old_data end,
    new_data = case when pg_temp.kepz_tpl_hash(new_data ->> 'body') in (select h from kepz_retired_templates)
                    then new_data - 'body' else new_data end
where table_name = 'contract_templates'
  and (pg_temp.kepz_tpl_hash(old_data ->> 'body') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'body') in (select h from kepz_retired_templates));

update public.audit_logs
set old_data = old_data
      - (case when pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_storage') in (select h from kepz_retired_templates) then 'contract_template_storage' else '' end)
      - (case when pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_parking') in (select h from kepz_retired_templates) then 'contract_template_parking' else '' end),
    new_data = new_data
      - (case when pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_storage') in (select h from kepz_retired_templates) then 'contract_template_storage' else '' end)
      - (case when pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_parking') in (select h from kepz_retired_templates) then 'contract_template_parking' else '' end)
where table_name = 'settings'
  and (pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_storage') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_parking') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_storage') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_parking') in (select h from kepz_retired_templates));

drop table if exists pg_temp.kepz_retired_templates;

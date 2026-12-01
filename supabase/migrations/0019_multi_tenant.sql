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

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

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

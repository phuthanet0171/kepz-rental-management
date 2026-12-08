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

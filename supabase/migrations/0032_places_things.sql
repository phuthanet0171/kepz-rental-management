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

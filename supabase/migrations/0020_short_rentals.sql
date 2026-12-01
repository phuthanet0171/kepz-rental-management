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

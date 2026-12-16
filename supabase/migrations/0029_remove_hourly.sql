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

-- =====================================================================
-- Kepz — รูปของให้เช่า (รถ ชุด อุปกรณ์ ฯลฯ และห้อง/ช่องก็ใส่ได้)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0019 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้ หน้าเว็บยังใช้งานได้ตามเดิม (การ์ดแสดงไอคอนแทนรูป · กดเพิ่มรูปจะแจ้งให้รันไฟล์นี้)
--
-- ทำอะไร:
--   - units.photos = รายการไฟล์รูป (รูปแรก = รูปหลักบนการ์ด) ไม่เกิน 8 รูปต่อชิ้น
--   - เก็บรูปใน bucket "unit-photos" แบบ private ไฟล์ {unit_id}/... ไม่เกิน 3 MB ต่อรูป
--   - ผู้ใช้ในกิจการดูได้ (ผ่านลิงก์ชั่วคราว) · เจ้าของเท่านั้นที่เพิ่ม/ลบรูป · เห็นเฉพาะรูปของกิจการตัวเอง
-- =====================================================================

alter table public.units
  add column if not exists photos text[] not null default '{}';

alter table public.units drop constraint if exists units_photos_max;
alter table public.units add constraint units_photos_max check (cardinality(photos) <= 8);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('unit-photos', 'unit-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists unit_photos_select on storage.objects;
drop policy if exists unit_photos_insert on storage.objects;
drop policy if exists unit_photos_delete on storage.objects;
drop policy if exists unit_photos_org_only on storage.objects;

create policy unit_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'unit-photos' and public.is_member());
create policy unit_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'unit-photos' and public.is_owner());
create policy unit_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'unit-photos' and public.is_owner());
-- โฟลเดอร์แรกของไฟล์ = id ของชิ้นนั้น ต้องเป็นของกิจการที่ใช้อยู่
create policy unit_photos_org_only on storage.objects as restrictive for all to authenticated
  using (
    bucket_id <> 'unit-photos'
    or exists (select 1 from public.units u where u.id::text = (storage.foldername(name))[1] and u.org_id = public.current_org_id())
  )
  with check (
    bucket_id <> 'unit-photos'
    or exists (select 1 from public.units u where u.id::text = (storage.foldername(name))[1] and u.org_id = public.current_org_id())
  );

notify pgrst, 'reload schema';

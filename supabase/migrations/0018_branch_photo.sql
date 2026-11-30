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

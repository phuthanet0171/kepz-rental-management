-- =====================================================================
-- Kepz — รูปบัตรประชาชนของผู้เช่า
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0019 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้: เพิ่มผู้เช่าได้ตามปกติ (บังคับแค่เลขบัตร) หน้าเว็บซ่อนช่องแนบรูปและบอกให้รันไฟล์นี้
--
-- ทำอะไร:
--   - tenants.id_card_path = ไฟล์รูปบัตร (นิติบุคคล = หนังสือรับรอง/บัตรผู้ลงนาม)
--   - เก็บใน bucket "tenant-ids" แบบ private ไฟล์ {org_id}/... ไม่เกิน 3 MB
--   - ข้อมูลส่วนบุคคลสำคัญ: เปิดดูและลบได้เฉพาะเจ้าของกิจการ · พนักงานแนบได้แต่เปิดดูไม่ได้ · กิจการอื่นเข้าไม่ถึง
-- =====================================================================

alter table public.tenants
  add column if not exists id_card_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tenant-ids', 'tenant-ids', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists tenant_ids_select on storage.objects;
drop policy if exists tenant_ids_insert on storage.objects;
drop policy if exists tenant_ids_delete on storage.objects;
drop policy if exists tenant_ids_org_only on storage.objects;

create policy tenant_ids_select on storage.objects for select to authenticated
  using (bucket_id = 'tenant-ids' and public.is_owner());
create policy tenant_ids_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tenant-ids' and public.is_member());
create policy tenant_ids_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tenant-ids' and public.is_owner());
-- โฟลเดอร์แรกของไฟล์ = id ของกิจการที่ใช้อยู่เท่านั้น (อัปโหลดก่อนมีแถวผู้เช่า จึงใช้ id กิจการ ไม่ใช่ id ผู้เช่า)
create policy tenant_ids_org_only on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'tenant-ids' or (storage.foldername(name))[1] = public.current_org_id()::text)
  with check (bucket_id <> 'tenant-ids' or (storage.foldername(name))[1] = public.current_org_id()::text);

notify pgrst, 'reload schema';

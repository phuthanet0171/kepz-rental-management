-- =====================================================================
-- Kepz — ใบขับขี่ของผู้เช่า (เช่ารถต้องแนบ และแนบท้ายสัญญาเช่ารถ)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0039 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้: เช่ารถได้ตามปกติ แต่ยังแนบใบขับขี่ไม่ได้ (หน้าเว็บบอกให้รันไฟล์นี้)
--
-- ทำอะไร:
--   - tenants.license_path = ไฟล์รูปใบขับขี่ (เก็บใน bucket "tenant-ids" ของ 0039 สิทธิ์เดียวกับรูปบัตรประชาชน)
--   - tenants.license_expires_on = วันหมดอายุ (ว่าง = ไม่ระบุ/ตลอดชีพ)
-- =====================================================================

alter table public.tenants
  add column if not exists license_path text,
  add column if not exists license_expires_on date;

notify pgrst, 'reload schema';

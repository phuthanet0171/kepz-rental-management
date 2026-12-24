-- =====================================================================
-- Kepz — หมวด "ออฟฟิศ" (office) ในกลุ่มสถานที่
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0041 แล้ว (รันซ้ำได้)
-- ยังไม่รันไฟล์นี้: หมวดเดิมใช้ได้ตามปกติ แต่บันทึกรายการในหมวด "ออฟฟิศ" ไม่ได้ (หน้าเว็บบอกให้รันไฟล์นี้)
-- ห้ามรัน 0041 ซ้ำหลังไฟล์นี้ (0041 จะเอาหมวดออฟฟิศออก)
--
-- ทำอะไร: ให้ 3 ตารางที่เก็บหมวดรับค่า 'office' เพิ่ม · ไม่แก้ข้อมูลเดิม
-- =====================================================================

alter table public.unit_types drop constraint if exists unit_types_category_check;
alter table public.unit_types add constraint unit_types_category_check
  check (category in ('storage', 'dorm', 'office', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other', 'misc'));

alter table public.floor_plans drop constraint if exists floor_plans_category_check;
alter table public.floor_plans add constraint floor_plans_category_check
  check (category is null or category in ('storage', 'dorm', 'office', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other', 'misc'));

alter table public.contract_templates drop constraint if exists contract_templates_category_check;
alter table public.contract_templates add constraint contract_templates_category_check
  check (category in ('storage', 'dorm', 'office', 'parking', 'market', 'vehicle', 'clothing', 'jewelry', 'equipment', 'other', 'misc'));

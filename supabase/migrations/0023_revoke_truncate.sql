-- =====================================================================
-- Kepz — ถอนสิทธิ์ "ล้างทั้งตาราง" (TRUNCATE) จากผู้ใช้
-- วิธีใช้: รันใน Supabase > SQL Editor (รันซ้ำได้ ไม่แก้ข้อมูล)
--
-- Supabase ให้สิทธิ์ทุกอย่าง (ALL) กับ anon / authenticated เป็นค่าตั้งต้น ซึ่งรวม TRUNCATE
-- TRUNCATE ไม่ผ่านกฎแยกกิจการ (RLS) ถ้ามีทางเรียกได้ จะลบข้อมูลทุกกิจการในคำสั่งเดียว
-- ผู้ใช้ต้องการแค่ อ่าน/เพิ่ม/แก้/ลบ (ได้จาก 0022) จึงถอน TRUNCATE, REFERENCES, TRIGGER ออก
-- (service_role ฝั่งเซิร์ฟเวอร์ยังใช้ได้ทุกอย่าง)
-- =====================================================================

revoke truncate, references, trigger on all tables in schema public from authenticated, anon, public;

-- ตารางที่สร้างในอนาคตก็ไม่ได้สิทธิ์เหล่านี้
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated, anon, public;

/**
 * เปิด/ปิดความสามารถของระบบ (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์)
 *
 * SIGNUP_OPEN: ให้คนทั่วไปสมัครใช้งานเองได้ไหม
 * - false (ตอนนี้): ผู้ดูแลระบบสร้างบัญชีเจ้าของกิจการให้เท่านั้น (ดู supabase/migrations/0026_owner_accounts.sql)
 *   หน้า /signup พาไปหน้าเข้าสู่ระบบ และปุ่มชวนสมัครในหน้าแรกพาไปหน้าเข้าสู่ระบบแทน
 * - true: เปิดหน้าสมัครอีกครั้ง (ต้องรันส่วน handle_new_auth_user ใน 0019_multi_tenant.sql ซ้ำ
 *   และเปิด "Allow new users to sign up" ใน Supabase ด้วย)
 */
export const SIGNUP_OPEN = false;

/** ปุ่ม "เริ่มใช้งาน" ในหน้าแนะนำพาไปที่ไหน */
export const START_HREF = SIGNUP_OPEN ? "/signup" : "/login";

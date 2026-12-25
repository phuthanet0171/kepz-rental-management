# ตั้งค่า "เข้าด้วย Google"

ทำครั้งเดียว โค้ดพร้อมแล้ว ตั้งค่าครบเมื่อไรปุ่มใช้ได้ทันที ไม่ต้อง deploy ใหม่
ก่อนตั้งค่า กดปุ่มแล้วจะขึ้นข้อความว่ายังไม่เปิดให้เข้าด้วย Google

ในเอกสารนี้ `<โดเมน>` = ที่อยู่เว็บจริงของ Kepz เช่น `xxx.vercel.app`

## 1. รัน SQL

Supabase > SQL Editor รันไฟล์ใน `supabase/migrations` ที่ยังไม่ได้รันตามลำดับ จนถึง `0044_google_signup.sql`

## 2. คัดลอกลิงก์ callback จาก Supabase

Supabase > Authentication > Sign In / Providers > Google แล้วคัดลอก **Callback URL**
หน้าตาแบบนี้ `https://<รหัสโปรเจกต์>.supabase.co/auth/v1/callback` (เปิดหน้านี้ค้างไว้)

## 3. สร้างรหัสใน Google Cloud

เปิด https://console.cloud.google.com/auth/overview แล้วสร้างโปรเจกต์ใหม่ (ชื่อ Kepz)

1. **Branding**: ชื่อแอป `Kepz` ใส่อีเมลติดต่อ หน้าแรก `https://<โดเมน>/welcome` และนโยบายความเป็นส่วนตัว `https://<โดเมน>/privacy`
2. **Audience**: เลือก External แล้วกด **Publish app** (ถ้าไม่กด จะเข้าได้เฉพาะอีเมลที่เพิ่มเป็นผู้ทดสอบ)
3. **Data Access**: เพิ่ม `openid`, `userinfo.email`, `userinfo.profile` เท่านั้น (ขอเพิ่มกว่านี้ Google อาจต้องตรวจแอปก่อน)
4. **Clients** > Create client > **Web application**
   - Authorized JavaScript origins: `https://<โดเมน>`
   - Authorized redirect URIs: ลิงก์ callback จากข้อ 2
   - กด Create จะได้ **Client ID** และ **Client Secret**

## 4. ใส่รหัสใน Supabase

กลับไปหน้า Google ใน Supabase เปิดสวิตช์ ใส่ Client ID และ Client Secret แล้ว Save
Client Secret เป็นความลับ ใส่ที่ Supabase ที่เดียว ห้ามส่งในแชทหรือใส่ในโค้ด

## 5. ตรวจที่อยู่เว็บใน Supabase

Authentication > URL Configuration (อาจตั้งไว้แล้วตอนเปิดรับสมัคร)

- Site URL: `https://<โดเมน>`
- Redirect URLs มี `https://<โดเมน>/auth/confirm**`

## 6. ลองใช้

1. เปิดเว็บแบบไม่ระบุตัวตน > เริ่มใช้งาน > ดำเนินการต่อด้วย Google
2. บัญชีใหม่: ต้องขึ้นหน้า "สวัสดีคุณ…" ติ๊กยอมรับ แล้วไปหน้าตั้งค่ากิจการ
3. ออกจากระบบ แล้วเข้าด้วย Google เดิม: ต้องเข้าได้เลย ไม่ถามชื่อซ้ำ

| อาการ | สาเหตุ |
|---|---|
| `redirect_uri_mismatch` | ลิงก์ callback ในข้อ 3.4 ไม่ตรงกับของ Supabase |
| `access_denied` หรือบอกว่าแอปอยู่ระหว่างทดสอบ | ยังไม่ได้กด Publish app |
| เลือกบัญชีแล้วกลับมาหน้าแรก ไม่ได้เข้าระบบ | ไม่มี `/auth/confirm**` ใน Redirect URLs |
| "ระบบยังไม่พร้อมรับสมัครด้วย Google" | ยังไม่ได้รัน 0044 |

ระหว่างเลือกบัญชี Google จะแสดงชื่อ `<รหัสโปรเจกต์>.supabase.co` เป็นเรื่องปกติ
อยากให้ขึ้นชื่อ Kepz ต้องยืนยันแบรนด์กับ Google (ใช้เวลาหลายวันทำการ) หรือใช้โดเมนของตัวเองกับ Supabase (มีค่าใช้จ่าย)

## บัญชีอีเมลเดิมกับ Google

อีเมลเดียวกัน = บัญชีเดียวกัน ข้อมูลเดิมอยู่ครบ (Supabase ผูกให้อัตโนมัติ)
คนที่สมัครด้วย Google แล้วอยากมีรหัสผ่านด้วย ตั้งได้ที่ "บัญชีของฉัน" หรือ "ลืมรหัสผ่าน"

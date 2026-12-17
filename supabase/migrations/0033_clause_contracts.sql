-- =====================================================================
-- Kepz — สัญญาแบบเลือกข้อ: เลิกใช้สัญญาตั้งต้นรุ่นเก่า
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0032 แล้ว (รันซ้ำได้)
--
-- สัญญาตั้งต้นรุ่นเก่าที่หน้าตั้งค่าครั้งแรกบันทึกไว้ให้ทุกกิจการ ถูกแทนด้วยสัญญาแบบเลือกข้อแล้ว
-- 1) ลบแถวใน contract_templates ที่ยังเป็นข้อความตั้งต้นรุ่นเก่าตรงตัว (ไม่ได้แก้เลย)
--    กิจการนั้นจะใช้สัญญาตั้งต้นแบบใหม่ทันที · สัญญาที่กิจการแก้เองแล้วเก็บไว้ตามเดิม
-- 2) ล้างข้อความเดียวกันในช่องเก่าของ settings (contract_template_storage / _parking)
-- 3) ลบเฉพาะ "ข้อความสัญญา" ออกจากประวัติการแก้ไข (audit_logs) ของแถวเหล่านั้น แถวประวัติยังอยู่
--
-- เทียบด้วยลายนิ้วมือ SHA-256 ของข้อความ (เปลี่ยน \r\n เป็น \n แล้วตัดช่องว่างหัวท้าย)
-- ไฟล์นี้ไม่มีเนื้อหาสัญญาเดิม · รายการเดียวกับ src/lib/contract-retired.ts
-- =====================================================================

create or replace function pg_temp.kepz_tpl_hash(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else encode(sha256(convert_to(btrim(replace(p, E'\r', ''), E' \n\t'), 'UTF8')), 'hex') end;
$$;

drop table if exists pg_temp.kepz_retired_templates;
create temp table kepz_retired_templates (h text primary key);
insert into kepz_retired_templates (h) values
  ('0722d5563f97414c76bffe02386dbde084e6303ef58731b9bee9f6c67e49663e'),
  ('1006b2e120e175002be604b54db0dd10c94f6b92a338a44056e1b514fec2ecfa'),
  ('1013f3371bf54c9b4940ccd1d313cc14ee8a45cb49f0cd2a2b7bea384711bc4e'),
  ('1209fa42b11c34db98e77a045b14b0f406ce2b929d9290295d1652f02378bfaf'),
  ('1a4c2c24dd95c3483ae33f36d6699591afb1ef543e9e9b1bb1f3e65780c56e28'),
  ('20c017cf570dad990fc90c54476e665a05a048fee084e65439148816ca770ad9'),
  ('2160903e0d19f8c59018136bbdb21d5264ded47ac2cfb0a5c2ff0c2fa0acee68'),
  ('24e79e6732fb22800354cfedf0eec17f3574c18daad0562e3a96a471cc2af969'),
  ('2d11031b8ec375c6356832af1c12e222b59bb9123571bd1d9a628d44220425e1'),
  ('30640881fb14292fa0e57afab38aaecd75b5f13f9cf531d55d9ca0916cb80104'),
  ('3f5a917a14d593da3bd7da48f3ab70b4d4e297acb79c49e41e65cfca1a077a4b'),
  ('400d0f1250a03acd31c1b27a539b434b06b0dd67c104c855949db2a6cce71092'),
  ('43abf66b0b5ebcc64420e87a21af222d7bf8395c9aa1d879b884ae5b9871a695'),
  ('65b85b48e46a928f1adc0104573c5c8ca317591e141ee66281e92f0fbae3b9fc'),
  ('6ab24b7867156825119dd4a0b6bc4826c5beae0d30b026ffdee71f7e21fe5f5d'),
  ('72b11febd6c8434b105f701cabb1d12381d1418221da609544863fea67a3973a'),
  ('7323a2508fabccf10e892cb089f30add5233b2ac4a08ae523fa84ea3d36cd80b'),
  ('817ac240ab81b5dba44397ea5934e76a4a5b7d5874d18c9cbfabdf276bb5e668'),
  ('81e88d864963ce8f48827666dfad993f9d6d5c40a1fe13e0f5d53b886e102be1'),
  ('9a0fc0ffbedadfe2ccae2f6e925635f58b05f67b47b87690b00fccde625d6f26'),
  ('c132f94cc4ee83c8357a9d20b49beae83cfb7e898716598bd10f852c33572d6f'),
  ('c8779db1b4136200f582764d0981e9c27c2161bc104e1a5143006e1d415a288e'),
  ('d33c11a76b034f04a4188e469937eb8ef09513bb08519890bdfec1c3b3a58521'),
  ('d6273b90532a9edf88b8ced7e958be1fadd8d6a6007df49d61576076176305ab'),
  ('defcab23ea5d3dedf09df4b5639c8a8a3d5ac816cd687782f8258c434b2d8104'),
  ('e432458ffc2eb604d0a2bc6c751d717ba2e6814e64db6b3b7d320dadcac8cab5'),
  ('ecc5a136354be1dfdbd47a31138b06d43df919e223f7ab762c5f8244d324f480'),
  ('fa274121ce9fee65f73ba1dba58cb36165776396fd668242e1930eba862fd9ec')
on conflict do nothing;

-- 1) สัญญาที่ยังเป็นข้อความตั้งต้นรุ่นเก่า
delete from public.contract_templates t
where pg_temp.kepz_tpl_hash(t.body) in (select h from kepz_retired_templates);

-- 2) ช่องเก่าใน settings
update public.settings set contract_template_storage = null
where pg_temp.kepz_tpl_hash(contract_template_storage) in (select h from kepz_retired_templates);
update public.settings set contract_template_parking = null
where pg_temp.kepz_tpl_hash(contract_template_parking) in (select h from kepz_retired_templates);

-- 3) ข้อความสัญญารุ่นเก่าในประวัติการแก้ไข
update public.audit_logs
set old_data = case when pg_temp.kepz_tpl_hash(old_data ->> 'body') in (select h from kepz_retired_templates)
                    then old_data - 'body' else old_data end,
    new_data = case when pg_temp.kepz_tpl_hash(new_data ->> 'body') in (select h from kepz_retired_templates)
                    then new_data - 'body' else new_data end
where table_name = 'contract_templates'
  and (pg_temp.kepz_tpl_hash(old_data ->> 'body') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'body') in (select h from kepz_retired_templates));

update public.audit_logs
set old_data = old_data
      - (case when pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_storage') in (select h from kepz_retired_templates) then 'contract_template_storage' else '' end)
      - (case when pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_parking') in (select h from kepz_retired_templates) then 'contract_template_parking' else '' end),
    new_data = new_data
      - (case when pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_storage') in (select h from kepz_retired_templates) then 'contract_template_storage' else '' end)
      - (case when pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_parking') in (select h from kepz_retired_templates) then 'contract_template_parking' else '' end)
where table_name = 'settings'
  and (pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_storage') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(old_data ->> 'contract_template_parking') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_storage') in (select h from kepz_retired_templates)
       or pg_temp.kepz_tpl_hash(new_data ->> 'contract_template_parking') in (select h from kepz_retired_templates));

drop table if exists pg_temp.kepz_retired_templates;

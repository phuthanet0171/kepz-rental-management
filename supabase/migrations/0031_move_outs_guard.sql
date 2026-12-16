-- =====================================================================
-- Kepz — กันการอ้างข้อมูลข้ามกิจการในตารางย้ายออก (move_outs)
-- วิธีใช้: รันใน Supabase > SQL Editor หลังจากรัน 0030 แล้ว (รันครั้งเดียว รันซ้ำได้)
--
-- พบจากชุดทดสอบแยกกิจการ (npm run test:db): move_outs ไม่มีตัวตรวจแบบตารางอื่น
-- เจ้าของกิจการหนึ่งจึงแก้แถวย้ายออกของตัวเองให้ชี้ไปใบวางบิล/สัญญาของอีกกิจการได้
-- (อ่านข้อมูลของอีกกิจการไม่ได้ เพราะ RLS ของ invoices/contracts ยังกันอยู่ แต่ข้อมูลอ้างข้ามกิจการต้องไม่เกิดขึ้นเลย)
-- ตัวตรวจนี้: สัญญาและบิลสุดท้ายต้องอยู่ในกิจการเดียวกัน บิลสุดท้ายต้องเป็นของสัญญานั้น และย้ายแถวไปสัญญา/กิจการอื่นไม่ได้
-- =====================================================================

create or replace function public.move_outs_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and (new.org_id <> old.org_id or new.contract_id <> old.contract_id) then
    raise exception 'ย้ายข้อมูลการย้ายออกไปสัญญาหรือกิจการอื่นไม่ได้';
  end if;
  if not exists (select 1 from public.contracts where id = new.contract_id and org_id = new.org_id) then
    raise exception 'ไม่พบสัญญานี้ในกิจการของคุณ';
  end if;
  if new.final_invoice_id is not null
     and (tg_op = 'INSERT' or new.final_invoice_id is distinct from old.final_invoice_id)
     and not exists (
       select 1 from public.invoices
       where id = new.final_invoice_id and org_id = new.org_id and contract_id = new.contract_id
     ) then
    raise exception 'ไม่พบใบวางบิลนี้ในสัญญานี้';
  end if;
  return new;
end;
$$;

drop trigger if exists move_outs_guard on public.move_outs;
create trigger move_outs_guard before insert or update on public.move_outs
  for each row execute function public.move_outs_guard();

notify pgrst, 'reload schema';

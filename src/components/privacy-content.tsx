import { Database, Eye, Lock, Server, UserCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL } from "@/lib/legal";

/** หัวข้อของนโยบาย (ใช้ทำสารบัญ) */
export const PRIVACY_SECTIONS = [
  { id: "who", title: "เราคือใคร และบทบาทของเรา" },
  { id: "collect", title: "ข้อมูลที่เก็บ" },
  { id: "why", title: "ใช้ข้อมูลทำอะไร" },
  { id: "share", title: "ส่งต่อข้อมูลให้ใคร" },
  { id: "keep", title: "เก็บนานแค่ไหน" },
  { id: "security", title: "ดูแลความปลอดภัยอย่างไร" },
  { id: "rights", title: "สิทธิของคุณ" },
  { id: "cookies", title: "คุกกี้" },
  { id: "changes", title: "การแก้ไขนโยบาย" },
  { id: "contact", title: "ติดต่อเรา" },
] as const;

const SUMMARY = [
  { icon: Database, text: "เก็บเฉพาะข้อมูลที่ใช้ทำงาน: บัญชีของคุณ และข้อมูลการเช่าที่คุณบันทึกเอง" },
  { icon: Eye, text: "ข้อมูลกิจการของคุณ คนในกิจการอื่นมองไม่เห็น" },
  { icon: Lock, text: "ไม่ขายข้อมูล ไม่ใช้โฆษณา ไม่มีคุกกี้ติดตาม" },
  { icon: UserCheck, text: "ขอดู แก้ ส่งออก หรือลบข้อมูลได้ทุกเมื่อ" },
];

/**
 * เนื้อหานโยบายความเป็นส่วนตัว (PDPA) · ใช้ทั้งหน้า /privacy และหน้าต่างอ่านตอนสมัคร
 * เขียนให้อ่านง่าย: สรุปสั้นก่อน แล้วค่อยรายละเอียดทีละหัวข้อ
 */
export function PrivacyContent({ compact }: { compact?: boolean }) {
  const contact = LEGAL.contactEmail ? (
    <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-ink underline decoration-brand decoration-2 underline-offset-4">
      {LEGAL.contactEmail}
    </a>
  ) : (
    <>
      ข้อความถึงผู้ดูแลระบบ จากหน้า{" "}
      <Link href="/account" className="font-semibold text-ink underline decoration-brand decoration-2 underline-offset-4">
        บัญชีของฉัน
      </Link>
    </>
  );

  return (
    <div className="text-[15px] leading-relaxed text-ink-2">
      {/* สรุปสั้น */}
      <div className="rounded-3xl bg-brand-soft p-4 sm:p-5">
        <p className="text-sm font-semibold text-ink">สรุปสั้นๆ</p>
        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {SUMMARY.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 rounded-2xl bg-white/80 p-3 text-sm text-ink">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand text-ink">
                <Icon className="size-4" />
              </span>
              <span className="pt-1">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={compact ? "mt-6 space-y-7" : "mt-10 space-y-10"}>
        <Section n={1} id="who" title="เราคือใคร และบทบาทของเรา">
          <p>
            <b className="text-ink">{LEGAL.operator}</b> (“เรา”) ให้บริการระบบจัดการธุรกิจให้เช่าออนไลน์ (“บริการ”) นโยบายนี้อธิบายว่าเราเก็บ ใช้
            และดูแลข้อมูลส่วนบุคคลอย่างไร ตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)
          </p>
          <Note>
            <b className="text-ink">บทบาทมี 2 แบบ</b>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                ข้อมูลบัญชีของคุณ (เจ้าของกิจการที่สมัครใช้งาน): เราเป็น <b className="text-ink">ผู้ควบคุมข้อมูล</b>
              </li>
              <li>
                ข้อมูลที่คุณบันทึกเกี่ยวกับผู้เช่า ลูกค้า และพนักงานของคุณ: <b className="text-ink">คุณเป็นผู้ควบคุมข้อมูล</b> และเราเป็น
                ผู้ประมวลผลข้อมูลแทนคุณ ใช้ตามที่คุณสั่งในระบบเท่านั้น คุณจึงควรแจ้งผู้เช่าว่าเก็บข้อมูลอะไรไว้และเพื่ออะไร
              </li>
            </ul>
          </Note>
        </Section>

        <Section n={2} id="collect" title="ข้อมูลที่เก็บ">
          <Grid>
            <Card title="บัญชีของคุณ">ชื่อ อีเมล รหัสผ่าน (เก็บแบบเข้ารหัส ไม่มีใครอ่านได้ รวมถึงเรา) และวันที่ยอมรับนโยบายนี้ · ถ้าเข้าด้วย Google เราได้รับชื่อ อีเมล และรูปโปรไฟล์จาก Google แต่ไม่ได้รับรหัสผ่าน</Card>
            <Card title="ข้อมูลกิจการ">ชื่อกิจการ ที่อยู่ เลขผู้เสียภาษี บัญชีรับเงิน สาขา ราคา และการตั้งค่าต่างๆ</Card>
            <Card title="ข้อมูลที่คุณบันทึก">
              ผู้เช่าและลูกค้า: ชื่อ เบอร์โทร อีเมล LINE ID เลขบัตรประชาชน พาสปอร์ต หรือเลขผู้เสียภาษี รูปบัตรและใบขับขี่ที่แนบ ที่อยู่ ผู้ติดต่อฉุกเฉิน · สัญญา บิล การรับเงิน
              รูปหลักฐานการโอนและรูปสิ่งของที่ให้เช่า · ข้อมูลพนักงานและรายจ่าย
            </Card>
            <Card title="ข้อมูลการใช้งาน">ประวัติการแก้ไขในระบบ (ใคร ทำอะไร เมื่อไร) เพื่อตรวจย้อนหลัง และข้อมูลทางเทคนิคเท่าที่จำเป็นต่อการเข้าสู่ระบบ</Card>
          </Grid>
          <p>
            เราไม่ขอข้อมูลอ่อนไหว เช่น ศาสนา สุขภาพ หรือลายนิ้วมือ · บัตรประชาชนมีช่องศาสนาและหมู่เลือด กรุณาปิดก่อนถ่ายรูปแนบ
            และไม่บันทึกข้อมูลเหล่านี้ในช่องหมายเหตุ
          </p>
        </Section>

        <Section n={3} id="why" title="ใช้ข้อมูลทำอะไร">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>ให้บริการตามที่คุณสมัคร: เก็บข้อมูลการเช่า ออกบิล สัญญา ใบเสร็จ และแจ้งเตือน (ฐานสัญญา)</li>
            <li>ยืนยันตัวตน ส่งอีเมลยืนยันการสมัครและลิงก์ตั้งรหัสผ่านใหม่ (ฐานสัญญา)</li>
            <li>ดูแลความปลอดภัย ป้องกันการเข้าใช้โดยไม่ได้รับอนุญาต และแก้ปัญหาการใช้งาน (ฐานประโยชน์โดยชอบด้วยกฎหมาย)</li>
            <li>ทำตามกฎหมาย เมื่อหน่วยงานรัฐร้องขอตามอำนาจ (ฐานหน้าที่ตามกฎหมาย)</li>
          </ul>
          <p>เราไม่ขายข้อมูล ไม่ใช้ข้อมูลของคุณหรือผู้เช่าของคุณเพื่อโฆษณา และไม่ส่งข้อความการตลาดถึงผู้เช่าของคุณ</p>
        </Section>

        <Section n={4} id="share" title="ส่งต่อข้อมูลให้ใคร">
          <p>ส่งเท่าที่จำเป็นต่อการให้บริการเท่านั้น:</p>
          <Grid>
            <Card title="ผู้ให้บริการระบบ" icon={<Server className="size-4" />}>
              ฐานข้อมูลและที่เก็บไฟล์ (Supabase) · เซิร์ฟเวอร์เว็บ (Vercel) · ผู้ส่งอีเมลของระบบ ทุกรายมีมาตรฐานความปลอดภัยและใช้ข้อมูลตามที่เราสั่งเท่านั้น
            </Card>
            <Card title="ข้อมูลอาจอยู่นอกประเทศไทย">
              เซิร์ฟเวอร์ของผู้ให้บริการข้างต้นอาจตั้งอยู่ต่างประเทศ เราเลือกผู้ให้บริการที่มีมาตรการคุ้มครองข้อมูลเพียงพอตามที่ PDPA กำหนด
            </Card>
          </Grid>
          <p>คนในกิจการอื่นที่ใช้ Kepz มองไม่เห็นข้อมูลของคุณ ระบบแยกข้อมูลแต่ละกิจการออกจากกันที่ระดับฐานข้อมูล</p>
        </Section>

        <Section n={5} id="keep" title="เก็บนานแค่ไหน">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>เก็บตลอดที่คุณยังใช้บริการ · คุณลบผู้เช่าหรือรายการต่างๆ เองได้ในระบบ</li>
            <li>เมื่อขอลบบัญชี เราลบข้อมูลกิจการทั้งหมดภายใน 30 วัน ยกเว้นที่กฎหมายกำหนดให้เก็บต่อ</li>
            <li>เอกสารการเงิน (บิล ใบเสร็จ) กฎหมายบัญชีและภาษีอาจกำหนดให้คุณ (เจ้าของกิจการ) เก็บไว้ 5 ปี ควรส่งออกเก็บไว้ก่อนขอลบบัญชี</li>
          </ul>
        </Section>

        <Section n={6} id="security" title="ดูแลความปลอดภัยอย่างไร">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>รับส่งข้อมูลผ่านการเชื่อมต่อแบบเข้ารหัส (HTTPS) ทุกครั้ง</li>
            <li>รหัสผ่านเก็บแบบเข้ารหัสทางเดียว · รูปและไฟล์หลักฐานการโอนไม่เปิดสาธารณะ เปิดได้เฉพาะคนในกิจการผ่านลิงก์ที่หมดอายุใน 1 ชั่วโมง · รูปบัตรและใบขับขี่ของผู้เช่าเปิดได้เฉพาะเจ้าของกิจการ ผ่านลิงก์ที่หมดอายุใน 2 นาที หรือในใบสัญญาเช่าสิ่งของที่เจ้าของเปิดพิมพ์</li>
            <li>กำหนดสิทธิ์ที่ฐานข้อมูล ให้แต่ละบัญชีเห็นเฉพาะข้อมูลกิจการของตัวเอง</li>
            <li>หากเกิดเหตุข้อมูลรั่วไหลที่มีความเสี่ยง เราจะแจ้งสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลภายใน 72 ชั่วโมง และแจ้งคุณโดยเร็ว</li>
          </ul>
        </Section>

        <Section n={7} id="rights" title="สิทธิของคุณ">
          <p>ในฐานะเจ้าของข้อมูล คุณมีสิทธิ:</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[
              "ขอดูและขอสำเนาข้อมูล",
              "ขอแก้ไขข้อมูลให้ถูกต้อง",
              "ขอรับหรือโอนข้อมูลไปที่อื่น",
              "ขอลบหรือทำลายข้อมูล",
              "ขอให้ระงับการใช้ข้อมูล",
              "คัดค้านการใช้ข้อมูล",
              "ถอนความยินยอม",
              "ร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล",
            ].map((r) => (
              <li key={r} className="flex items-start gap-2 rounded-xl bg-canvas px-3 py-2 text-sm text-ink">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-strong" />
                {r}
              </li>
            ))}
          </ul>
          <p>
            ส่งคำขอได้ที่ {contact} เราจะตอบภายใน 30 วัน · ถ้าคุณเป็นผู้เช่าของกิจการที่ใช้ Kepz ให้ติดต่อเจ้าของกิจการนั้นโดยตรง
            เพราะเขาเป็นผู้ควบคุมข้อมูลของคุณ เราจะช่วยเจ้าของกิจการทำตามคำขอของคุณ
          </p>
        </Section>

        <Section n={8} id="cookies" title="คุกกี้">
          <p>
            เราใช้เฉพาะคุกกี้ที่จำเป็น เพื่อจำว่าคุณเข้าสู่ระบบอยู่ ไม่มีคุกกี้โฆษณาหรือคุกกี้ติดตามจากบุคคลอื่น จึงไม่ต้องกดยอมรับคุกกี้ ·
            บางอย่างเช่นร่างฟอร์มที่ยังไม่บันทึก เก็บไว้ในเครื่องของคุณเท่านั้น
          </p>
        </Section>

        <Section n={9} id="changes" title="การแก้ไขนโยบาย">
          <p>ถ้าเราแก้ไขนโยบายในส่วนสำคัญ จะแจ้งในระบบหรือทางอีเมลก่อนมีผล · ฉบับนี้มีผลตั้งแต่ {LEGAL.effective}</p>
        </Section>

        <Section n={10} id="contact" title="ติดต่อเรา">
          <p>
            ผู้ควบคุมข้อมูลส่วนบุคคล: <b className="text-ink">{LEGAL.operator}</b>
            <br />
            ช่องทางติดต่อเรื่องข้อมูลส่วนบุคคล: {contact}
          </p>
        </Section>
      </div>
    </div>
  );
}

function Section({ n, id, title, children }: { n: number; id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="flex items-center gap-3 text-lg font-bold text-ink sm:text-xl">
        <span className="tabular grid size-8 shrink-0 place-items-center rounded-xl bg-ink text-sm text-brand">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-2.5 sm:grid-cols-2">{children}</div>;
}

function Card({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="flex items-center gap-2 font-semibold text-ink">
        {icon}
        {title}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border-l-4 border-brand bg-canvas p-4 text-sm">{children}</div>;
}

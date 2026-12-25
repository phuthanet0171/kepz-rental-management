import type { ReactNode } from "react";

/** ชื่อปุ่ม/เมนูในข้อความ (เขียนให้ตรงกับที่เห็นบนจอทุกตัวอักษร) */
export const Key = ({ children }: { children: ReactNode }) => <b className="guide-key">{children}</b>;

/** ข้อความที่ต่างกันระหว่างมือถือกับคอม */
export const By = ({ phone, pc }: { phone: ReactNode; pc: ReactNode }) => (
  <>
    <span className="on-phone">{phone}</span>
    <span className="on-pc">{pc}</span>
  </>
);

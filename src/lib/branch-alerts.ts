/** เรื่องที่ต้องดูของแต่ละสาขาในหน้ารายชื่อสาขา: เงินที่ยังไม่ได้รับมาก่อน แสดงไม่เกิน 2 เรื่องให้การ์ดไม่รก */
export function branchAlerts({ units, late, dueExpenses, net }: { units: number; late: number; dueExpenses: number; /** null = ยังไม่มีระบบรายจ่าย */ net: number | null }): string[] {
  return [
    units === 0 && "ยังไม่มีที่ให้เช่า",
    late > 0 && `ค้างชำระ ${late} ราย`,
    dueExpenses > 0 && `รายจ่ายเลยกำหนด ${dueExpenses} รายการ`,
    net !== null && net < 0 && "เดือนนี้จ่ายมากกว่ารับ",
  ]
    .filter((x): x is string => Boolean(x))
    .slice(0, 2);
}

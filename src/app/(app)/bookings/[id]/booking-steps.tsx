import { CalendarCheck, PackageCheck, Truck } from "lucide-react";
import { IconSteps, type IconStep } from "@/components/ui/icon-steps";
import type { BookingView } from "@/lib/bookings";

/** ขั้นของการเช่ารายวัน: จองไว้ → ส่งของ → รับคืน (ขั้นที่ขยับตรงกับปุ่มดำข้างล่าง) */
export function BookingSteps({ status, late }: { status: BookingView["status"]; late: boolean }) {
  if (status === "cancelled") return null;
  const out = status === "out";
  const back = status !== "reserved" && !out;
  const steps: IconStep[] = [
    { key: "book", icon: CalendarCheck, label: "จองแล้ว", state: "done" },
    { key: "out", icon: Truck, label: out || back ? "ส่งของแล้ว" : "รอส่งของ", state: out || back ? "done" : late ? "late" : "now" },
    {
      key: "back",
      icon: PackageCheck,
      label: back ? "รับคืนแล้ว" : !out ? "รับคืน" : late ? "ยังไม่คืน" : "รอรับคืน",
      state: back ? "done" : !out ? "later" : late ? "late" : "now",
    },
  ];
  return <IconSteps steps={steps} className="mb-5" />;
}

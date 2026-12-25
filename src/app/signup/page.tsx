import type { Metadata } from "next";
import { SignupScreen } from "./signup-screen";

export const metadata: Metadata = { title: "สมัครใช้งาน" };

export default function SignupPage() {
  return <SignupScreen />;
}

"use client";

/**
 * หน้า error สุดท้ายของทั้งเว็บ (เมื่อโครงหน้าหลักพัง หรือหน้านอกเมนูหลัก เช่น /start)
 * แทนที่ root layout ทั้งหมด จึงต้องมี <html> <body> และสไตล์ในตัว (ไม่มี globals.css)
 * รหัสอ้างอิง (digest) ใช้ค้นสาเหตุจริงใน Vercel > Logs
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  return (
    <html lang="th">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#f6f5f1",
          color: "#111",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          padding: 24,
        }}
      >
        <title>โหลดหน้าไม่สำเร็จ · Kepz</title>
        <main style={{ maxWidth: 420, textAlign: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.5 }}>
            kepz<span style={{ color: "#f5c400" }}>.</span>
          </div>
          <h1 style={{ fontSize: 22, margin: "20px 0 8px" }}>โหลดหน้านี้ไม่สำเร็จ</h1>
          <p style={{ margin: 0, color: "#555", lineHeight: 1.6 }}>
            อาจเกิดจากสัญญาณอินเทอร์เน็ตหรือเซิร์ฟเวอร์สะดุดชั่วคราว ลองใหม่อีกครั้ง ถ้ายังไม่ได้ ส่งรหัสด้านล่างให้ผู้ดูแลระบบ
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 20 }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{ background: "#111", color: "#fff", border: 0, borderRadius: 12, padding: "12px 20px", fontSize: 16, fontWeight: 600 }}
            >
              ลองใหม่
            </button>
            {/* โหลดหน้าใหม่ทั้งหน้า (ไม่ใช้ Link) เพื่อล้างสถานะที่พัง */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{ border: "1px solid #ddd", borderRadius: 12, padding: "12px 20px", fontSize: 16, fontWeight: 600, color: "#111", textDecoration: "none" }}
            >
              หน้าแรก
            </a>
          </div>
          {digest && <p style={{ marginTop: 24, fontSize: 12, color: "#888", fontFamily: "ui-monospace, monospace" }}>รหัสอ้างอิง {digest}</p>}
        </main>
      </body>
    </html>
  );
}

import { env } from "@/lib/env";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireIngress } from "@/server/kol/auth";
import { AdminWorkspace } from "@/components/kol/AdminWorkspace";
import "./admin.css";
import "./ads.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "OFFY · 管理后台",
  robots: { index: false, follow: false },
};
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try {
    requireIngress(await headers());
  } catch {
    notFound();
  }
  return (
    <html lang="zh-CN">
      {/* Browser extensions may add attributes to body before hydration. */}
      <body suppressHydrationWarning>
        <AdminWorkspace track={env.OFFY_RUNTIME_ROLE === "admin"}>{children}</AdminWorkspace>
      </body>
    </html>
  );
}

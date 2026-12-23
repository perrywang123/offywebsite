"use client";

import { usePathname } from "next/navigation";
import { AdminConsole, type View } from "./AdminConsole";

/** Shared layout lifetime keeps authenticated state in memory across section navigation. */
export function AdminWorkspace({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const match =
    /^\/admin(?:\/(collabs|partners|codes|orders|settlements|checkouts|meta|home-config|product-priority|series|product-detail|about))?\/?$/.exec(
      pathname,
    );
  if (!match) return children;
  return <AdminConsole view={(match[1] ?? "partners") as View} />;
}

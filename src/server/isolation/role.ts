import { env } from "@/lib/env";

export function canRun(
  job: "checkout" | "kol" | "capi" | "diagnosticCleanup",
  role = env.OFFY_RUNTIME_ROLE ?? "combined",
) {
  return role === "combined" || role === (job === "kol" ? "admin" : "storefront");
}

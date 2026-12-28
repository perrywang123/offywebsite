import { env } from "@/lib/env";
import { metaConfig } from "../meta/config";
export function collabsMode() {
  return env.KOL_ACCOUNTING_MODE === "collabs";
}
export function shopifyTrackingEnabled(metaEnabled = metaConfig().enabled) {
  return Boolean(
    (collabsMode() || metaEnabled) && env.SHOPIFY_ANALYTICS_SHOP_ID && env.SHOPIFY_STORE_DOMAIN,
  );
}
export function requireOffyAccounting() {
  if (collabsMode()) throw new Error("collabs_managed");
}

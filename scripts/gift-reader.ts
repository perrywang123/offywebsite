import { createHmac } from "node:crypto";
import {
  giftRulePath,
  giftRuleSignature,
  TOTE_GIFT_RULE_ID,
  SWAN_QUEEN_GIFT_RULE_ID,
  giftRuleSchema,
} from "../src/server/shopify/gift-rules";
import { env, shopifyOrigin } from "../src/lib/env";
import { createAdminClient } from "../src/server/kol/shopify-auth";
import { giftReader } from "../src/server/shopify/gift-reader";

const integration = env.OFFY_INTEGRATION_TEST === "true" && env.NODE_ENV !== "production";
if (
  !env.OFFY_GIFT_READER_SECRET ||
  env.KOL_WORKER_SECRET ||
  env.KOL_ENABLED === "true" ||
  !env.SHOPIFY_STORE_DOMAIN ||
  (!env.SHOPIFY_ADMIN_TOKEN && !(env.SHOPIFY_ADMIN_CLIENT_ID && env.SHOPIFY_ADMIN_CLIENT_SECRET))
)
  throw new Error("gift_reader_configuration_invalid");
const client = createAdminClient(() => ({
  shop: env.SHOPIFY_STORE_DOMAIN,
  origin: shopifyOrigin(),
  apiVersion: env.SHOPIFY_API_VERSION,
  manualToken: env.SHOPIFY_ADMIN_TOKEN,
  clientId: env.SHOPIFY_ADMIN_CLIENT_ID,
  clientSecret: env.SHOPIFY_ADMIN_CLIENT_SECRET,
  allowLoopback: integration,
}));
async function probe(secret: string) {
  const body = JSON.stringify([TOTE_GIFT_RULE_ID, SWAN_QUEEN_GIFT_RULE_ID]);
  const response = await fetch("http://gift-reader:3000" + giftRulePath, {
    method: "POST",
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(3500),
    headers: {
      "x-offy-gift-signature": createHmac("sha256", secret)
        .update(giftRuleSignature + body)
        .digest("base64url"),
    },
  });
  if (!response.ok) throw Error("reader_unavailable");
  const { rules } = await response.json();
  const checked = giftRuleSchema.array().parse(rules);
  if (checked.some((rule) => ![TOTE_GIFT_RULE_ID, SWAN_QUEEN_GIFT_RULE_ID].includes(rule.id)))
    throw Error("unexpected_gift_rule");
  if (!process.argv.includes("--check-offers")) {
    console.log("Authenticated live gift transport verified.");
    return;
  }
  for (const [id, minimum] of [
    [TOTE_GIFT_RULE_ID, 3],
    [SWAN_QUEEN_GIFT_RULE_ID, 6],
  ] as const)
    if (
      !checked.some(
        (r) =>
          r.id === id &&
          r.minimum === minimum &&
          (id !== TOTE_GIFT_RULE_ID || r.usesPerOrderLimit === 1),
      )
    )
      throw Error("gift_rule_check_failed");
  console.log("Authenticated live gift rules verified (3, 6).");
}
if (process.argv.includes("--check")) {
  probe(env.OFFY_GIFT_READER_SECRET).catch(() => {
    console.error("Live gift preflight did not pass");
    process.exitCode = 1;
  });
} else {
  const server = giftReader(env.OFFY_GIFT_READER_SECRET, client.request);
  if (process.argv.includes("--private-container") && !integration) server.listen(3000, "0.0.0.0");
  else server.listen(4627, "127.0.0.1");
}

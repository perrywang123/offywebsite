// @vitest-environment node
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, it, expect, vi } from "vitest";
import { env } from "@/lib/env";
import { signature } from "@/server/kol/core";
import { giftRulePath, giftRuleSignature, TOTE_GIFT_RULE_ID } from "./gift-rules";
import { readInternalGiftRules } from "./product-gifts";
import { giftReader } from "./gift-reader";

const original = { ...env };
afterEach(() => {
  Object.assign(env, original, {
    OFFY_GIFT_READER_SECRET: original.OFFY_GIFT_READER_SECRET,
    SHOPIFY_GIFT_RULES_URL: original.SHOPIFY_GIFT_RULES_URL,
    KOL_WORKER_SECRET: original.KOL_WORKER_SECRET,
  });
  vi.unstubAllGlobals();
});
const secret = "g".repeat(40);
const id = TOTE_GIFT_RULE_ID;
const items = (id: string) => ({
  __typename: "DiscountCollections",
  collections: {
    nodes: [{ id: "gid://shopify/Collection/" + id }],
    pageInfo: { hasNextPage: false },
  },
});
function result(minimum: number) {
  return {
    nodes: [
      {
        id,
        automaticDiscount: {
          __typename: "DiscountAutomaticBxgy",
          status: "ACTIVE",
          startsAt: "2020-01-01T00:00:00Z",
          endsAt: null,
          usesPerOrderLimit: 1,
          context: { __typename: "DiscountBuyerSelectionAll" },
          customerBuys: {
            isOneTimePurchase: true,
            value: { quantity: minimum },
            items: items("11"),
          },
          customerGets: {
            appliesOnOneTimePurchase: true,
            value: { quantity: { quantity: 1 }, effect: { percentage: 1 } },
            items: items("22"),
          },
        },
      },
    ],
  };
}
it("uses a standalone live reader without a KOL secret, never contacts admin or accepts arbitrary GraphQL", async () => {
  const request = vi
    .fn<(query: string, variables: Record<string, unknown>) => Promise<ReturnType<typeof result>>>()
    .mockResolvedValue(result(3));
  const server = giftReader(secret, request).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const url = origin + giftRulePath;
    Object.assign(env, {
      OFFY_RUNTIME_ROLE: "storefront",
      OFFY_INTEGRATION_TEST: "true",
      OFFY_GIFT_READER_SECRET: secret,
      KOL_WORKER_SECRET: undefined,
      SHOPIFY_GIFT_RULES_URL: url,
    });
    const post = (path: string, body: string, key = secret) =>
      fetch(origin + path, {
        method: "POST",
        body,
        headers: { "x-offy-gift-signature": signature(giftRuleSignature + body, key) },
      });
    expect((await post("/admin", JSON.stringify([id]))).status).toBe(404);
    expect((await post(giftRulePath, JSON.stringify([id]), "worker")).status).toBe(404);
    expect((await post(giftRulePath, "a".repeat(1100))).status).toBe(404);
    expect((await post(giftRulePath, JSON.stringify({ query: "mutation { update }" }))).ok).toBe(
      false,
    );
    expect(request).not.toHaveBeenCalled();
    expect(await readInternalGiftRules([id])).toMatchObject([{ minimum: 3, usesPerOrderLimit: 1 }]);
    const [query, params] = request.mock.calls[0];
    expect(query).toContain("query OffyGiftRules");
    expect(params).toEqual({ ids: [id] });
    request.mockResolvedValueOnce(result(6));
    expect(await readInternalGiftRules([id])).toMatchObject([{ minimum: 6 }]);
    request.mockRejectedValueOnce(new Error("unavailable"));
    expect(await readInternalGiftRules([id])).toEqual([]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
it("does not silently use admin, worker auth, redirects or untrusted destinations", async () => {
  const fetcher = vi.fn(async () => Response.json({ rules: [] }));
  vi.stubGlobal("fetch", fetcher);
  Object.assign(env, {
    OFFY_RUNTIME_ROLE: "storefront",
    OFFY_GIFT_READER_SECRET: secret,
    KOL_WORKER_SECRET: "k".repeat(40),
    OFFY_INTEGRATION_TEST: "false",
  });
  for (const host of [
    "admin:3000",
    "gift-reader:3000@attacker.test",
    "gift-reader:3000/extra",
    "127.0.0.1:3000",
  ]) {
    env.SHOPIFY_GIFT_RULES_URL = "http://" + host + giftRulePath;
    expect(await readInternalGiftRules([id])).toEqual([]);
  }
  expect(fetcher).not.toHaveBeenCalled();
  env.SHOPIFY_GIFT_RULES_URL = "http://gift-reader:3000" + giftRulePath;
  await readInternalGiftRules([id]);
  expect(fetcher).toHaveBeenCalledWith(
    env.SHOPIFY_GIFT_RULES_URL,
    expect.objectContaining({
      cache: "no-store",
      redirect: "error",
      headers: expect.objectContaining({
        "x-offy-gift-signature": signature(giftRuleSignature + JSON.stringify([id]), secret),
      }),
    }),
  );
});
it("routes the live combined host to the isolated reader; a missing key cannot use worker authority", async () => {
  const fetcher = vi.fn(async () => Response.json({ rules: [] }));
  vi.stubGlobal("fetch", fetcher);
  Object.assign(env, {
    NODE_ENV: "production",
    OFFY_RUNTIME_ROLE: "combined",
    KOL_WORKER_SECRET: "k".repeat(40),
    OFFY_GIFT_READER_SECRET: undefined,
    SHOPIFY_GIFT_RULES_URL: "http://gift-reader:3000" + giftRulePath,
  });
  expect(await readInternalGiftRules([id])).toEqual([]);
  expect(fetcher).not.toHaveBeenCalled();
  env.OFFY_GIFT_READER_SECRET = secret;
  await readInternalGiftRules([id]);
  expect(fetcher).toHaveBeenCalledWith(
    env.SHOPIFY_GIFT_RULES_URL,
    expect.objectContaining({
      headers: expect.objectContaining({
        "x-offy-gift-signature": signature(giftRuleSignature + JSON.stringify([id]), secret),
      }),
    }),
  );
  env.SHOPIFY_GIFT_RULES_URL = "http://admin:3000" + giftRulePath;
  await readInternalGiftRules([id]);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import {
  giftRuleIds,
  giftRulePath,
  giftRuleSignature,
  readGiftRules,
  type GiftRule,
} from "./gift-rules";

type RequestDiscounts = Parameters<typeof readGiftRules>[1];

// This listener has no admin router, generic GraphQL forwarding, database or worker.
export function giftReader(secret: string, query: RequestDiscounts) {
  if (secret.trim().length < 32) throw new Error("missing_gift_reader_secret");
  const pending = new Map<string, Promise<GiftRule[]>>();
  return createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    const finish = (status: number, body?: object) => {
      res.writeHead(status, { "Cache-Control": "no-store", "Content-Type": "application/json" });
      res.end(body && JSON.stringify(body));
    };
    const length = Number(req.headers["content-length"]);
    const proof = req.headers["x-offy-gift-signature"];
    if (
      req.method !== "POST" ||
      req.url !== giftRulePath ||
      !(length > 0 && length <= 1024) ||
      typeof proof !== "string" ||
      !/^[\w-]{43}$/.test(proof)
    )
      return finish(404);
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const expected = createHmac("sha256", secret)
        .update(giftRuleSignature)
        .update(body)
        .digest("base64url");
      if (body.length !== length || !timingSafeEqual(Buffer.from(expected), Buffer.from(proof)))
        return finish(404);
      const ids = giftRuleIds.parse(JSON.parse(body.toString("utf8")));
      const key = JSON.stringify([...new Set(ids)].sort());
      let work = pending.get(key);
      if (!work) {
        work = readGiftRules(ids, query).finally(() => pending.delete(key));
        pending.set(key, work);
      }
      finish(200, { rules: await work });
    } catch {
      finish(503, { error: "gift_rules_unavailable" });
    }
  });
}

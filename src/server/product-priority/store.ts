import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  markets,
  priorityFacts,
  reason,
  type PriorityVersion,
  type PriorityCatalog,
  type Market,
} from "@/lib/catalog/product-priority";
import { formatPrice } from "@/lib/pricing";
import { getLiveProducts, getLiveSeriesList } from "@/server/catalog/live";
import { productPriority } from "@/server/db/schema";
import { getDb } from "@/server/db/client";
import { AccessError } from "@/server/kol/auth";
import { audit } from "@/server/kol/core";
import type { Db } from "@/server/kol/db";

const id = z.string().regex(/^[1-9]\d{0,23}$/);
const ids = z
  .array(id)
  .max(999)
  .refine((values) => new Set(values).size === values.length);
const revision = z.number().int().nonnegative();
const version = z.object({ revision, live: ids, previous: ids.nullable() });
const marketSchema = z.enum(Object.keys(markets) as [Market, ...Market[]]);
const inputSchema = z.strictObject({ revision, ids, sources: z.record(id, marketSchema) });

export function loadPriority(db: Db): PriorityVersion {
  const row = db.select().from(productPriority).where(eq(productPriority.id, 1)).get();
  return row ? version.parse(row) : { revision: 0, live: [], previous: null };
}
export function publishedPriority() {
  try {
    return loadPriority(getDb()).live;
  } catch (error) {
    if (!(error instanceof Error && error.message.includes("no such table: product_priority")))
      console.warn("[product-priority] Unavailable, using current Shopify order");
    return [];
  }
}

export async function readPriorityCatalog(
  db: Db,
  country: string | null,
): Promise<PriorityCatalog> {
  const market = marketSchema.parse(country ?? "US");
  const [items, series] = await Promise.all([
    getLiveProducts(market),
    getLiveSeriesList(true).catch(() => []),
  ]).catch(() => {
    throw new AccessError("priority_unavailable", 503);
  });
  const labels = new Map<string, string>(series.map((s) => [s.slug, s.name.en]));
  const products = items.map((p) => ({
    ...priorityFacts(p),
    handle: p.code,
    title: p.name.en,
    series: labels.get(p.series) ?? (p.series === "merch" ? "周边" : p.series),
    price: formatPrice(p.priceCents, p.currency),
    currency: p.currency,
    photo: p.images[0] ?? null,
    date:
      p.purchaseStatus?.kind === "restocking" ? (p.purchaseStatus.expectedShipDate ?? null) : null,
  }));
  if (products.some((p) => !p.id)) throw new AccessError("priority_unavailable", 503);
  return { ...loadPriority(db), market, products };
}

export async function publishPriority(
  db: Db,
  input: unknown,
  adminId: string,
  read = getLiveProducts,
): Promise<PriorityVersion> {
  const edit = inputSchema.parse(input);
  const current = loadPriority(db);
  if (current.revision !== edit.revision) throw new AccessError("priority_changed", 409);
  // Existing IDs may be paused. A restore must retain them even when the operator is viewing another market.
  const retained = new Set([...current.live, ...(current.previous ?? [])]);
  const additions = new Map<Market, string[]>();
  for (const key of edit.ids) {
    if (retained.has(key)) continue;
    const market = edit.sources[key];
    if (!market) throw new AccessError("priority_ineligible", 400);
    const group = additions.get(market) ?? [];
    group.push(key);
    additions.set(market, group);
  }
  await Promise.all(
    [...additions].map(async ([market, keys]) => {
      const products = await read(market).catch(() => {
        throw new AccessError("priority_unavailable", 503);
      });
      const eligible = new Set(
        products
          .map(priorityFacts)
          .filter((p) => !reason(p))
          .map((p) => p.id),
      );
      if (keys.some((key) => !eligible.has(key))) throw new AccessError("priority_ineligible", 400);
    }),
  );
  return db.transaction(
    (tx) => {
      if (loadPriority(tx).revision !== edit.revision)
        throw new AccessError("priority_changed", 409);
      const published = { revision: edit.revision + 1, live: edit.ids, previous: current.live };
      tx.insert(productPriority)
        .values({ id: 1, ...published })
        .onConflictDoUpdate({ target: productPriority.id, set: published })
        .run();
      audit(tx, adminId, "product_priority.publish", "1", {
        revision: published.revision,
        count: published.live.length,
      });
      return published;
    },
    { behavior: "immediate" },
  );
}

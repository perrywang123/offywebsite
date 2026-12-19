import type { Product } from "./types";
import { isOrderGiftCode } from "../order-gifts";

export const markets = { US: "美国", CN: "中国大陆", HK: "中国香港", GB: "英国", SG: "新加坡" };
export type Market = keyof typeof markets;
export type PriorityVersion = { revision: number; live: string[]; previous: string[] | null };
export type PriorityEdit = { revision: number; ids: string[]; sources: Record<string, Market> };

export function priorityFacts(product: Product) {
  const id =
    product.shopifyProductId?.match(/^gid:\/\/shopify\/Product\/([1-9]\d{0,23})$/)?.[1] ?? "";
  const status: "soon" | "hold" | "sold" | "pre" | "sale" = product.isUpcoming
    ? "soon"
    : product.purchaseStatus?.kind === "on-hold"
      ? "hold"
      : !product.isAvailable
        ? "sold"
        : product.purchaseStatus?.kind === "restocking"
          ? "pre"
          : "sale";
  return {
    id,
    status,
    merch: product.series === "merch",
    gift: isOrderGiftCode(product.code) || product.priceCents === 0,
    display: !!product.displayOnly || product.isQuoteOnly,
  };
}
type Facts = ReturnType<typeof priorityFacts>;
export type PriorityItem = Facts & {
  title: string;
  handle: string;
  series: string;
  price: string;
  currency: string;
  photo: string | null;
  date: string | null;
};
export type PriorityCatalog = PriorityVersion & { market: Market; products: PriorityItem[] };

export function reason(p: Facts | undefined, sim: readonly string[] = []) {
  if (!p) return "本市场不可见";
  if (!p.id) return "缺少商品 ID";
  if (p.gift) return "赠品";
  if (p.display) return "仅展示";
  if (p.merch) return "周边";
  if (sim.includes(p.id)) return "模拟售罄";
  if (p.status === "soon") return "未开售";
  if (p.status === "hold" || p.status === "sold") return "已售罄";
  return "";
}

// Partition the existing market list. Never create products from stored IDs or sort cached arrays in place.
function partition<T>(products: T[], order: string[], facts: (p: T) => Facts, sim: string[]) {
  const wanted = new Set(order);
  const promoted = new Map<string, T>();
  const rest: T[] = [];
  for (const product of products) {
    const p = facts(product);
    if (wanted.has(p.id) && !reason(p, sim)) promoted.set(p.id, product);
    else rest.push(product);
  }
  const active = [...wanted].filter((id) => promoted.has(id));
  return { active, items: [...active.map((id) => promoted.get(id)!), ...rest] };
}

export function prioritize(products: Product[], order: string[]) {
  return order.length ? partition(products, order, priorityFacts, []).items : products;
}
export function arrange<T extends Facts>(products: T[], order: string[], sim: string[] = []) {
  const result = partition(products, order, (p) => p, sim);
  return { ...result, roster: result.items.filter((p) => !p.merch) };
}
export function move(ids: string[], id: string, rank: number) {
  if (!ids.includes(id) || !Number.isInteger(rank)) return ids;
  const rest = ids.filter((i) => i !== id);
  rest.splice(Math.max(0, rank - 1), 0, id);
  return rest;
}

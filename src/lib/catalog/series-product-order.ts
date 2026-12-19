import type { PreviewProduct, SeriesCatalog, SeriesEntry, SeriesMarket } from "./series-navigation";
import type { PriorityItem } from "./product-priority";

export type OrderVersion = { revision: number; live: string[]; previous: string[] | null };
export type OrderDraft = { revision: number; ids: string[]; sources: Record<string, SeriesMarket> };
export const emptyOrder: OrderVersion = { revision: 0, live: [], previous: null };
type Facts = Pick<PriorityItem, "id" | "status">;
export const isSold = (p: Facts) => p.status === "sold" || p.status === "hold";

// Always work on a copy. All Products and the home roster use the original Shopify order.
export function arrangeSeries<T>(
  items: readonly T[],
  order: readonly string[],
  facts: (p: T) => Facts,
  simulate?: string,
  manual = false,
): T[] {
  const ranks = new Map(order.map((id, i) => [id, i]));
  const rows = items.map((item) => {
    const p = facts(item);
    return {
      item,
      rank: ranks.get(p.id) ?? order.length,
      tail: !manual && (isSold(p) || (!!simulate && p.id === simulate)),
    };
  });
  return rows.sort((a, b) => Number(a.tail) - Number(b.tail) || a.rank - b.rank).map((r) => r.item);
}

// Use only the currently visible slots. Missing members keep their position across market changes.
export function mergeSlots(saved: readonly string[], visible: readonly string[]) {
  const set = new Set(visible);
  let i = 0;
  return saved.map((id) => (set.has(id) ? visible[i++] : id)).concat(visible.slice(i));
}
export function members(data: SeriesCatalog, entry: SeriesEntry): PreviewProduct[] {
  const map = new Map(data.products.map((p) => [p.handle, p]));
  return entry.items.flatMap((handle) => map.get(handle) ?? []);
}
export function previewOrder(
  data: SeriesCatalog,
  entry: SeriesEntry,
  ids?: string[],
  simulate?: string,
) {
  const order = ids ?? data.orders?.[entry.id]?.live ?? [];
  return arrangeSeries(members(data, entry), order, (p) => p, simulate).map((p) =>
    !!simulate && p.id === simulate ? { ...p, status: "sold" as const } : p,
  );
}

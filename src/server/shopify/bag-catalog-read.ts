import { AsyncLocalStorage } from "node:async_hooks";
import { setTimeout as pause } from "node:timers/promises";
import { CatalogUnavailableError, storefrontRequest } from "./storefront";

// The bag waits 10s. Reserve time for the response and share one extra read
// across all Shopify branches/pages of this request, never across shoppers.
const scope = new AsyncLocalStorage<{
  deadline: number;
  signal: AbortSignal;
  retried: boolean;
  closed: boolean;
}>();

export async function withBagCatalogReads<T>(signal: AbortSignal, load: () => Promise<T>) {
  const state = { deadline: performance.now() + 8000, signal, retried: false, closed: false };
  try {
    return await scope.run(state, load);
  } catch (error) {
    console.warn("bag_catalog_unavailable", {
      reason: error instanceof CatalogUnavailableError ? error.reason : "internal",
      retried: state.retried,
    });
    throw error;
  } finally {
    state.closed = true;
  }
}

export async function catalogPage(
  key: string,
  query: string,
  variables: Record<string, unknown>,
  fetchImpl: typeof fetch,
) {
  const state = scope.getStore();
  if (!state || !/^query (Collections|CollectionProducts|ProductsOutsideCollections)\(/.test(query))
    return storefrontRequest(key, query, variables, fetchImpl);

  const remaining = () => Math.floor(state.deadline - performance.now());
  const read = () => {
    const ms = Math.min(5000, remaining());
    if (ms <= 0 || state.signal.aborted || state.closed)
      throw new CatalogUnavailableError("timeout");
    return storefrontRequest(key, query, variables, fetchImpl, ms);
  };
  try {
    return await read();
  } catch (error) {
    if (
      !(error instanceof CatalogUnavailableError) ||
      !["timeout", "network", "http_5xx"].includes(error.reason) ||
      state.retried ||
      state.closed ||
      state.signal.aborted ||
      remaining() < 500
    )
      throw error;
    state.retried = true;
    await pause(120);
    if (state.closed || state.signal.aborted) throw error;
    return read();
  }
}

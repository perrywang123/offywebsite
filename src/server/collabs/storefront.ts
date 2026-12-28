import {
  createShopifyRequestContext,
  createStorefrontClient,
  handleShopifyRoutes,
  type I18nConfig,
} from "@shopify/hydrogen";
import { NextResponse } from "next/server";
import { env, isShopifyConfigured } from "@/lib/env";
import { safeStorefrontTarget } from "@/lib/collabs/links";
import { pickCountry } from "@/lib/geo";
import { collabsMode } from "./mode";
import { metaConfig } from "../meta/config";
export const DISCOUNT_COOKIE = "offy_collabs_discount";
export function getDiscount(headers: Headers) {
  const value = headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${DISCOUNT_COOKIE}=`))
    ?.slice(DISCOUNT_COOKIE.length + 1);
  if (!value) return undefined;
  try {
    const code = decodeURIComponent(value);
    return /^[A-Za-z0-9_-]{1,64}$/.test(code) ? code : undefined;
  } catch {
    return undefined;
  }
}
// Keep Hydrogen session / consent cookies, never Offy admin or lookalike cookies.
function shopifyCookies(headers: Headers) {
  return (headers.get("cookie") ?? "")
    .split(";")
    .map((value) => value.trim())
    .filter((value) =>
      /^(?:_shopify_[a-zA-Z0-9_-]+|_tracking_consent|localization|cart)=/.test(value),
    )
    .join("; ");
}
export function trackingContext(request: Request, country: string, locale: string) {
  const headers = new Headers(request.headers);
  headers.set("cookie", shopifyCookies(headers));
  const incoming = new URL(request.url),
    canonical = new URL(env.SITE_URL);
  // Next.js may expose an internal container URL behind Nginx. Never send that
  // origin to Shopify or trust a caller-supplied forwarded host.
  canonical.pathname = incoming.pathname;
  canonical.search = incoming.search;
  canonical.hash = "";
  const safe = {
    url: canonical.toString(),
    method: request.method,
    signal: request.signal,
    headers,
  };
  return createShopifyRequestContext({
    request: safe,
    i18n: { country: country as I18nConfig["country"], language: locale === "zh" ? "ZH_CN" : "EN" },
  });
}
export function storefrontClient(request: Request) {
  const context = trackingContext(request, pickCountry(request.headers), "en");
  const client = createStorefrontClient({
    type: "public",
    requestContext: context,
    config: {
      storeDomain: env.SHOPIFY_STORE_DOMAIN ?? "",
      publicStorefrontToken: env.SHOPIFY_STOREFRONT_TOKEN,
      apiVersion: env.SHOPIFY_API_VERSION,
      storefrontId: env.SHOPIFY_STOREFRONT_ID,
      defaultTimeoutInMs: 10000,
    },
  });
  return { client, context };
}
/** Exposes only first-party analytics/consent endpoints, never arbitrary Shopify administration. */
export function isTrackingPath(path: string) {
  return (
    /^\/api\/(?:unstable|2\d{3}-\d{2})\/graphql\.json$/.test(path) ||
    /^\/__shopify\/(?:collect|api\/(?:collect|(?:unstable|2\d{3}-\d{2})\/graphql\.json)|services\/privacy_consent)\/?$/.test(
      path,
    )
  );
}
export async function trackingProxy(request: Request) {
  if (
    (!collabsMode() && !metaConfig().enabled) ||
    !isShopifyConfigured() ||
    !isTrackingPath(new URL(request.url).pathname)
  )
    return new Response("Not found", { status: 404 });
  if (!["GET", "POST", "HEAD", "OPTIONS"].includes(request.method))
    return new Response(null, { status: 405 });
  const origin = request.headers.get("origin");
  if (
    (origin && origin !== new URL(env.SITE_URL).origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return new Response(null, { status: 403 });
  }
  // The generic Hydrogen API proxy forwards other incoming headers by default.
  // Forward the browser SDK contract only. In particular, omit proxy and private tokens.
  const headers = new Headers();
  for (const name of [
    "accept",
    "accept-language",
    "content-type",
    "origin",
    "referer",
    "user-agent",
    "sec-gpc",
    "shopify-storefront-consent-management",
    "shopify-storefront-id",
    "x-shopify-storefront-access-token",
    "x-shopify-uniquetoken",
    "x-shopify-visittoken",
    "x-requested-with",
    "access-control-request-method",
    "access-control-request-headers",
  ]) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set("cookie", shopifyCookies(request.headers));
  try {
    const safe = new Request(request, { headers }),
      { client, context } = storefrontClient(safe);
    return (
      (await handleShopifyRoutes({
        request: safe,
        requestContext: context,
        storefrontClient: client,
      })) ?? new Response("Not found", { status: 404 })
    );
  } catch {
    // Analytics/consent transport failures stay outside commerce and do not
    // expose upstream details or generate unhandled application exceptions.
    return Response.json(
      { error: "tracking_unavailable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
export function discountRedirect(request: Request, code: string) {
  if (!collabsMode()) return new Response("Not found", { status: 404 });
  try {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(code)) throw new Error();
    const source = new URL(request.url),
      target = new URL(
        safeStorefrontTarget(source.searchParams.get("redirect") || "/"),
        env.SITE_URL,
      );
    for (const [key, value] of source.searchParams)
      if (key !== "redirect" && !target.searchParams.has(key)) target.searchParams.set(key, value);
    const response = NextResponse.redirect(target, {
      status: 303,
      headers: { "Cache-Control": "no-store, private" },
    });
    response.cookies.set(DISCOUNT_COOKIE, code, {
      httpOnly: true,
      secure: target.protocol === "https:",
      sameSite: "lax",
      path: "/",
    });
    return response;
  } catch {
    return new Response("Invalid discount link", {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export async function resolveCollabsRedirect(path: string): Promise<string | null> {
  const { handleShopifyRedirects } = await import("@shopify/hydrogen");
  const request = new Request(new URL(safeStorefrontTarget(path), env.SITE_URL));
  const { client } = storefrontClient(request);
  const response = await handleShopifyRedirects({
    request,
    storefrontClient: client,
    routeTemplates: {
      product: "/products/:productHandle",
      collection: "/collections/:collectionHandle",
      cart: "/cart",
    },
  });
  return response?.headers.get("location") ?? null;
}

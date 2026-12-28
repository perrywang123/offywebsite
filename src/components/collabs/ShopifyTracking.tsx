"use client";
import { useEffect, useRef, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { ShopifyScripts } from "@shopify/hydrogen/react";
import { AnalyticsEvent, type I18nConfig, type ProductPayload } from "@shopify/hydrogen";

type Props = { shopId: string; storefrontId: string; domain: string; country: string };
/** Official consent-gated analytics. A tracking failure never blocks shopping. */
export function ShopifyTrackingScripts({ shopId, storefrontId, domain, country }: Props) {
  const router = useRouter();
  return (
    <ShopifyScripts
      shop={{ shopId, storefrontId, myshopifyDomain: domain }}
      analytics={{ channel: "headless" }}
      consent={{ mode: "default-banner" }}
      i18n={{ country: country as I18nConfig["country"], language: "EN" }}
      webMcp={false}
      navigate={(url) => router.push(url)}
      routes={{
        product: "/products/:productHandle",
        collection: "/collections/:collectionHandle",
        collectionList: "/products",
        cart: "/cart",
        policy: "/policies/:policyHandle",
      }}
    />
  );
}
type Resource = { path: string } & (
  { product: ProductPayload } | { collection: { id: string; handle: string } }
);
function Tracker({ resource }: { resource?: Resource }) {
  const pathname = usePathname(),
    search = useSearchParams(),
    last = useRef("");
  useEffect(() => {
    // A previous page may remain mounted while a new route streams in.
    if (resource && pathname !== resource.path && pathname !== encodeURI(resource.path)) return;
    const key = pathname + "?" + search.toString();
    let attempts = 0;
    const publish = () => {
      try {
        if (last.current === key) return true;
        const shopify = window.Shopify;
        const bus = shopify?.analytics;
        if (!bus) return false;
        if (
          (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl ||
          shopify.customerPrivacy?.analyticsProcessingAllowed?.() === false
        )
          return true;
        // The official bus manages pending consent and fills in the full landing URL.
        // Do not retry a publish that may have already reached one of its destinations.
        last.current = key;
        if (!resource) bus.publish(AnalyticsEvent.PAGE_VIEWED);
        else if ("product" in resource)
          bus.publish(AnalyticsEvent.PRODUCT_VIEWED, { products: [resource.product] });
        else bus.publish(AnalyticsEvent.COLLECTION_VIEWED, { collection: resource.collection });
        return true;
      } catch {
        return true;
      }
    };
    document.addEventListener("visitorConsentCollected", publish);
    const timer = publish()
      ? undefined
      : setInterval(() => {
          if (publish() || ++attempts > 40) clearInterval(timer);
        }, 250);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visitorConsentCollected", publish);
    };
  }, [pathname, search, resource]);
  return null;
}
export function ShopifyPageTracking({ resource }: { resource?: Resource }) {
  return (
    <Suspense fallback={null}>
      <Tracker resource={resource} />
    </Suspense>
  );
}

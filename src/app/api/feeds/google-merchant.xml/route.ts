import { merchantCountry } from "@/lib/merchant-market";
import { merchantFeed } from "@/server/catalog/merchant-feed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams.getAll("country");
  const country = params.length > 1 ? undefined : merchantCountry(params[0] ?? "US");
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (!country) return new Response("Unsupported country", { status: 400, headers });
  try {
    const xml = await merchantFeed(country);
    return new Response(xml, {
      headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" },
    });
  } catch {
    console.warn("Merchant feed unavailable", { country });
    return new Response("Catalog unavailable", {
      status: 503,
      headers: { ...headers, "Retry-After": "60" },
    });
  }
}

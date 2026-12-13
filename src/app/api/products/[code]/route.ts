import { NextResponse } from "next/server";
import { pickCountry } from "@/lib/geo";
import { getLiveProductByCode } from "@/server/catalog/live";
import { TOTE_GIFT_CODE, TOTE_GIFT_NAME } from "@/lib/tote-gift";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  // 价格按发起请求的访客所在国家对应的市场币种返回(与页面展示一致)。
  try {
    const country = pickCountry(request.headers);
    const expected = request.headers.get("X-Offy-Expected-Country");
    if (expected && expected !== country)
      return NextResponse.json(
        { error: "destination_changed" },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    // 实时解析:供商品详情页之外的客户端场景(购物车抽屉)按 code 实时校验/渲染。
    const product = await getLiveProductByCode(code, country);
    if (!product || product.isUpcoming) {
      return NextResponse.json(
        { error: "product_not_found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    const isToteGift = code === TOTE_GIFT_CODE;
    const variantId = isToteGift ? new URL(request.url).searchParams.get("variant") : null;
    const giftStyle = product.toteGift?.styles.find(({ id }) => id === variantId);
    if (isToteGift && !giftStyle)
      return NextResponse.json(
        { error: "gift_style_required" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );

    return NextResponse.json(
      {
        product: {
          code: product.code,
          slug: product.slug,
          name: giftStyle ? { en: TOTE_GIFT_NAME, zh: TOTE_GIFT_NAME } : product.name,
          price: {
            currency: (giftStyle?.currency ?? product.currency).toLowerCase(),
            amountCents: giftStyle?.priceCents ?? product.priceCents,
          },
          series: product.series,
          dimensions: product.dimensions,
          emotionTags: product.emotionTags,
          images: giftStyle?.image ? [giftStyle.image] : product.images,
          available:
            product.purchaseStatus?.kind !== "on-hold" &&
            (giftStyle?.available ?? product.isAvailable),
          purchaseStatus: product.purchaseStatus,
          isRestocking: product.purchaseStatus?.kind === "restocking" ? true : undefined,
          maxQuantityPerOrder: giftStyle ? 1 : product.maxQuantityPerOrder,
          ...(giftStyle ? { variantId: giftStyle.id, styleName: giftStyle.name } : {}),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "catalog_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } },
    );
  }
}

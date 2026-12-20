import { fetchProductDetailMedia, type DetailPhoto } from "@/server/shopify/product-detail-media";
import { getPublishedProductDetailContent } from "@/server/product-detail-content/store";
import { DetailPhotoSection } from "./DetailPhotoSection";

export async function ProductDetailPhotos({
  handle,
  country,
  allowCustomGuides = true,
}: {
  handle: string;
  country: string;
  allowCustomGuides?: boolean;
}) {
  const { guides: guideConfig } = getPublishedProductDetailContent();
  if (!guideConfig.enabled) return null;

  if (guideConfig.source === "custom") {
    if (!allowCustomGuides) return null;
    const customGuides: DetailPhoto[] = guideConfig.items
      .filter((item) => item.enabled && item.image.trim().length > 0)
      .map((item) => ({
        url: item.image,
        alt: item.alt,
        width: item.width,
        height: item.height,
      }));
    return customGuides.length ? <DetailPhotoSection details={[]} guides={customGuides} /> : null;
  }

  const { guides } = await fetchProductDetailMedia(handle, country);
  // Pause the separate close-up section while its layout is under review.
  return guides.length ? <DetailPhotoSection details={[]} guides={guides} /> : null;
}

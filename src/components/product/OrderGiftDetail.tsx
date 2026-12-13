"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import type { DescriptionBlock } from "@/lib/description-html";
import { TOTE_GIFT_CODE, TOTE_GIFT_MINIMUM, type ToteGiftStyles } from "@/lib/tote-gift";
import { orderGiftNames, type OrderGiftCode } from "@/lib/order-gifts";
import { useCart } from "@/components/cart/CartProvider";
import { useOrderGiftEligibility } from "@/components/cart/useOrderGiftEligibility";
import type { ProductPurchaseStatus } from "@/lib/catalog/purchase-status";
import { ProductGallery } from "./ProductGallery";
import { ProductStatusNotice } from "./ProductStatusNotice";
import styles from "./tote-gift.module.css";

const actionClass =
  "bg-ink text-cream flex min-h-12 w-full items-center justify-center rounded-full px-5 text-center text-sm font-semibold hover:bg-brown-600 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:bg-cream-deep disabled:text-ink-soft aria-disabled:bg-cream-deep aria-disabled:text-ink-soft";

export function OrderGiftDetail({
  code,
  gift,
  images,
  description,
  initialVariantId,
  rewardVariantId,
  available,
  purchaseStatus,
}: {
  code: OrderGiftCode;
  gift?: ToteGiftStyles;
  images: string[];
  description: DescriptionBlock[];
  initialVariantId?: string;
  rewardVariantId?: string;
  available?: boolean;
  purchaseStatus?: ProductPurchaseStatus;
}) {
  const picker = useRef<HTMLFieldSetElement>(null);
  const [selectedId, setSelectedId] = useState(initialVariantId);
  const { lines, catalog, addToteGift, addSwanGift } = useCart();
  const onHold =
    purchaseStatus?.kind === "on-hold" || catalog[code]?.purchaseStatus?.kind === "on-hold";
  const { data, retry } = useOrderGiftEligibility(code, lines, !onHold);
  const name = orderGiftNames[code];
  const minimum = data?.minimum ?? (code === TOTE_GIFT_CODE ? TOTE_GIFT_MINIMUM : undefined);
  const offer = minimum ? `Free with ${minimum} eligible OFFYs` : "Gift with purchase";
  const selected = gift?.styles.find(({ id }) => id === selectedId);
  const variantId = gift ? selected?.id : rewardVariantId;
  const inBag = lines.find((line) => line.code === code);
  const alreadyAdded = inBag?.quantity === 1 && (!gift || inBag.variantId === variantId);
  const selectedImage = selected?.image;
  const gallery = selectedImage
    ? [selectedImage, ...images.filter((image) => image !== selectedImage)]
    : images;

  function chooseStyle(id: string) {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("variant", id.split("/").at(-1)!);
    window.history.replaceState(null, "", url);
  }

  function focusStylePicker() {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    const fieldset = picker.current;
    const firstStyle =
      fieldset?.querySelector<HTMLInputElement>('input[data-available="true"]') ??
      fieldset?.querySelector<HTMLInputElement>('input[name="tote-style"]');
    firstStyle?.focus({ preventScroll: true });
    fieldset?.scrollIntoView({ behavior, block: "center" });
  }

  let action;
  if (onHold) action = <ProductStatusNotice status={{ kind: "on-hold" }} className="py-1.5" />;
  else if (gift && !selected)
    action = (
      <button className={actionClass} type="button" onClick={focusStylePicker}>
        Choose a style
      </button>
    );
  else if (!variantId || !(gift ? selected?.available : available))
    action = (
      <button className={actionClass} type="button" disabled>
        Sold out
      </button>
    );
  else if (data === undefined)
    action = (
      <button className={actionClass} type="button" disabled>
        Checking gift eligibility…
      </button>
    );
  else if (data === null)
    action = (
      <button className={actionClass} type="button" onClick={retry}>
        Recheck gift eligibility
      </button>
    );
  else if (!data.availableVariantIds.includes(variantId))
    action = (
      <button className={actionClass} type="button" disabled>
        {gift ? "Style unavailable as a gift" : "Gift unavailable"}
      </button>
    );
  else if (data.qualifyingQuantity < data.minimum)
    action = (
      <Link className={actionClass} href="/products">
        Shop OFFYs
      </Link>
    );
  else
    action = (
      <button
        className={actionClass}
        type="button"
        aria-disabled={alreadyAdded}
        onClick={() => {
          if (alreadyAdded) return;
          if (gift) addToteGift(variantId);
          else addSwanGift();
        }}
      >
        {alreadyAdded ? "Gift added" : inBag && gift ? "Change gift style" : "Add gift to bag"}
      </button>
    );

  const actions = (
    <>
      {!onHold && purchaseStatus?.kind === "restocking" && (
        <ProductStatusNotice status={purchaseStatus} className="mb-2.5" />
      )}
      {action}
    </>
  );

  return (
    <>
      <div className="container-site py-4 md:py-8">
        <nav
          aria-label="Breadcrumb"
          className="text-ink-soft mb-3 flex items-center gap-2 text-sm md:mb-5"
        >
          <Link href="/products" className="link-line tap-target--quiet">
            Shop
          </Link>
          <span aria-hidden>/</span>
          <span>{gift ? "Goods" : "Gifts"}</span>
        </nav>
        <div className="grid items-start gap-5 md:grid-cols-[6fr_5fr] md:gap-8 lg:gap-12">
          <div className={`${styles.gallery} rounded-card bg-paper min-w-0 p-2`}>
            <ProductGallery images={gallery} alt={name} sizes="(max-width: 767px) 100vw, 55vw" />
          </div>
          <section aria-labelledby="order-gift-name" className="min-w-0 md:pt-2 lg:pt-4">
            <h1
              id="order-gift-name"
              className="font-display text-ink text-3xl leading-tight font-semibold tracking-tight text-balance lg:text-4xl xl:text-[2.5rem]"
            >
              {name}
            </h1>
            {!onHold && (
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-ink text-base font-semibold">{offer}</p>
                <p className="text-ink-soft text-sm">
                  {gift ? "One tote per order." : "One gift per order."}
                </p>
              </div>
            )}
            {!gift && data && data.availableVariantIds.length > 0 && (
              <p role="status" className="text-ink-soft mt-2 text-sm">
                {Math.min(data.qualifyingQuantity, data.minimum)} of {data.minimum} eligible OFFYs
                in your bag
              </p>
            )}
            {gift && !onHold && (
              <fieldset ref={picker} className={styles.stylePicker}>
                <legend className="w-full">
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-semibold">{gift.optionName}</span>
                    {selected && (
                      <span aria-hidden="true" className="text-ink-soft text-sm">
                        {selected.name}
                      </span>
                    )}
                  </span>
                </legend>
                <div className={styles.styleGrid}>
                  {gift.styles.map((style) => {
                    const thumbnail = style.image ?? images[0];
                    return (
                      <label className={styles.styleOption} key={style.id}>
                        <input
                          type="radio"
                          name="tote-style"
                          className="sr-only"
                          value={style.id}
                          checked={selectedId === style.id}
                          data-available={style.available}
                          onChange={() => chooseStyle(style.id)}
                        />
                        <span className={styles.styleTile}>
                          <span className={styles.styleImage}>
                            {thumbnail && (
                              <Image
                                src={thumbnail}
                                alt=""
                                fill
                                sizes="(max-width: 767px) calc(50vw - 22px), 150px"
                                className="object-contain"
                              />
                            )}
                          </span>
                          <span className={styles.styleName}>
                            {style.name}
                            {!style.available && (
                              <span className="text-ink-soft block">Sold out</span>
                            )}
                          </span>
                          <span className={styles.check} aria-hidden="true">
                            ✓
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <div className="mt-4 hidden md:block">{actions}</div>
            {description.length > 0 && (
              <div className="border-cream-line text-ink-soft mt-5 max-w-[58ch] space-y-2.5 border-t pt-4 text-sm leading-relaxed md:mt-6">
                {description.map(({ text, bold }, index) => (
                  <p key={index} className={bold ? "font-semibold" : undefined}>
                    {text}
                  </p>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
      <div className="border-cream-line bg-cream sticky bottom-0 z-30 border-t md:hidden">
        <div className="container-site safe-b pt-2.5">
          {!onHold && (
            <div className="text-ink-soft mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
              <span className="text-ink font-semibold">{offer}</span>
              {selected && <span>{selected.name}</span>}
            </div>
          )}
          {actions}
        </div>
      </div>
    </>
  );
}

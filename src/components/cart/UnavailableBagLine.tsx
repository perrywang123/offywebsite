"use client";
import { Link } from "@/i18n/navigation";
import { toteGiftPath } from "@/lib/tote-gift";
/** Identity only: no previous market's title, image or price is carried over. */
export function UnavailableBagLine({
  quantity,
  onRemove,
  toteGift = false,
  onChooseStyle,
}: {
  quantity: number;
  onRemove: () => void;
  toteGift?: boolean;
  onChooseStyle?: () => void;
}) {
  return (
    <li className="border-cream-line flex items-center justify-between gap-4 border-b p-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {toteGift ? "Choose a tote style" : "Item unavailable for this destination"}
        </p>
        <p className="text-ink-muted mt-2 text-xs leading-relaxed">
          {toteGift ? (
            <>
              <Link href={toteGiftPath()} onClick={onChooseStyle} className="underline">
                Choose an available style
              </Link>{" "}
              or remove the tote gift to continue.
            </>
          ) : (
            <>Quantity: {quantity}. Change your destination or remove this item to continue.</>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="tap-target--quiet shrink-0 text-xs underline"
      >
        Remove
      </button>
    </li>
  );
}

import type { ReactNode } from "react";
import type { ComparisonView } from "./AdComparison";
import { decimal } from "@/server/kol/money";

export type Order = ComparisonView["result"]["orders"][number];
export type Line = ComparisonView["result"]["ads"][number];
export type Sheet = { type: "order" | "ad"; key: string } | { type: "guide" | "search" };
export type Open = (sheet: Sheet) => void;
export function amount(value: number, currency: string) {
  const [whole, fraction] = decimal(value, currency).split(".");
  return Number(whole).toLocaleString("en-US") + (fraction ? "." + fraction : "");
}
export function shortId(value?: string | null) {
  return value ? "…" + value.slice(-7) : "—";
}
export const num = (n: number | null | undefined) => n?.toLocaleString("en-US") ?? "—";
export function totals(orders: Order[]) {
  const money = new Map<string, { currency: string; paid: number; refunded: number }>();
  for (const o of orders) {
    const sum = money.get(o.currency) ?? { currency: o.currency, paid: 0, refunded: 0 };
    sum.paid += o.paid;
    sum.refunded += o.refunded;
    money.set(o.currency, sum);
  }
  return [...money.values()];
}

export function Money({ orders }: { orders: Order[] }) {
  if (!orders.length) return <>—</>;
  return (
    <span className="currency-list">
      {totals(orders).map(({ currency, paid, refunded }) => (
        <span key={currency}>
          {currency} {amount(paid, currency)}
          {refunded > 0 && (
            <span className="refund">
              退款 {currency} {amount(refunded, currency)}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
export function Stat({
  title,
  unit,
  note,
  children,
  green,
}: {
  title: string;
  unit?: string;
  note: ReactNode;
  children: ReactNode;
  green?: boolean;
}) {
  return (
    <div className={green ? "stat green" : "stat"}>
      <div>{title}</div>
      <strong>
        {children}
        {unit && <em>{unit}</em>}
      </strong>
      <small>{note}</small>
    </div>
  );
}
export function Seg({
  label,
  options,
  active,
  choose,
}: {
  label: string;
  options: [string, string];
  active: boolean;
  choose: (v: boolean) => void;
}) {
  return (
    <div role="group" aria-label={label} className="seg">
      {options.map((text, i) => (
        <button key={i} aria-pressed={active === (i === 1)} onClick={() => choose(i === 1)}>
          {text}
        </button>
      ))}
    </div>
  );
}
const glyphs = {
  search: "M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Z",
  calendar: "M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM3 10h18M8 3v4m8-4v4",
  info: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 11v5M12 7.5v.3",
  right: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  left: "m15 6-6 6 6 6",
  close: "M5 5l14 14M19 5 5 19",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  check: "m5 12 5 5L20 7",
  dash: "M6 12h12",
  warn: "M12 6v8m0 3v.5",
  pause: "M8 5v14m8-14v14",
  book: "M4 6a3 3 0 0 1 3-3h13v15H7a2 2 0 1 0 0 4h13M4 6v14M8 8h8m-8 4h5",
  filter:
    "M3 7h5m4 0h9M3 17h10m4 0h4M10 5a2 2 0 1 1 0 4 2 2 0 1 1 0-4Zm5 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z",
  clock: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6v6l4 2",
};
export function Icon({ name, s = 17 }: { name: keyof typeof glyphs; s?: number }) {
  return (
    <svg
      width={s}
      height={s}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}

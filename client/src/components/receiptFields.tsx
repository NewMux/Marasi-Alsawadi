import type { ReactNode } from "react";

// PRD Round 21, items 1-2: the facility booking and security deposit
// receipts printed with their values cut off. Each value sat in a
// no-wrap column next to its label; one long value (the facility name)
// made that column wider than the paper, and because the receipt runs
// right to left the extra width went off the LEFT edge, taking the start
// of every value with it. Now each field is a label line (Arabic on the
// right, English on the left) with the value on the next line, full
// width, wrapping instead of overflowing.
//
// Only these two receipts use this (via the .receipt-doc class). The Water
// Park entry ticket keeps its own layout untouched.

export function ReceiptField({ ar, en, value, ltr }: { ar: string; en: string; value: ReactNode; ltr?: boolean }) {
  return <div className="rfield">
    {/* A two-cell table, not flex: the app's print sheet resets every
        element's display (#print-root * { display: revert }), which a
        table survives and a flex row does not. */}
    <ReceiptLabel ar={ar} en={en}/>
    {/* Dates, times, phone and receipt numbers read left to right; names
        and the facility follow their own script (dir="auto"). */}
    <div className="rfield-value" dir={ltr ? "ltr" : "auto"}>{value === null || value === undefined || value === "" ? "—" : value}</div>
  </div>;
}

/** Arabic on the right, English on the left, on one line. */
export function ReceiptLabel({ ar, en, heading }: { ar: string; en: string; heading?: boolean }) {
  return <table className={heading ? "rlabel rheading" : "rlabel"}><tbody><tr><td className="ar">{ar}</td><td className="en" dir="ltr">{en}</td></tr></tbody></table>;
}

const trimNumber = (value: number) => String(Number(value.toFixed(2)));

/** Bilingual duration for a receipt, e.g. "2 hours / ساعتان", "1.5 hours / 1.5 ساعة", "3 days / 3 أيام". */
export function bilingualDuration(unit: "hour" | "day", quantity: number) {
  const n = trimNumber(quantity);
  const whole = Number.isInteger(Number(n));
  const english = `${n} ${unit}${Number(n) === 1 ? "" : "s"}`;
  const [one, two, few] = unit === "hour" ? ["ساعة", "ساعتان", "ساعات"] : ["يوم", "يومان", "أيام"];
  const arabic = !whole ? `${n} ${one}` : Number(n) === 1 ? one : Number(n) === 2 ? two : Number(n) <= 10 ? `${n} ${few}` : `${n} ${one}`;
  return `${english} / ${arabic}`;
}

const omanParts = (value: unknown) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Muscat", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(date).map((part) => [part.type, part.value]));
  return { iso: `${parts.year}-${parts.month}-${parts.day}`, date: `${parts.day}/${parts.month}/${parts.year}`, time: `${parts.hour}:${parts.minute}` };
};

/** A moment (timestamp) as Oman date and time, e.g. "16/12/2026 14:42". */
export function omanDateTime(value: unknown) {
  const parts = omanParts(value);
  return parts ? `${parts.date} ${parts.time}` : null;
}

/** The Oman calendar date (YYYY-MM-DD) of a moment. */
export function omanIsoDate(value: unknown) {
  return omanParts(value)?.iso ?? null;
}

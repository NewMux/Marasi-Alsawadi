// PRD Round 20, item B8: the printed Revenue Report classifies the period's
// revenue by payment method. Pure functions, so the rules are tested on
// their own. The rules are the ones the Cash Flow report already uses
// (listCashMovements in ticketingDb.ts): a ticket purchase or facility
// booking uses its own method or its mixed Cash/Card/Bank split; a manual
// revenue record uses its method, or its account when no method was saved;
// a deposit deduction uses the deposit's method; anything else is Cash.

export type PaymentShares = { cash: number; card: number; bank: number };
export type MethodTotals = { net: number; vat: number; gross: number; count: number };
export type RevenueByPaymentMethod = { cash: MethodTotals; card: MethodTotals; bank: MethodTotals; total: MethodTotals; assumedCashCount: number };

const ALL_CASH: PaymentShares = { cash: 1, card: 0, bank: 0 };

type SplitSource = { paymentMethod?: string | null; totalAmount?: unknown; cashAmount?: unknown; cardAmount?: unknown; bankAmount?: unknown };

export function sharesOfSplit(source: SplitSource | undefined | null): PaymentShares {
  if (!source) return ALL_CASH;
  if (source.paymentMethod === "card") return { cash: 0, card: 1, bank: 0 };
  if (source.paymentMethod === "bank") return { cash: 0, card: 0, bank: 1 };
  if (source.paymentMethod !== "mixed") return ALL_CASH;
  const total = Number(source.totalAmount || 0);
  if (!(total > 0)) return ALL_CASH;
  const card = Math.min(1, Math.max(0, Number(source.cardAmount || 0) / total));
  const bank = Math.min(1 - card, Math.max(0, Number(source.bankAmount || 0) / total));
  return { cash: 1 - card - bank, card, bank };
}

export function sharesOfMethod(method: string | null | undefined, account?: string | null): PaymentShares {
  const resolved = method ?? (account === "bank" ? "bank" : "cash");
  return resolved === "card" ? { cash: 0, card: 1, bank: 0 } : resolved === "bank" ? { cash: 0, card: 0, bank: 1 } : ALL_CASH;
}

const toMinor = (value: unknown) => Math.round(Number(value || 0) * 1000);
const blank = () => ({ net: 0, vat: 0, gross: 0, count: 0 });

// Each entry's amounts are split in thousandths (baisa); Cash takes the
// remainder, so Cash + Card + Bank always equals the report's own total.
export function summariseRevenueByPaymentMethod(rows: Array<{ gross: unknown; vat: unknown; shares: PaymentShares; assumedCash?: boolean }>): RevenueByPaymentMethod {
  const sums = { cash: blank(), card: blank(), bank: blank(), total: blank() };
  let assumedCashCount = 0;
  for (const row of rows) {
    const gross = toMinor(row.gross);
    const vat = toMinor(row.vat);
    const net = gross - vat;
    const part = (value: number) => {
      const card = Math.round(value * row.shares.card);
      const bank = Math.round(value * row.shares.bank);
      return { card, bank, cash: value - card - bank };
    };
    const g = part(gross); const v = part(vat); const n = part(net);
    for (const method of ["cash", "card", "bank"] as const) {
      sums[method].gross += g[method]; sums[method].vat += v[method]; sums[method].net += n[method];
      if (row.shares[method] > 0) sums[method].count += 1;
    }
    sums.total.gross += gross; sums.total.vat += vat; sums.total.net += net; sums.total.count += 1;
    if (row.assumedCash) assumedCashCount += 1;
  }
  const fromMinor = (totals: MethodTotals): MethodTotals => ({ net: totals.net / 1000, vat: totals.vat / 1000, gross: totals.gross / 1000, count: totals.count });
  return { cash: fromMinor(sums.cash), card: fromMinor(sums.card), bank: fromMinor(sums.bank), total: fromMinor(sums.total), assumedCashCount };
}

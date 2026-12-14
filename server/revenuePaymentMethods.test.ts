import { describe, expect, it } from "vitest";
import { sharesOfMethod, sharesOfSplit, summariseRevenueByPaymentMethod } from "./revenuePaymentMethods";

describe("revenue by payment method (Round 20 B8)", () => {
  it("reads a single method, a mixed split and a manual record's account", () => {
    expect(sharesOfSplit({ paymentMethod: "card", totalAmount: "10" })).toEqual({ cash: 0, card: 1, bank: 0 });
    expect(sharesOfSplit({ paymentMethod: "cash", totalAmount: "10" })).toEqual({ cash: 1, card: 0, bank: 0 });
    expect(sharesOfSplit({ paymentMethod: "mixed", totalAmount: "10.000", cashAmount: "4.000", cardAmount: "6.000", bankAmount: "0" })).toEqual({ cash: 0.4, card: 0.6, bank: 0 });
    expect(sharesOfSplit(undefined)).toEqual({ cash: 1, card: 0, bank: 0 });
    expect(sharesOfMethod(null, "bank")).toEqual({ cash: 0, card: 0, bank: 1 });
    expect(sharesOfMethod("card", "bank")).toEqual({ cash: 0, card: 1, bank: 0 });
    expect(sharesOfMethod(null, "cash")).toEqual({ cash: 1, card: 0, bank: 0 });
  });

  it("splits net, VAT and gross, and the methods add up to the total exactly", () => {
    const result = summariseRevenueByPaymentMethod([
      { gross: "10.500", vat: "0.500", shares: { cash: 1, card: 0, bank: 0 } },
      { gross: "21.000", vat: "1.000", shares: { cash: 0, card: 1, bank: 0 } },
      // A mixed payment of 1/3 card: rounding goes to Cash so nothing is lost.
      { gross: "10.000", vat: "0.476", shares: { cash: 2 / 3, card: 1 / 3, bank: 0 }, assumedCash: false },
      { gross: "5.000", vat: "0", shares: { cash: 1, card: 0, bank: 0 }, assumedCash: true },
    ]);
    expect(result.total).toEqual({ net: 44.524, vat: 1.976, gross: 46.5, count: 4 });
    expect(result.card.gross).toBeCloseTo(24.333, 3);
    expect(result.cash.gross).toBeCloseTo(22.167, 3);
    for (const key of ["net", "vat", "gross"] as const) {
      expect(Math.round((result.cash[key] + result.card[key] + result.bank[key]) * 1000)).toBe(Math.round(result.total[key] * 1000));
    }
    expect(result.cash.count).toBe(3);
    expect(result.card.count).toBe(2);
    expect(result.assumedCashCount).toBe(1);
  });
});

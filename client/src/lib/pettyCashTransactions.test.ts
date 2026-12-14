import { describe, expect, it } from "vitest";
import { buildPettyCashTransactions, matchesPettyCashSearch, omanDateOf, pettyCashDayReport, pettyCashReportDates } from "./pettyCashTransactions";

const spends = [
  { id: 1, businessDate: "2026-12-10", amount: "4.500", description: "Water bottles", categoryName: "Supplies", payee: "Ali", receiptNumber: "R-77", createdAt: "2026-12-10T06:00:00Z" },
  { id: 2, businessDate: "2026-12-12", amount: "12.000", description: "Taxi", categoryName: "Transport", payee: "Ali", receiptNumber: null, createdAt: "2026-12-12T08:00:00Z" },
];
const allocations = [
  { allocation: { id: 5, amount: "50.000", note: "Opening float", createdAt: "2026-12-09T05:00:00Z" }, sender: { name: "Admin" } },
  // 21:30 UTC on the 11th is 01:30 on the 12th in Oman.
  { allocation: { id: 6, amount: "20.000", note: null, createdAt: "2026-12-11T21:30:00Z" }, sender: { name: "Accountant" } },
];

describe("petty cash transactions (Round 20 B4–B6)", () => {
  const rows = buildPettyCashTransactions(spends, allocations);

  it("merges spends and top-ups, newest first", () => {
    expect(rows.map((row) => row.key)).toEqual(["spend-2", "topup-6", "spend-1", "topup-5"]);
    expect(rows.find((row) => row.key === "spend-2")!.signedAmount).toBe(-12);
    expect(rows.find((row) => row.key === "topup-6")!.signedAmount).toBe(20);
  });

  it("puts a top-up on its Oman calendar day", () => {
    expect(omanDateOf("2026-12-11T21:30:00Z")).toBe("2026-12-12");
    expect(omanDateOf("2026-12-10", true)).toBe("2026-12-10");
    expect(rows.find((row) => row.key === "topup-6")!.date).toBe("2026-12-12");
  });

  it("searches text, category, payee, receipt number and amount", () => {
    const find = (query: string) => rows.filter((row) => matchesPettyCashSearch(row, query)).map((row) => row.key);
    expect(find("taxi")).toEqual(["spend-2"]);
    expect(find("supplies")).toEqual(["spend-1"]);
    expect(find("accountant")).toEqual(["topup-6"]);
    expect(find("r-77")).toEqual(["spend-1"]);
    expect(find("12")).toEqual(["spend-2"]);
    expect(find("4.5")).toEqual(["spend-1"]);
    expect(find("OMR 50.000")).toEqual(["topup-5"]);
    expect(find("")).toHaveLength(4);
  });

  it("lists every date with a transaction, plus today", () => {
    expect(pettyCashReportDates(rows, "2026-12-13")).toEqual(["2026-12-13", "2026-12-12", "2026-12-10", "2026-12-09"]);
  });

  it("reports a past day with balances that agree with today's balance", () => {
    // 50 + 20 − 4.5 − 12 = 53.5 today.
    const day = pettyCashDayReport(rows, 53.5, "2026-12-10");
    expect(day.rows.map((row) => row.key)).toEqual(["spend-1"]);
    expect(day).toMatchObject({ openingBalance: 50, toppedUp: 0, spent: 4.5, closingBalance: 45.5 });
    const latest = pettyCashDayReport(rows, 53.5, "2026-12-12");
    expect(latest).toMatchObject({ openingBalance: 45.5, toppedUp: 20, spent: 12, closingBalance: 53.5 });
  });
});

import { describe, expect, it } from "vitest";
import { accountBalancesOf, spendLeavesCash, startingBalanceBelongsTo, startingBalanceDifferences, topUpFundingActive, validateStartingBalances } from "./pettyCashFunding";

describe("petty cash funding (Round 20, C2)", () => {
  it("sums each account from the movements", () => {
    expect(accountBalancesOf([
      { cashIn: 100, cashOut: 0, bankIn: 50, bankOut: 0 },
      { cashIn: 0, cashOut: 12.345, bankIn: 0, bankOut: 20.001 },
    ])).toEqual({ cash: 87.655, bank: 29.999 });
  });

  it("books the difference between the counted and the recorded balance", () => {
    expect(startingBalanceDifferences({ startDate: "2026-12-14", cash: 500, bank: 1000 }, { cash: 650.25, bank: 1000 })).toEqual([
      { account: "cash", counted: 500, recorded: 650.25, difference: -150.25 },
      { account: "bank", counted: 1000, recorded: 1000, difference: 0 },
    ]);
  });

  it("puts the opening balance at the start of the start date", () => {
    // Before-queries: history up to (and including the start of) the start date.
    expect(startingBalanceBelongsTo("2026-12-14", { before: "2026-12-14" })).toBe(true);
    expect(startingBalanceBelongsTo("2026-12-14", { before: "2026-12-20" })).toBe(true);
    expect(startingBalanceBelongsTo("2026-12-14", { before: "2026-12-13" })).toBe(false);
    // Periods: only one that starts earlier and runs over the start date.
    expect(startingBalanceBelongsTo("2026-12-14", { from: "2026-12-01", to: "2026-12-31" })).toBe(true);
    expect(startingBalanceBelongsTo("2026-12-14", { from: "2026-12-01", to: "2026-12-14" })).toBe(true);
    expect(startingBalanceBelongsTo("2026-12-14", { from: "2026-12-14", to: "2026-12-31" })).toBe(false);
    expect(startingBalanceBelongsTo("2026-12-14", { from: "2026-12-01", to: "2026-12-13" })).toBe(false);
  });

  it("asks for the account only from the start date", () => {
    expect(topUpFundingActive(null, "2026-12-13")).toBe(false);
    expect(topUpFundingActive({ startDate: "2026-12-14" }, "2026-12-13")).toBe(false);
    expect(topUpFundingActive({ startDate: "2026-12-14" }, "2026-12-14")).toBe(true);
    expect(topUpFundingActive({ startDate: "2026-12-14" }, "2026-12-15")).toBe(true);
  });

  it("keeps spends before the start date coming out of Cash", () => {
    expect(spendLeavesCash("2026-12-13", null)).toBe(true);
    expect(spendLeavesCash("2026-12-13", "2026-12-14")).toBe(true);
    expect(spendLeavesCash("2026-12-14", "2026-12-14")).toBe(false);
    expect(spendLeavesCash("2026-12-20", "2026-12-14")).toBe(false);
  });

  it("accepts the starting balances once, from today on", () => {
    const today = "2026-12-13";
    expect(validateStartingBalances({ startDate: "2026-12-13", cash: "500", bank: "0" }, today, false)).toBeNull();
    expect(validateStartingBalances({ startDate: "2026-12-20", cash: "500.125", bank: "1200.5" }, today, false)).toBeNull();
    expect(validateStartingBalances({ startDate: "2026-12-12", cash: "500", bank: "0" }, today, false)).toMatch(/today or later/);
    expect(validateStartingBalances({ startDate: "2026-12-13", cash: "500", bank: "0" }, today, true)).toMatch(/already set/);
    expect(validateStartingBalances({ startDate: "2026-12-13", cash: "-5", bank: "0" }, today, false)).toMatch(/amounts/);
    expect(validateStartingBalances({ startDate: "2026-12-13", cash: "1.2345", bank: "0" }, today, false)).toMatch(/amounts/);
    expect(validateStartingBalances({ startDate: "13/12/2026", cash: "1", bank: "0" }, today, false)).toMatch(/valid start date/);
  });
});

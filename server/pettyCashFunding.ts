// PRD Round 20, item C2: petty cash top-ups paid from the Cash or the Bank
// Account. The rules, kept pure so they can be tested on their own:
//
// - The Accountant sets the counted Cash and Bank balances once, at a start
//   date of today or later, so no past figure changes.
// - From the start date each account opens at the counted figure: the
//   system adds one "opening balance set" movement per account for the
//   difference between the counted figure and what the records gave.
// - From the start date a top-up leaves the account it was paid from, and a
//   petty cash spend comes out of the custodian's float only (it is still an
//   expense everywhere, but not a second deduction from Cash).
// - Top-ups and spends before the start date stay exactly as they were.

export type CashAccount = "cash" | "bank";
export type StartingBalances = { startDate: string; cash: number; bank: number };
type AccountFlows = { cashIn: number; cashOut: number; bankIn: number; bankOut: number };
type CashFlowRange = { before?: string; from?: string; to?: string };

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d+(\.\d{1,3})?$/;

/** What the records give for each account, from a list of movements. */
export function accountBalancesOf(rows: AccountFlows[]): Record<CashAccount, number> {
  return {
    cash: round3(rows.reduce((total, row) => total + row.cashIn - row.cashOut, 0)),
    bank: round3(rows.reduce((total, row) => total + row.bankIn - row.bankOut, 0)),
  };
}

/** Per account: the counted figure, what the records gave before the start date, and the difference the system books on the start date. */
export function startingBalanceDifferences(starting: StartingBalances, recordedBefore: Record<CashAccount, number>) {
  return (["cash", "bank"] as const).map((account) => ({
    account,
    counted: round3(starting[account]),
    recorded: round3(recordedBefore[account]),
    difference: round3(starting[account] - recordedBefore[account]),
  }));
}

/**
 * Which Cash Flow query the "opening balance set" movements belong to. They
 * are the balance at the START of the start date, so a period that begins on
 * the start date opens at the counted figures (they sit with the movements
 * before it), and a period that begins earlier and runs over the start date
 * shows them as a line.
 */
export function startingBalanceBelongsTo(startDate: string, range: CashFlowRange) {
  if (range.before) return startDate <= range.before;
  return Boolean(range.from && range.to && startDate > range.from && startDate <= range.to);
}

/** A top-up carries its account (and leaves it) only from the start date on. */
export function topUpFundingActive(starting: Pick<StartingBalances, "startDate"> | null | undefined, today: string) {
  return Boolean(starting && today >= starting.startDate);
}

/** From the start date a petty cash spend no longer comes out of Cash. */
export function spendLeavesCash(spendDate: string, startDate: string | null | undefined) {
  return !startDate || spendDate < startDate;
}

/** Checks what the Accountant enters. Returns the problem, or null when it can be saved. */
export function validateStartingBalances(input: { startDate: string; cash: string; bank: string }, today: string, alreadySet: boolean) {
  if (alreadySet) return "The starting balances were already set. Correct them with a balance adjustment instead.";
  if (!ISO_DATE.test(input.startDate)) return "Choose a valid start date";
  if (input.startDate < today) return "The start date must be today or later, so no past figure changes";
  if (!MONEY.test(input.cash.trim()) || !MONEY.test(input.bank.trim())) return "Enter both balances as amounts with up to three decimals (0 is allowed)";
  return null;
}

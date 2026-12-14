// PRD Round 20, items B4–B6: the petty cash custodian's recent
// transactions (spends and top-ups in one list), a search across them, and
// a report for one chosen date. Pure functions, so they can be tested
// without a browser or a database.
import { RESORT_TIME_ZONE } from "./omanDate";

export type PettyCashTransaction = {
  key: string;
  kind: "spend" | "topup";
  id: number;
  // The Oman calendar day the transaction belongs to: a spend's business
  // date, or the day a top-up was sent.
  date: string;
  // Used only to put same-day transactions in order (newest first).
  sortAt: number;
  description: string;
  categoryName: string;
  payee: string;
  receiptNumber: string;
  // Money in is positive (a top-up), money out is negative (a spend). A
  // balance adjustment that took money back is a negative "topup".
  signedAmount: number;
  raw: any;
};

const omanDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: RESORT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

// A date-only value ("2026-12-13" or a Date at UTC midnight) is already a
// calendar day; a timestamp is converted to the Oman calendar day.
export function omanDateOf(value: unknown, dateOnly = false): string {
  if (value == null || value === "") return "";
  if (dateOnly) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
    return String(value).slice(0, 10);
  }
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : omanDayFormat.format(date);
}

const timeOf = (value: unknown) => { const time = new Date(value as any).getTime(); return Number.isNaN(time) ? 0 : time; };

export function buildPettyCashTransactions(spends: any[], allocations: any[]): PettyCashTransaction[] {
  const rows: PettyCashTransaction[] = [];
  for (const spend of spends ?? []) {
    rows.push({
      key: `spend-${spend.id}`, kind: "spend", id: Number(spend.id),
      date: omanDateOf(spend.businessDate, true), sortAt: timeOf(spend.createdAt),
      description: String(spend.description ?? ""), categoryName: String(spend.categoryName ?? ""),
      payee: String(spend.payee ?? ""), receiptNumber: String(spend.receiptNumber ?? ""),
      signedAmount: -Math.abs(Number(spend.amount || 0)), raw: spend,
    });
  }
  for (const row of allocations ?? []) {
    const allocation = row.allocation ?? row;
    rows.push({
      key: `topup-${allocation.id}`, kind: "topup", id: Number(allocation.id),
      date: omanDateOf(allocation.createdAt), sortAt: timeOf(allocation.createdAt),
      description: String(allocation.note ?? ""), categoryName: "",
      payee: String(row.sender?.name || row.sender?.username || ""), receiptNumber: "",
      signedAmount: Number(allocation.amount || 0), raw: row,
    });
  }
  return rows.sort((a, b) => (a.date === b.date ? b.sortAt - a.sortAt || b.id - a.id : a.date < b.date ? 1 : -1));
}

// B6: one box searches the text, category, payee, receipt number and
// amount. "12.5", "12.500" and "12" all find a transaction of OMR 12.500.
export function matchesPettyCashSearch(transaction: PettyCashTransaction, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const text = [transaction.description, transaction.categoryName, transaction.payee, transaction.receiptNumber]
    .join(" ").toLowerCase();
  if (text.includes(needle)) return true;
  const amount = Math.abs(transaction.signedAmount);
  const typed = needle.replace(/^omr\s*/, "").replace(/,/g, "");
  if (/^\d+(\.\d*)?$/.test(typed)) {
    if (Math.abs(Number(typed) - amount) < 0.0005) return true;
    if (amount.toFixed(3).startsWith(typed)) return true;
  }
  return false;
}

// B4: the dates the report can be printed for — every day that has a
// transaction, newest first, plus today so a new custodian can still pick it.
export function pettyCashReportDates(transactions: PettyCashTransaction[], today: string): string[] {
  const dates = new Set(transactions.map((row) => row.date).filter(Boolean));
  dates.add(today);
  return Array.from(dates).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export type PettyCashDayReport = {
  date: string;
  openingBalance: number;
  toppedUp: number;
  spent: number;
  closingBalance: number;
  rows: PettyCashTransaction[];
};

// The balance on a past day is worked back from today's balance, so it
// always agrees with the balance shown on the screen: closing balance of
// day D = current balance minus everything that happened after D.
export function pettyCashDayReport(transactions: PettyCashTransaction[], currentBalance: number, date: string): PettyCashDayReport {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const after = transactions.filter((row) => row.date > date).reduce((sum, row) => sum + row.signedAmount, 0);
  const rows = transactions.filter((row) => row.date === date);
  const closingBalance = round(currentBalance - after);
  const toppedUp = round(rows.filter((row) => row.kind === "topup").reduce((sum, row) => sum + row.signedAmount, 0));
  const spent = round(rows.filter((row) => row.kind === "spend").reduce((sum, row) => sum - row.signedAmount, 0));
  return { date, openingBalance: round(closingBalance - toppedUp + spent), toppedUp, spent, closingBalance, rows };
}

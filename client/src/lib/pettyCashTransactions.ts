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
  // PRD Round 21, item 3: the custodian the transaction belongs to, so the
  // Accountant and the Admin can search across all custodians. Item 6: a
  // top-up's payment type ("cash" / "bank"; empty for older top-ups).
  custodianName: string;
  paymentType: string;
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

export function buildPettyCashTransactions(spends: any[], allocations: any[], custodianName = ""): PettyCashTransaction[] {
  const rows: PettyCashTransaction[] = [];
  for (const spend of spends ?? []) {
    rows.push({
      key: `spend-${spend.id}`, kind: "spend", id: Number(spend.id),
      date: omanDateOf(spend.businessDate, true), sortAt: timeOf(spend.createdAt),
      description: String(spend.description ?? ""), categoryName: String(spend.categoryName ?? ""),
      payee: String(spend.payee ?? ""), receiptNumber: String(spend.receiptNumber ?? ""),
      custodianName: String(spend.custodianName ?? custodianName ?? ""), paymentType: "",
      signedAmount: -Math.abs(Number(spend.amount || 0)), raw: spend,
    });
  }
  for (const row of allocations ?? []) {
    const allocation = row.allocation ?? row;
    rows.push({
      key: `topup-${allocation.id}`, kind: "topup", id: Number(allocation.id),
      // PRD Round 21, item 6: the date the Admin chose for the top-up; older
      // top-ups (no such date) keep the day they were sent.
      date: allocation.topUpDate ? omanDateOf(allocation.topUpDate, true) : omanDateOf(allocation.createdAt), sortAt: timeOf(allocation.createdAt),
      description: String(allocation.note ?? ""), categoryName: "",
      payee: String(row.sender?.name || row.sender?.username || ""), receiptNumber: "",
      custodianName: String(row.custodianName ?? custodianName ?? ""), paymentType: String(allocation.paymentType ?? ""),
      signedAmount: Number(allocation.amount || 0), raw: row,
    });
  }
  return rows.sort((a, b) => (a.date === b.date ? b.sortAt - a.sortAt || b.id - a.id : a.date < b.date ? 1 : -1));
}

// PRD Round 21, item 3: Arabic is matched however it is typed — with or
// without hamza or madda on the alef (أ إ آ ٱ → ا), ة/ه, ى/ي, ؤ/و, ئ/ي,
// without diacritics or tatweel — and Arabic-Indic digits count as digits.
export function normalizeSearchText(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0626/g, "\u064A")
    .toLowerCase();
}

const dayMonthYear = (iso: string) => { const [y, m, d] = iso.split("-"); return d && m && y ? `${d}/${m}/${y}` : ""; };

// B6, extended in Round 21 (item 3): one box searches the description,
// category, payee, receipt number, custodian name, payment type, date
// (13/12/2026, 13/12 or 2026-12-13) and amount ("12.5", "12.500" and "12"
// all find OMR 12.500). Several words must all match, in any order.
export function matchesPettyCashSearch(transaction: PettyCashTransaction, query: string): boolean {
  const words = normalizeSearchText(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = normalizeSearchText([
    transaction.description, transaction.categoryName, transaction.payee, transaction.receiptNumber, transaction.custodianName,
    transaction.paymentType === "bank" ? "bank بنك" : transaction.paymentType === "cash" ? "cash نقد" : "",
  ].join(" "));
  // Dates are searched only by something date-shaped (18/12, 18/12/2026,
  // 2026-12-18), so a plain "12" still means an amount, not every December day.
  const dates = ` ${transaction.date} ${dayMonthYear(transaction.date)}`;
  const amount = Math.abs(transaction.signedAmount);
  // "OMR 50.000" is one amount, not two words.
  const joined = words.join(" ").replace(/^omr\s+/, "omr");
  return joined.split(" ").every((word) => {
    if (/^\d{1,4}[/-]\d{1,2}([/-]\d{1,4})?$/.test(word)) {
      // 8/12 is the same day as 08/12.
      const padded = word.split(/([/-])/).map((part) => /^\d$/.test(part) ? `0${part}` : part).join("");
      return dates.includes(padded);
    }
    if (text.includes(word)) return true;
    const typed = word.replace(/^omr/, "").replace(/,/g, "");
    if (/^\d+(\.\d*)?$/.test(typed)) return Math.abs(Number(typed) - amount) < 0.0005 || amount.toFixed(3).startsWith(typed);
    return false;
  });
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

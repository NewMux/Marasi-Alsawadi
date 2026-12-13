import { writeFileSync, readFileSync } from "node:fs";
import { createTRPCClient, httpLink } from "@trpc/client";
import superjson from "superjson";

// PRD Round 20, Section 2: "Before and after every deployment, compare these
// totals for the same period: Command Centre, Finance Control, Cash Flow and
// the Comprehensive Operations Report. They must be identical."
//
// Read-only. It signs in to a running Marasi site as an admin and reads the
// same API the screens read, so the same command works against the build that
// is live now (before) and the new build (after):
//
//   MARASI_PASSWORD=… pnpm totals:snapshot --url https://<site> --user <admin> --out before.json
//   (deploy)
//   MARASI_PASSWORD=… pnpm totals:snapshot --url https://<site> --user <admin> --out after.json
//   pnpm totals:snapshot --compare before.json after.json
//
// Periods default to this month so far and yesterday (Oman time); pass
// --periods 2026-12-01:2026-12-31,2026-12-13:2026-12-13 to choose them.
// Signing in adds one "auth.login" line to the audit log; nothing else is written.

type Snapshot = { url: string; takenAt: string; periods: Record<string, Record<string, number>>; payables: Record<string, number> };

const args = process.argv.slice(2);
const option = (name: string) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };

const omanToday = () => new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

function defaultPeriods() {
  const today = omanToday();
  return [`${today.slice(0, 8)}01:${today}`, `${addDays(today, -1)}:${addDays(today, -1)}`];
}

const isNumeric = (value: unknown) => typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim()));
const round3 = (value: number) => Math.round(value * 1000) / 1000;

// Every number (or numeric string) in a report, keyed by its path. Names and
// other text are left out on purpose: only figures have to be identical.
function numbersOf(value: unknown, prefix: string, out: Record<string, number> = {}) {
  if (value === null || value === undefined || value instanceof Date) return out;
  if (isNumeric(value)) { out[prefix] = round3(Number(value)); return out; }
  if (Array.isArray(value)) { value.forEach((item, index) => numbersOf(item, `${prefix}[${index}]`, out)); return out; }
  if (typeof value === "object") for (const [key, item] of Object.entries(value as Record<string, unknown>)) numbersOf(item, prefix ? `${prefix}.${key}` : key, out);
  return out;
}

const sum = (rows: any[], pick: (row: any) => unknown) => round3(rows.reduce((total, row) => total + Number(pick(row) || 0), 0));
const rowsAt = (rows: any[], key: string) => rows.map((row) => row?.[key] ?? row);

async function take(url: string, username: string, password: string): Promise<Snapshot> {
  let cookie = "";
  const client: any = createTRPCClient<any>({
    links: [httpLink({
      url: `${url.replace(/\/$/, "")}/api/trpc`, transformer: superjson,
      fetch: async (input: any, init: any) => {
        const response = await fetch(input, { ...init, headers: { ...(init?.headers || {}), cookie } });
        const setCookie = response.headers.getSetCookie?.() || [];
        if (setCookie.length) cookie = setCookie.map((entry) => entry.split(";")[0]).join("; ");
        return response;
      },
    })],
  });
  await client.auth.login.mutate({ username, password });
  const finance = client.platform.finance;
  const periods: Snapshot["periods"] = {};
  try {
    for (const period of (option("--periods")?.split(",") ?? defaultPeriods())) {
      const [from, to] = period.split(":").map((part) => part.trim());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to ?? "")) throw new Error(`Period "${period}" must look like 2026-12-01:2026-12-31`);
      const range = { from, to };
      const entries: any[] = await finance.list.query(range);
      const expenses: any[] = await finance.expenses.list.query(range);
      const revenues: any[] = await finance.revenues.list.query(range);
      const ledger: any[] = await finance.revenueLedger.query(range);
      const purchaseRows: any[] = await client.platform.tickets.purchaseList.query(range);
      const purchases = new Map<number, any>();
      for (const row of purchaseRows) if (row?.purchase?.id) purchases.set(row.purchase.id, row.purchase);
      const bookings: any[] = await client.platform.facilityBookings.list.query(range);
      const vat = await finance.vat.report.query(range);
      periods[`${from}:${to}`] = {
        // Command Centre and the Comprehensive Operations Report.
        ...numbersOf(await finance.operationalSummary.query(range), "operationalSummary"),
        "tickets.receipts": purchases.size,
        "tickets.lines": purchaseRows.filter((row) => row?.line).length,
        "tickets.total": sum(Array.from(purchases.values()), (purchase) => purchase.totalAmount),
        "tickets.lineTotal": sum(purchaseRows.filter((row) => row?.line), (row) => row.line.totalAmount),
        "expenses.count": expenses.length,
        "expenses.total": sum(rowsAt(expenses, "expense"), (row) => row.amount),
        "facilityBookings.count": bookings.length,
        "facilityBookings.total": sum(rowsAt(bookings, "booking"), (row) => row.totalAmount),
        // Finance Control and Finance Reports.
        ...numbersOf(await finance.summary.query(range), "revenueSummary"),
        ...numbersOf(await finance.ticketRevenueByType.query(range), "ticketRevenueByType"),
        ...numbersOf(await finance.facilityRevenueByType.query(range), "facilityRevenueByType"),
        ...numbersOf(await finance.revenueAdjustments.balances.query(range), "revenueCategoryBalances"),
        ...numbersOf(await finance.expenseAdjustments.balances.query(range), "expenseCategoryBalances"),
        ...numbersOf(await finance.assetAdjustments.balances.query(range), "assetCategoryBalances"),
        "ledger.count": entries.length,
        "ledger.revenue": sum(entries.filter((entry) => entry.type === "revenue"), (entry) => entry.amount),
        "ledger.expense": sum(entries.filter((entry) => entry.type === "expense"), (entry) => entry.amount),
        "ledger.vat": sum(entries, (entry) => entry.vatAmount),
        "revenueRecords.count": revenues.length,
        "revenueRecords.total": sum(rowsAt(revenues, "revenue"), (row) => row.amount),
        "revenueLedger.count": ledger.length,
        "revenueLedger.total": sum(ledger, (row) => row.amount),
        // Cash Flow.
        ...numbersOf(await finance.cashFlow.status.query(range), "cashFlow"),
        // VAT report (must not change either).
        "vat.netSales": round3(Number(vat?.netSales || 0)),
        "vat.vatCollected": round3(Number(vat?.vatCollected || 0)),
        "vat.grossSales": round3(Number(vat?.grossSales || 0)),
        "vat.vatPaid": round3(Number(vat?.vatPaid || 0)),
        "vat.balanceDue": round3(Number(vat?.balanceDue || 0)),
        "vat.transactions": Array.isArray(vat?.transactions) ? vat.transactions.length : 0,
      };
    }
    const payables: any[] = await finance.payables.query();
    return { url, takenAt: new Date().toISOString(), periods, payables: { count: payables.length, ...numbersOf(payables.map((row) => ({ amount: row.amount, paid: row.paidAmount, balance: row.balanceAmount })), "payables") } };
  } finally {
    await client.auth.logout.mutate().catch(() => undefined);
  }
}

function compare(beforePath: string, afterPath: string) {
  const before: Snapshot = JSON.parse(readFileSync(beforePath, "utf8"));
  const after: Snapshot = JSON.parse(readFileSync(afterPath, "utf8"));
  const differences: string[] = [];
  const notes: string[] = [];
  const check = (label: string, a: Record<string, number> = {}, b: Record<string, number> = {}) => {
    for (const key of Array.from(new Set(Object.keys(a).concat(Object.keys(b))))) {
      if (!(key in a)) notes.push(`${label} ${key}: only in the after snapshot (${b[key]})`);
      else if (!(key in b)) notes.push(`${label} ${key}: only in the before snapshot (${a[key]})`);
      else if (Math.abs(a[key] - b[key]) > 0.0005) differences.push(`${label} ${key}: before ${a[key]} · after ${b[key]}`);
    }
  };
  for (const period of Array.from(new Set(Object.keys(before.periods).concat(Object.keys(after.periods))))) {
    if (!before.periods[period] || !after.periods[period]) { differences.push(`Period ${period} is missing from one snapshot — take both with the same --periods`); continue; }
    const count = Object.keys(before.periods[period]).length;
    check(`[${period}]`, before.periods[period], after.periods[period]);
    console.log(`Period ${period}: ${count} figures compared.`);
  }
  check("[payables]", before.payables, after.payables);
  for (const note of notes) console.log(`  note  ${note}`);
  if (differences.length) {
    console.log(`\nDIFFERENT (${differences.length}) — stop and report this before going further:`);
    for (const line of differences) console.log(`  ${line}`);
    return false;
  }
  console.log("\nIDENTICAL — every figure matches.");
  return true;
}

async function main() {
  const compareIndex = args.indexOf("--compare");
  if (compareIndex >= 0) {
    const [beforePath, afterPath] = args.slice(compareIndex + 1, compareIndex + 3);
    if (!beforePath || !afterPath) throw new Error("Usage: --compare before.json after.json");
    return compare(beforePath, afterPath);
  }
  const url = option("--url"); const username = option("--user"); const out = option("--out");
  const password = process.env.MARASI_PASSWORD;
  if (!url || !username || !out || !password) throw new Error("Usage: MARASI_PASSWORD=… pnpm totals:snapshot --url https://<site> --user <admin> --out before.json [--periods from:to,from:to]");
  const snapshot = await take(url, username, password);
  writeFileSync(out, JSON.stringify(snapshot, null, 2));
  for (const [period, figures] of Object.entries(snapshot.periods)) console.log(`${period}: revenue ${figures["operationalSummary.revenue"]} · expenses ${figures["operationalSummary.expenses"]} · cash flow closing ${figures["cashFlow.closingBalance"]} · ${Object.keys(figures).length} figures`);
  console.log(`Saved ${out}`);
  return true;
}

main().then((ok) => process.exit(ok ? 0 : 1)).catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });

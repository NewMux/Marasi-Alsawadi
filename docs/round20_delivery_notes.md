# Round 20 — Delivery notes

Branch `claude/new-session-iili20`. A and B items are done, including the A4 breakdown fix you approved. C2 is done as agreed on 13 Dec (section 6). C1 is estimated only and not started, because it was never confirmed.

Every database change is additive, applied automatically on start:

- `0051_round20_user_soft_delete.sql` adds `users.deletedAt`.
- `0052_round20_visitor_category_archive.sql` adds `visitor_categories.archivedAt`.
- `0053_round20_petty_cash_funding.sql` (C2) adds a new table `account_starting_balances`, plus two nullable columns on top-ups, `sourceAccount` and `businessDate`. Old top-ups keep NULL in both.

No data is deleted or rewritten, and no past amount changes. The only exception is B11, which deletes a visitor category, as the PRD asks, but only when no ticket has ever used it.

Untouched: ticket printing, ticket numbering, ticket types and their VAT settings, the VAT report, and the Round 19 printer linking.

**Found and fixed while testing:** the start-up migration runner only applies files named in its list (`server/scripts/applyLegacyMigrations.ts`), so new migration files would never have run on live. Both files are now listed. A new test (`server/migrationList.test.ts`) fails if a migration file is ever missing from the list.

## 1. Answer to report-back item 1 — A4, why 51 / 691.024 differs from 285 / 734.930

This is the explanation sent on 13 Dec. The fix below was approved and is done. The three figures measure different things.

| Figure on the report | What it actually counts |
|---|---|
| **51** "tickets issued" | Ticket **receipts** (purchases) with a visit date in the period, refunded ones included. |
| **691.024** "Total ticket revenue" | **Not ticket revenue.** It is the Finance revenue for the period: **every stream** (tickets + facility bookings + add-ons + manual revenue), **net of VAT**. On staging the box showed 162.750 while tickets alone were 26.250; the other 136.500 was facility bookings. |
| **285** "Water Park: Count" | **Visitors**: one per ticket line (person), not per receipt. |
| **734.930** "Water Park: amount" | The sum of the ticket lines' amounts: after group discount, **including VAT and ticket fees**, refunded receipts included. |
| Only "Water Park" appears | The breakdown groups by an old field on each line (`companion` or not), not by the real ticket type, so every non-companion line lands in "Water Park". |

So your guess is half right. 285 is visitors and 51 is receipts. But 734.930 is not "before group discounts". The two amounts differ because one is all revenue streams net of VAT, and the other is ticket lines only, gross with VAT and including refunds.

**Fix, done:**

- The breakdown is built from the same per-ticket-type figures Finance Reports already uses: issued tickets only, grouped by the real ticket type, so every type sold in the period appears.
- Columns: **Ticket type · Receipts · Visitors · Gross · Discount · VAT · Net**, plus a total row. Gross − Discount − VAT = Net. When the period has refunded or cancelled receipts, a note under the table says how many are counted in "Tickets issued" but left out of the table.
- Top boxes: the old box is renamed **"Total revenue — all streams (excl. VAT)"** and keeps its number. A new **"Ticket revenue (excl. VAT)"** box equals the breakdown's Net total.
- The Accountant can print this report, so the per-ticket-type figures are now readable by every finance role (Accountant, Manager, Admin), not only Manager and Admin. Nothing else about them changed.
- No stored number changed. The totals check (section 4) is identical; the only new figure is the receipt count.

## 2. What was done

| Item | Result |
|---|---|
| **A1** Overlap | **Every booking type** is checked on the server on create and on edit; the edited booking is ignored. Hourly bookings occupy their time slot, daily bookings their whole days, and fixed-price bookings (which have no time) the whole day, so a daily or fixed-price booking also blocks any hourly slot inside it. Touching times or days are allowed (3:00 end, 3:00 start; a stay ending on the 14th and one starting on the 15th). A cancelled booking frees its period. Bilingual errors: *"This facility is already reserved from 14:00 to 17:00 (booking #12)"*, *"… from 13/12/2026 to 14/12/2026 …"* or *"… for the whole day on 20/12/2026 …"*, each followed by the Arabic. An edit is checked only when its date, time or duration changes, so correcting the name or notes of an older booking that already overlapped still works. Bookings for the same facility are handled one at a time, so two cashiers can't book the same period at the same moment. |
| **A2** Name + phone | Required on create and on edit, checked on the server. Old bookings without a phone stay visible; editing one asks for the phone. |
| **A3** Pie chart | The slices no longer print raw numbers. A legend shows "Revenue: OMR x.xxx / Expenses: OMR x.xxx" with 3 decimals, equal to the boxes. This pie is the only chart in the app. |
| **A4** Breakdown | Done as approved (section 1): real ticket types; Receipts, Visitors, Gross, Discount, VAT, Net; Net total = the new "Ticket revenue (excl. VAT)" box (`a4-cc-report-print.png`). |
| **A5** Deleted users | Deleting a user now keeps the account, disabled with its password removed, and marks it deleted. Deleted users are hidden from every list and selection, including custodians, the cashier picker and the audit user filter. History shows *"Name (deleted)"*. A deleted user cannot sign in, and their username stays reserved. |
| **B1** Facility receipt | Shows name, phone, date (or From/To dates for multi-day bookings), and time from / time to. |
| **B2** Deposit receipt | Shows name, phone and a receipt number `DEP-000123`, built from the deposit's id, so no new column. The same number is shown on the booking's deposit line. |
| **B3** Edit times | The edit form has From time / To time, with the A1 check. Changing the end time changes the hours, and the amount is recalculated by the same rule the existing duration edit already used. |
| **B4** Petty cash report date | The custodian picks "All dates" or any date that has transactions, past dates included. A dated PDF shows opening balance, top-ups, spent, closing balance and that day's transactions. |
| **B5** Recent transactions | One list of spends and top-ups, newest first, last 10 with "Show all". |
| **B6** Search | One search box matches text, category, payee, amount ("12", "4.5", "OMR 50.000") or receipt no. It is on the custodian's screen and in the manager's expanded history. |
| **B7** Accountant pop-up | The Accountant (Staff role) now has the Petty Cash screen and the **Send a top-up** pop-up. Adjust balance, custodian create/edit and spend delete stay Admin only, as before. We can add them if wanted. |
| **B8** Revenue report by method | The printed Revenue Report has a "Revenue by payment method" table: Cash / Card (/ Bank) × count, net, VAT, gross. It uses the same rules as Cash Flow, and the methods add up exactly to the ledger total. A revenue line with no recorded method counts as Cash, with a printed note saying how many. |
| **B9** Admin cashier report | Command Centre → **Cashier report** (Admin, Super Admin). Pick a cashier and dates, then print. It is the same report the cashier prints, split by payment method. A cashier still sees only their own sales. |
| **B10** Audit filters | From / To dates and a User filter on Audit Activity. |
| **B11** Remove visitor category | A **Remove** button asks for confirmation. If no ticket ever used the category, it is deleted. If one did, it is archived: hidden from the ticket screen and from new tickets, kept on old tickets and in reports, and shown as "Removed (archived)" in settings. |

### Decisions

Confirmed on 13 Dec: overlaps are blocked for all booking types (A1), the Accountant gets only the top-up pop-up (B7), the A4 fix, and C2 as proposed.

Still open, please confirm or correct:

1. **A1, older hourly bookings with no start time** (made before start times were recorded) count as the whole day, the same rule as fixed-price bookings.
2. **A1, single server:** the one-at-a-time protection assumes the app runs as one server, which is the current Coolify setup. If it is ever scaled to several copies, this needs a database lock, about half a day.
3. **A5, users deleted before this release:** their database rows were already removed, so their names cannot be recovered from the user table.
   - The audit log recovers the name from the original "user deleted" entry and shows it with "(deleted)".
   - Petty cash funds take the name from their spends.
   - Elsewhere the name shows as "—". No blank rows remain in lists.
4. **B11:** an archived category keeps its code, so a new category must use a different code.
5. **C2, corrections after the starting balances.** My estimate said only the Admin could correct them. In fact the existing Finance Control → Cash & Bank → **Adjust balance** is open to every finance role, the Accountant included, as it was before this round. I left that permission unchanged. Every adjustment is in the audit report. Tell us if it should be Admin only.
6. **C2, negative Cash.** A top-up is not blocked when it would take the Cash or Bank Account below zero. A Cash ↔ Bank transfer is blocked in that case. If you want the same block on top-ups, it is a small change.
7. **C2, money returned by a custodian.** The Admin's "Adjust balance" on a custodian's float changes only the float, as before. If cash comes back into the safe, also record it in Finance Control as a Cash balance adjustment (increase).

## 3. Staging verification

Staging here means a separate copy of the app in the development environment: its own MariaDB database, all 54 migrations applied, and test users and test data. It is **not your staging server and not a copy of live data.** Please run the same checks on your staging, restored from a live backup, before going live.

PRD test checklist:

| # | Test | Result |
|---|---|---|
| 1 | Overlapping booking | Rejected with the bilingual "reserved from … to …" message: hourly (`a1-overlap-warning.png`), daily (`a1-daily-overlap.png`) and fixed-price |
| 2 | Booking that starts when the other ends | Accepted |
| 3 | Cancel, then book the same slot | Accepted |
| 4 | No name / no phone, on create and on edit | Rejected |
| 5 | Pie chart / breakdown | Pie legend equals the boxes (`a3-cc-report-print.png`). Breakdown by real ticket type, Net total = Ticket revenue 26.250 (`a4-cc-report-print.png`) |
| 6 | Delete a test user | Hidden from lists; history shows "Temp Cashier (deleted)"; cannot sign in; no password hash sent to the browser |
| 7 | Remove used + unused visitor category | Unused deleted, used archived, old reports unchanged (`b11-visitor-categories.png`) |
| 8 | Admin prints a cashier's report | Split by Cash/Card, same as the cashier's own report (`b9-cashier-report-print.png`) |
| 9 | Totals before/after | Identical (section 4) |
| 10 | Ticket printing | No change to any ticket printing or numbering file. Please print one ticket at the counter after deploying |

Also checked on staging:

- A1 for daily and fixed-price facilities: a stay overlapping an existing stay is rejected and one starting the next day is accepted; a second fixed-price booking on the same day is rejected and one on the next day accepted; after a cancellation the day can be booked again; stretching an existing stay into a booked day is rejected, while editing it without changing its dates is accepted.
- B3: an edit to 18:00 is accepted, and an edit into an occupied slot is rejected.
- B7: the Accountant can top up, the Cashier cannot, and the Accountant cannot adjust a balance.
- B8: Cash 44.400 + Card 118.350 = Total 162.750, which equals the ledger.
- B9: the cashier filter narrows ticket purchases (2 of 3) and bookings.
- B4: the dated report's balances agree with the database (opening 45.500, spent 15.250, closing 30.250).
- A4: the report loads for the Accountant. Ticket revenue 26.250 = the breakdown's Net total = Cash Flow ticket sales; Total revenue (all streams) stays 162.750.
- C2, as the Accountant, with 24 of 25 scripted checks passing. The one failure was in the test script, which compared a date the wrong way; the stored value, checked in the database, is correct.
  - Before any starting balance: the pop-up asks no account, and a top-up has no Cash/Bank effect (as today).
  - A start date in the past is rejected. Cash 400.000 / Bank 1,000.000 from 13 Dec is accepted. A second attempt is rejected.
  - On 13 Dec the Cash Account opens at 400.000 and the Bank Account at 1,000.000. For 1–31 Dec the difference from the records (1,419.750) shows as its own line, "Opening balance set on 13/12/2026".
  - A top-up with no account is rejected. 25.000 from Cash: Cash −25.000, Bank unchanged, expenses unchanged. 10.000 from Bank: Bank −10.000, Cash unchanged.
  - The custodian spends 5.000: expenses +5.000; Cash and Bank unchanged. Cash Flow shows top-ups 35.000 and "spent from the float" 12.800.
  - The older top-ups still have no account. Cash + Bank = Cash Flow closing at every step, and `pnpm verify:data` reports everything consistent.
  - Screenshots: `c2-finance-control-starting.png`, `c2-topup-paid-from.png`, `c2-cash-flow-month.png`.

Automated checks: `pnpm exec tsc --noEmit` is clean, and `pnpm exec vitest run` passes (111 tests in 19 files). New tests cover the overlap rule, the payment-method split, the petty cash day report and search, the migration list, and the C2 rules (start date, which top-ups and spends touch Cash, the opening difference).

## 4. Totals before and after — identical

Rehearsal on staging:

1. The **current live code** (`main`, Round 19) was run against the staging database.
2. The **new code** was run against the same database, after its migrations.
3. A snapshot of every figure from both was compared.

The figures came from Command Centre, the Comprehensive Operations Report, Finance Control / Finance Reports, Cash Flow, the VAT report and Payables. **Every figure was identical** at each run:

- after the A and B items: 673 figures;
- after the A1 change for all booking types: 854 figures;
- final run, with A4 and C2, before any starting balance: 8 periods (1–31 Dec, 9, 10, 12–13, 13, 14, 15 and 20–21 Dec), 1,643 figures. The only new figures are the C2 lines, all 0, and the A4 receipt count.
- **C2 in use:** after the starting balances were set from 13 Dec, two top-ups were sent and a spend was logged, every period before 13 Dec (1–12 Dec, 9, 10 and 12 Dec, 745 figures) was still identical to the old build. Past figures do not move.

Example, 1–31 Dec:

- revenue 162.750, expenses 27.550, net 135.200;
- Cash Flow inflows 162.750 (tickets 26.250 + facilities 136.500), outflows 27.550, closing 155.200.

VAT is switched off on staging, so VAT figures were 0 there. The live comparison covers VAT with VAT switched on.

The same check is now a script, so it can be repeated on live:

```bash
MARASI_PASSWORD='…' pnpm totals:snapshot --url https://<live site> --user <super admin> --periods 2026-12-01:2026-12-31,<yesterday>:<yesterday> --out before.json
```

```bash
MARASI_PASSWORD='…' pnpm totals:snapshot --url https://<live site> --user <super admin> --periods 2026-12-01:2026-12-31,<yesterday>:<yesterday> --out after.json
```

```bash
pnpm totals:snapshot --compare before.json after.json
```

It only reads data, apart from one sign-in line in the audit log. It works against both the old and the new build. The compare step prints `IDENTICAL` or lists each figure that differs, down to 1 baisa, and then exits with an error.

## 5. Deployment and rollback plan

**Deploy**, outside opening hours:

1. Record the commit that is live now (Coolify → deployments).
2. Take a **full database backup**: Commercial Settings → Backup & restore → Download, **and** a dump of the Marasi database. Keep both off the server.
3. Take the **before** snapshot (section 4) with the periods: this month, yesterday, today.
4. Merge this branch to `main` and deploy the Marasi application in Coolify. Do not touch the other projects on the server. The log should show `3 newly applied` (0051, 0052, 0053).
5. Take the **after** snapshot with the same periods and run the compare. It must print `IDENTICAL`. If it does not, roll back.
6. Smoke test:
   - the login screen;
   - Command Centre;
   - the first real ticket printed at the counter (unchanged).

   The booking tests stay on staging, so no test records are added to live data.
7. **C2 start, a separate step after the compare.** We suggest that at closing time the Accountant counts the safe and tills (not the custodians' floats), checks the bank balance, and enters both in Finance Control → Cash & Bank → Starting balances with **tomorrow** as the start date. Cash Flow then opens tomorrow at exactly those figures, and top-ups ask for Cash or Bank from tomorrow.

**Rollback:** redeploy the recorded previous commit in Coolify. **Leave the database as it is.**

- The new columns are nullable and the new table is separate, so the old build ignores them. We tested this: the old build ran against the migrated staging database with identical totals.
- If the starting balances were already set, the old build goes back to the old Cash Flow rules from the start date: no counted opening, top-ups not deducted, spends deducted from Cash. Redeploying the new build brings C2 back with nothing lost.
- After a rollback, users deleted after the deploy reappear in the old build's user list as disabled accounts. They still cannot sign in.
- Archived visitor categories show as retired.

Restore the backup only if data were damaged. That loses everything recorded after the backup, so it is the last resort.

## 6. C items

**C2 — Top-up from Bank or Cash: done**, as agreed on 13 Dec. It uses the two accounts Cash Flow already has, Cash and Bank.

1. **Starting balances** (Finance Control → Cash & Bank, Accountant, Manager or Admin). Enter the counted Cash and the Bank balance once, with a start date of today or later. A second attempt is refused, and the entry goes into the audit report. From the start date each account opens at exactly the amount entered. The difference from what the records gave shows once, as its own line, "Opening balance set on … (counted − records)". Nothing before the start date changes.
2. **Top-ups.** From the start date the "Send a top-up" pop-up has a required **Paid from: Cash / Bank** field. The amount leaves that account on the top-up date. It shows as "Petty cash top-ups (paid to custodians)" in Cash Flow (screen, PDF and Excel) and in Finance Control's Cash and Bank balances. It is not an expense. The top-up history shows "from Cash Account" or "from Bank Account".
3. **Old top-ups and the current float** stay exactly as they are, with no account and no Cash/Bank effect.
4. **Spends from the start date** still count as expenses everywhere. They no longer come out of Cash, because that money left Cash or Bank at the top-up. Cash Flow shows them as a memo line, "Petty cash spent from the custodians' floats".
5. Before the start date, and on every report period that ends before it, nothing looks or adds up differently.

**C1 — Petty cash receipt number, edit, attachment, permissions, audit: about 1.5 working days. Not started, waiting for your confirmation.**

Already there:

- attaching a receipt when logging a spend (image or PDF, 5 MB limit);
- the custodian editing their own spends, and Manager/Admin editing all;
- balances and the expense ledger updating automatically after an edit.

To build:

- A receipt number field on the spend form and on edit. It is stored in the expense record's existing `receiptNumber` column, so no new column. B6 search already looks at it.
- Attaching or replacing the receipt when editing.
- The Accountant can edit all transactions.
- An audit line for every edit: who, when, and the old and new value of each changed field (date, amount, description, category, receipt no., attachment). Today only "old amount → new amount" is logged.
- Tests, then staging.

*Question:* editing a spend from an already closed period changes that period's expenses. We propose the same rule as expense edits: a warning and confirmation for a settled period. Is that acceptable?

## 7. Effort

A and B fitted inside the 3 working days. A4's breakdown change and C2 are done. Still to do: C1 (about 1.5 working days), once you confirm it.

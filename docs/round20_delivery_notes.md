# Round 20 — Delivery notes

Branch `claude/new-session-iili20`. A and B items are done. C items are estimated only (section 6) and not started.

Every database change is additive: two new nullable columns, applied automatically on start.

- `0051_round20_user_soft_delete.sql` adds `users.deletedAt`.
- `0052_round20_visitor_category_archive.sql` adds `visitor_categories.archivedAt`.

No data is deleted or rewritten, and no past amount changes. The only exception is B11, which deletes a visitor category, as the PRD asks, but only when no ticket has ever used it.

Untouched: ticket printing, ticket numbering, ticket types and their VAT settings, the VAT report, and the Round 19 printer linking.

**Found and fixed while testing:** the start-up migration runner only applies files named in its list (`server/scripts/applyLegacyMigrations.ts`), so new migration files would never have run on live. Both files are now listed. A new test (`server/migrationList.test.ts`) fails if a migration file is ever missing from the list.

## 1. Answer to report-back item 1 — A4, why 51 / 691.024 differs from 285 / 734.930

Nothing has been changed in this report yet. The three figures measure different things.

| Figure on the report | What it actually counts |
|---|---|
| **51** "tickets issued" | Ticket **receipts** (purchases) with a visit date in the period, refunded ones included. |
| **691.024** "Total ticket revenue" | **Not ticket revenue.** It is the Finance revenue for the period: **every stream** (tickets + facility bookings + add-ons + manual revenue), **net of VAT**. On staging the box showed 162.750 while tickets alone were 26.250; the other 136.500 was facility bookings. |
| **285** "Water Park: Count" | **Visitors**: one per ticket line (person), not per receipt. |
| **734.930** "Water Park: amount" | The sum of the ticket lines' amounts: after group discount, **including VAT and ticket fees**, refunded receipts included. |
| Only "Water Park" appears | The breakdown groups by an old field on each line (`companion` or not), not by the real ticket type, so every non-companion line lands in "Water Park". |

So your guess is half right. 285 is visitors and 51 is receipts. But 734.930 is not "before group discounts". The two amounts differ because one is all revenue streams net of VAT, and the other is ticket lines only, gross with VAT and including refunds.

**Proposed fix, waiting for your OK**, about half a day:

- Build the breakdown from the same per-ticket-type figures Finance Reports already uses: issued tickets only, grouped by the real ticket type, so every type sold in the period appears.
- Columns: **Ticket type · Receipts · Visitors · Gross · Discount · VAT · Net**, plus a total row.
- Top box: rename the current box to **"Total revenue (all streams, excl. VAT)"**, which keeps the same number. Add a **"Ticket revenue (excl. VAT)"** box that equals the breakdown's Net total.
  - Alternatively, change the existing box to tickets only. That changes a number the client already sees, so it needs your decision.

## 2. What was done

| Item | Result |
|---|---|
| **A1** Overlap | Hourly bookings are checked on the server on create and on edit; the edited booking is ignored. Touching times (3:00 end, 3:00 start) are allowed. A cancelled booking frees its slot. Bilingual error: *"This facility is already reserved from 14:00 to 17:00 (booking #12). / هذا المرفق محجوز من 14:00 إلى 17:00 (حجز رقم 12)."* Bookings for the same facility are handled one at a time, so two cashiers can't book the same slot at the same moment. |
| **A2** Name + phone | Required on create and on edit, checked on the server. Old bookings without a phone stay visible; editing one asks for the phone. |
| **A3** Pie chart | The slices no longer print raw numbers. A legend shows "Revenue: OMR x.xxx / Expenses: OMR x.xxx" with 3 decimals, equal to the boxes. This pie is the only chart in the app. |
| **A4** | See section 1. Waiting for your OK before any number changes. |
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

### Decisions we made — please confirm or correct

1. **A1, daily and fixed-price facilities:** the PRD covers hourly bookings, so only hourly is blocked. Daily and fixed bookings keep the existing "already booked" warning. Should they be blocked too?
2. **A1, single server:** the one-at-a-time protection assumes the app runs as one server, which is the current Coolify setup. If it is ever scaled to several copies, this needs a database lock, about half a day.
3. **A5, users deleted before this release:** their database rows were already removed, so their names cannot be recovered from the user table.
   - The audit log recovers the name from the original "user deleted" entry and shows it with "(deleted)".
   - Petty cash funds take the name from their spends.
   - Elsewhere the name shows as "—". No blank rows remain in lists.
4. **B7:** see the table above; we read the item as the top-up pop-up only.
5. **B11:** an archived category keeps its code, so a new category must use a different code.

## 3. Staging verification

Staging here means a separate copy of the app in the development environment: its own MariaDB database, all 53 migrations applied, and test users and test data. It is **not your staging server and not a copy of live data.** Please run the same checks on your staging, restored from a live backup, before going live.

PRD test checklist:

| # | Test | Result |
|---|---|---|
| 1 | Overlapping hourly booking | Rejected with the bilingual "reserved from … to …" message (screenshot `a1-overlap-warning.png`) |
| 2 | Booking that starts when the other ends | Accepted |
| 3 | Cancel, then book the same slot | Accepted |
| 4 | No name / no phone, on create and on edit | Rejected |
| 5 | Pie chart / breakdown | Pie legend equals the boxes (`a3-cc-report-print.png`). Breakdown: waiting for A4 OK |
| 6 | Delete a test user | Hidden from lists; history shows "Temp Cashier (deleted)"; cannot sign in; no password hash sent to the browser |
| 7 | Remove used + unused visitor category | Unused deleted, used archived, old reports unchanged (`b11-visitor-categories.png`) |
| 8 | Admin prints a cashier's report | Split by Cash/Card, same as the cashier's own report (`b9-cashier-report-print.png`) |
| 9 | Totals before/after | Identical (section 4) |
| 10 | Ticket printing | No change to any ticket printing or numbering file. Please print one ticket at the counter after deploying |

Also checked on staging:

- B3: an edit to 18:00 is accepted, and an edit into an occupied slot is rejected.
- B7: the Accountant can top up, the Cashier cannot, and the Accountant cannot adjust a balance.
- B8: Cash 44.400 + Card 118.350 = Total 162.750, which equals the ledger.
- B9: the cashier filter narrows ticket purchases (2 of 3) and bookings.
- B4: the dated report's balances agree with the database (opening 45.500, spent 15.250, closing 30.250).

Automated checks: `pnpm exec tsc --noEmit` is clean, and `pnpm exec vitest run` passes (101 tests in 18 files). New tests cover the overlap rule, the payment-method split, the petty cash day report and search, and the migration list.

## 4. Totals before and after — identical

Rehearsal on staging:

1. The **current live code** (`main`, Round 19) was run against the staging database.
2. The **new code** was run against the same database, after its migrations.
3. A snapshot of every figure from both was compared.

The figures came from Command Centre, the Comprehensive Operations Report, Finance Control / Finance Reports, Cash Flow, the VAT report and Payables. The periods were 1–31 Dec, 12 Dec and 13 Dec, 673 figures in all. **Every figure was identical.**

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
4. Merge this branch to `main` and deploy the Marasi application in Coolify. Do not touch the other projects on the server. The log should show `2 newly applied` (0051, 0052).
5. Take the **after** snapshot with the same periods and run the compare. It must print `IDENTICAL`. If it does not, roll back.
6. Smoke test:
   - the login screen;
   - Command Centre;
   - the first real ticket printed at the counter (unchanged).

   The booking tests stay on staging, so no test records are added to live data.

**Rollback:** redeploy the recorded previous commit in Coolify. **Leave the database as it is.**

- The two new columns are nullable, and the old build ignores them. We tested this: the old build ran against the migrated staging database with identical totals.
- After a rollback, users deleted after the deploy reappear in the old build's user list as disabled accounts. They still cannot sign in.
- Archived visitor categories show as retired.

Restore the backup only if data were damaged. That loses everything recorded after the backup, so it is the last resort.

## 6. C items — effort estimates (not started)

**C1 — Petty cash receipt number, edit, attachment, permissions, audit: about 1.5 working days.**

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

**C2 — Top-up from Bank or Cash: about 2 working days, but it needs a decision first.**

Today a top-up moves no money in Cash Flow. Each **spend** is recorded as an expense paid from the **Cash** account at the moment it is spent. If the top-up is also deducted from Bank or Cash, every rial would be counted twice: once at the top-up and once at the spend.

Our proposal:

- Treat the petty cash float as its own account, **Petty cash**, next to Cash and Bank.
- A top-up becomes a transfer from Bank or Cash into Petty cash. It is not an expense.
- Spends made after go-live come out of Petty cash instead of Cash. The expense totals stay the same.
- Old top-ups and old spends stay exactly as they are.

*Decision needed:* the float the custodians hold today is still counted inside Cash. At go-live, either:

- (a) record one transfer of the current unspent float from Cash to Petty cash, dated the go-live day; this changes no past figures; or
- (b) start Petty cash at zero.

We recommend (a).

**Work:** a new nullable column on top-ups (the source account), Cash Flow and Finance Control showing the Petty cash account, tests, and the before/after totals check.

## 7. Effort

A and B fitted inside the 3 working days, so no extra time is needed. Still to do:

- A4's breakdown change, half a day once you confirm;
- C1 and C2 as estimated above, once you confirm scope.

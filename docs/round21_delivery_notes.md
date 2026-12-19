# Round 21 — Delivery notes

Branch `claude/new-session-iili20`.

- Items 1 to 6 are done and checked on staging.
- Item 7 has an estimate only, as asked (section 5).
- Item 8 has an estimate only (section 5).

**Not done from here: the photos from the real thermal printer.** This environment has no printer. Section 3 shows exactly what the browser and the print agent send to the printer.

Please do this before deploying:

1. Print a booking receipt, a deposit receipt and an entry ticket on the XP-T361U.
2. Send us the photos.

Do not deploy to live until the photos are confirmed.

## 1. Answers to "Please report back to us"

**1. Photos.** See above. The images in section 3 come from the same print code. They are not a replacement for the real printer.

**2. Why the values were clipped, and the entry ticket.**

- **The cause.** Each field was one table row: the label on the right, the value on the left. Values were not allowed to wrap. One long value, the facility name "الإستراحة رقم -1- التأجير بالساعة", made the value column wider than the paper.
- **Why the left edge.** The receipt is printed right to left, so the extra width ran off the left edge. Every value in that column lost its start. That explains each line in the photo:
  - "6" for the date and for the receipt number;
  - "t" for the name and "2765" for the phone;
  - empty Time from, Time to and booking number;
  - one character for the duration;
  - the "stray character" at the end of the Facility line, which was the clipped start of the English name. There is no stray character in the data.
- **We reproduced it exactly** on staging before fixing it (`r21-receipts-before.png`).
- **The entry ticket was not affected and is not changed.**
  - Its file (`TicketReceipt.tsx`) is untouched.
  - The new print rules apply only to the two receipts (class `receipt-doc`).
  - We printed the ticket before and after the change in all three print paths: print agent, browser at 80 mm and browser at 58 mm. The output is **pixel-identical**, and its HTML is byte-identical (`r21-ticket-before-after.png`).

**3. Estimates.** Item 7: about 1 working day, not difficult. Item 8: about 1¾ working days in total. Details in section 5.

**4. Questions.**

- **Remove on a used visitor category** archives it. It never deletes history. What happens:
  - the category disappears from the ticket screen and can no longer be sold;
  - old tickets and reports keep its name and figures;
  - the settings list shows it as "Removed (archived)".
  
  Only a category that no ticket ever used is really deleted. Both cases ask for confirmation first.
- **The 5% VAT on facility bookings** comes from a setting, not from the code.
  - Every facility type has its own "Apply VAT" and "VAT %" in Commercial Settings → Facility types. The default for a new facility type is 5%.
  - Add-ons have their own VAT setting too.
  - The booking receipt prints the rate that was used.

**5. Deployment.** See section 6. Totals before and after were identical.

**6. Effort.** Items 1 to 6 fitted inside the 3 working days. Item 7 needs your go-ahead.

## 2. What was done

| # | Item | Result |
|---|---|---|
| 1 | Facility Booking Receipt | Each field is a label line (Arabic on the right, English on the left) with the value below it in bold, full width. Long values wrap and are never clipped. Shows booking no., name, phone, date (or from/to dates), time from, time to, duration (e.g. "2 hours / ساعتان"), facility, price, VAT, total and status. All small lines are solid black and bold. |
| 2 | Security Deposit Receipt | Same layout. Shows receipt no., name, phone, **date and time received** (Oman time; a back-dated deposit shows its date plus "Recorded at"), linked booking no., facility, amount, payment method and status. It now prints through the print agent first, like the ticket, so it gets **the same paper-cut command**. If the agent is not running on that PC, the browser prints it as before, and then the Windows driver decides about cutting. |
| 3 | Petty cash search | Fixed for all three roles; see below. |
| 4 | Revenue Report: Admin chooses the cashier | On **Finance Reports**, an Admin or Super Admin now has a **Cashier** selection next to the From / To dates: "All cashiers" and every active cashier (other active staff who record sales are listed below them). With a cashier chosen, the screen shows that cashier's Cash / Card / Bank split for the dates. "Revenue report PDF" then prints exactly the report the cashier prints for themselves. "All cashiers" prints the full Revenue Report as before. A cashier still sees only their own report, with no selection. |
| 5 | Visitor category status | Every category shows a badge: **Active**, **Retired** or **Removed (archived)**. Retire and Remove rules are unchanged. |
| 6 | Top-up date and payment type | The pop-up has a **Top-up date** and a required **Payment type: Cash or Bank**. The Admin can choose the date: today or earlier, never in the future (the server refuses a future date). The Accountant's top-ups are always dated today. Both values are saved on the top-up and shown in the petty cash lists, the petty cash PDF report and the audit log ("15.000 OMR, dated 2026-12-15, Bank"). **Record only**: no Cash or Bank account and no balance changes. Old top-ups are unchanged and show "—". |

### Item 3: what was wrong with the search

We reproduced the failure with the petty cash user, the Accountant and the Admin.

| Who | What failed |
|---|---|
| Accountant, Admin | **No search box on their screen.** It existed only inside one custodian's opened history. There, a match in the spends list showed next to "No transactions match your search." from the empty top-ups list, so it looked broken. There was also no way to search by custodian name. |
| Everyone | Arabic typed differently found nothing: "اسمنت" did not find "إسمنت" (the same for أ/إ/آ, ة/ه, ى/ي and diacritics). Dates could not be searched. The date selection changed only the PDF, not the list. There was no clear button. |

Now:

- The Accountant and the Admin have a search across **all custodians** at the top of the Custodians card, with a date selection. Results show the custodian's name.
- Inside an opened custodian, a list with no match is hidden, and one message shows when neither list matches.
- The search matches as you type, on all of these:
  - description, category, payee and receipt number;
  - **custodian name**;
  - payment type (Cash or Bank);
  - **amount**: "12", "4.5" and "OMR 50.000" all work;
  - **date**: "18/12/2026", "18/12" or "8/12".
- Arabic matches however it is spelled, and Arabic-Indic digits count as digits.
- Several words must all match.
- The custodian's date selection filters the list too, together with the search.
- There is a **clear (×) button**. "No transactions match your search" comes with a Clear button.

### Round 20 C2 is taken out

Your decision says there are no Bank or Cash accounts and no running balances. So the Round 20 C2 additions are removed:

- the "Starting balances" box in Finance Control;
- the top-up and opening-balance lines in Cash Flow;
- every effect of top-ups and petty cash spends on the Cash and Bank balances.

Cash Flow and Finance Control work exactly as they did before Round 20's C2. Nothing changes as long as starting balances were never set on live; the C2 review result "Not done" says they were not. The pre-deployment check in section 6 confirms it. Their database table and columns stay, unused, because nothing is ever dropped.

Item 6 saves the payment type and date in **two new columns** (`paymentType`, `topUpDate`), not in the C2 columns. The Round 20 build counts a top-up that has the C2 columns filled as cash leaving an account. If live were ever rolled back to Round 20, top-ups recorded in Round 21 would then have changed its Cash Flow. With the new columns, a rollback is safe; we tested this (section 4).

## 3. Staging checks

Staging is the separate development copy with its own MariaDB database and dummy data, not a copy of live data.

| # | Test | Result |
|---|---|---|
| 1 | Booking receipt with a long Arabic/English name, full phone, long facility name, 14:30–16:30 | All fields visible; nothing outside the printable width; times and "2 hours" shown (`r21-receipts-after.png`, left) |
| 2 | Deposit receipt | DEP-000002, name, phone, "19/12/2026 11:50", booking #10 all visible (right) |
| 3 | Entry ticket | Pixel-identical before and after (`r21-ticket-before-after.png`) |
| 4 | Petty cash search by description, amount, custodian and date, Arabic and English | Works for the custodian, the Accountant and the Admin, also together with the date (`r21-search-superadmin.png`) |
| 5 | Revenue Report as Admin | Cashier and dates shown; Cashier One Cash 39.900 / Card 7.350 / Bank 0.000, the same as Cashier One's own report (`r21-revenue-cashier-screen.png`, `r21-revenue-cashier-print.png`) |
| 6 | Visitor categories | Every category shows Active or Removed (archived) (`r21-visitor-categories.png`) |
| 7 | Top-up as Admin and as Accountant | Pop-up as described above (`r21-topup-superadmin.png`, `r21-topup-accountant1.png`). Checked: no type rejected; future date rejected; Admin 15.000 Bank dated 15/12 saved; the Accountant's date forced to today; old top-up unchanged; Cash Flow and Cash/Bank unchanged; float +25.000; audit log lines correct |
| 8 | Ticket time | Not started (item 7 is estimate only) |
| 9 | Totals before and after | Identical (section 4) |

Automated checks: `pnpm exec tsc --noEmit` is clean, and `pnpm exec vitest run` passes (107 tests). New tests cover the search: Arabic spellings, dates, custodian name, several words and payment type.

## 4. Totals before and after — identical

We ran two builds against the same staging database and compared every figure with `pnpm totals:snapshot`:

- **before:** the live code (`main`, Round 20);
- **after:** this branch.

The figures cover Command Centre, the Comprehensive Operations Report, Finance Control / Finance Reports, Cash Flow, the VAT report and Payables.

1. **Deployment rehearsal:** 8 periods (1–31 Dec; 9, 10, 12–13, 13, 15, 18–19 and 19 Dec), 1,686 figures. **Every figure was identical.** The only differences were the removed C2 fields, which were all 0.
2. **Rollback rehearsal:** after Round 21 top-ups with a date and payment type had been recorded, the Round 20 build and this build gave the **same 1,722 figures**.

## 5. Estimates (not started)

### Item 7: transaction time on the ticket, about 1 working day

It is not difficult.

- **The time is already saved.** Every ticket purchase records its time to the second, and so do facility bookings, deposits and petty cash entries.
- **The ticket:** one extra line, "التاريخ والوقت / Date & time: 19/12/2026 14:32:05". It is printed from the time the server saved, not the PC clock, so it matches the system exactly. Nothing else on the ticket changes. About ¼ day.
- **The lists:** the same time with seconds in the Ticket Desk recent purchases, the cashier report, the Admin's cashier report and the revenue transactions list. About ½ day.
- **Testing:** staging, then a test ticket on both printers (XP-T361U and the XP-251B at your office). About ¼ day, plus your photos.
- **Time zone.** On staging the server, the database and the app all run on UTC, and the app converts to Oman time (UTC+4). Before we start, please run this on live:
  - in the database: `SELECT @@global.time_zone, @@session.time_zone, NOW(), UTC_TIMESTAMP();` — `NOW()` should equal `UTC_TIMESTAMP()`;
  - in the app container: `date`, which should show UTC.
  
  If either is not UTC, tell us; it changes how the time is converted.

### Item 8: petty cash receipt number, edit and attachment, about 1¾ working days in total

| Part | Estimate | What it takes |
|---|---|---|
| Receipt number | ½ day | A field on the spend form and on edit, shown in the lists and the PDF report. It uses the expense record's existing receipt-number column, so there is no database change. The search already looks at it. |
| Edit | ¾ day | The custodian already edits only their own spends. Add: the Accountant can edit all (today Manager and Admin can). The audit log records who, when, and the old and new value of every changed field (date, amount, description, category, receipt no., attachment). Today it records only "old amount → new amount". |
| Attachment | ½ day | Uploading a photo or PDF when logging a spend, and viewing it, already exist. Add: attaching or replacing it when editing, and a "View receipt" link in the Accountant's and Admin's lists. |

**Can editing a past expense change balances or reports?** Yes. A petty cash spend is a paid cash expense, so changing its amount or date changes:

- the custodian's float balance;
- the expenses (and net result) of that date's period in Command Centre, Finance Control, the reports and the Comprehensive Operations Report;
- Cash Flow for that date.

The category, description, receipt number and attachment change no figure. We propose the same safeguards as expense edits: a warning and confirmation when the date is in a settled period, and every change in the audit log.

## 6. Deployment and rollback plan

Deploy **Sunday to Wednesday only**, **after you confirm the printer photos**.

**Deploy:**

1. Record the commit that is live now (Coolify → deployments). It should be the Round 20 merge `6f43238`.
2. **Pre-deployment check**, read-only, in the live database:
   ```sql
   SELECT COUNT(*) FROM account_starting_balances;
   SELECT COUNT(*) FROM petty_cash_allocations WHERE sourceAccount IS NOT NULL;
   ```
   Both must be **0**. If either is not, **stop and tell us**: someone used Round 20's C2, and taking it out would change Cash Flow from its start date.
3. Take a **full database backup**: Commercial Settings → Backup & restore → Download, **and** a database dump. Keep both off the server.
4. Take the **before** totals snapshot: this month, yesterday and today.
5. Merge this branch to `main` and deploy the Marasi application in Coolify only. The log should show `apply drizzle/migrations/0054_round21_topup_payment_type.sql`: two new nullable columns.
6. Take the **after** snapshot with the same periods and run the compare. It must print `IDENTICAL`. If it does not, roll back.
7. Smoke test:
   - the login screen;
   - Command Centre;
   - reprint one booking receipt and one deposit receipt;
   - one real entry ticket at the counter (unchanged).

**Rollback:** redeploy the recorded previous commit in Coolify and **leave the database as it is**.

- The two new columns are nullable, and the Round 20 build ignores them. It also ignores top-ups recorded by Round 21; tested, identical totals.
- After a rollback, top-ups keep their saved date and type in the database, but the Round 20 screens do not show them.
- Restore the backup only if data were damaged. That loses everything recorded after the backup, so it is the last resort.

**Database changes:** one additive migration, `0054_round21_topup_payment_type.sql`, which adds two nullable columns. No data is rewritten and no past amount changes.

**Untouched:** ticket numbering, the ticket types and their VAT settings, the VAT report, the entry ticket and the Round 19 printer linking.

-- PRD Round 21, item 6: every new petty cash top-up records its payment type
-- (Cash or Bank) and its date (chosen by the Admin, today for the
-- Accountant). Record only: no account and no running balance.
--
-- New columns rather than Round 20's sourceAccount / businessDate: the
-- Round 20 build counts a top-up that has those set as cash leaving the
-- Cash or Bank account, so if live were ever rolled back to it, top-ups
-- recorded by this round would change its Cash Flow. Round 21 never writes
-- those two columns; the Round 20 build ignores these two.
-- Additive only: NULL on every existing top-up (shown as "—").
ALTER TABLE `petty_cash_allocations`
  ADD COLUMN `paymentType` ENUM('cash','bank') NULL,
  ADD COLUMN `topUpDate` DATE NULL;

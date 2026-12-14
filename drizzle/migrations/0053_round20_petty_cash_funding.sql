-- PRD Round 20, item C2: a petty cash top-up is paid from the Cash or the
-- Bank Account and leaves that account in Cash Flow and Finance Control.
-- Additive only: one new table and two new NULL columns. Existing top-ups
-- keep NULL in both, so they stay exactly as they are (no account effect).
--
-- account_starting_balances: the counted Cash and Bank balances the
-- Accountant sets once, at a start date of today or later. One row per
-- account; the UNIQUE key is what makes "once" hold.
CREATE TABLE IF NOT EXISTS `account_starting_balances` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `account` ENUM('cash','bank') NOT NULL,
  `businessDate` DATE NOT NULL,
  `amount` DECIMAL(12,3) NOT NULL,
  `createdBy` INT NOT NULL,
  `createdAt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `account_starting_balances_account_unique` (`account`)
);
ALTER TABLE `petty_cash_allocations`
  ADD COLUMN `sourceAccount` ENUM('cash','bank') NULL,
  ADD COLUMN `businessDate` DATE NULL;

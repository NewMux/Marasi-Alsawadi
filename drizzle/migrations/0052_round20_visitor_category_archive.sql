-- PRD Round 20, item B11: an Admin can remove a visitor category. One that
-- was never used on a ticket is deleted; one that was used is archived
-- instead: it leaves the ticket screen and can't be sold, but the row stays
-- so old tickets and reports keep its name and figures. Additive: NULL = not
-- archived.
ALTER TABLE `visitor_categories` ADD COLUMN `archivedAt` TIMESTAMP NULL;

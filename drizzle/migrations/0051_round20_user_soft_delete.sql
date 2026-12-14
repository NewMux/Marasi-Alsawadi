-- PRD Round 20, item A5: deleting a user used to remove the row, so every
-- record that user created showed a blank name. A deleted account is now kept
-- (disabled, password removed) and marked here; lists and selections hide it
-- and history shows its name with "(deleted)". Additive: NULL = not deleted.
ALTER TABLE `users` ADD COLUMN `deletedAt` TIMESTAMP NULL;

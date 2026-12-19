import { readFileSync } from "node:fs";
import { join } from "node:path";
import mysql from "mysql2/promise";

// The repository's schema history predates drizzle-kit's own migration
// journal (drizzle/meta/_journal.json only knows about 0000_chubby_marrow).
// Migrations 0001-0008 are hand-written SQL files layered on top and were
// never wired into `pnpm db:push`. This script applies all of them, in
// order, against DATABASE_URL, tracking what's already been applied so it's
// safe to re-run (e.g. after a failure partway through).
export const MIGRATION_FILES = [
  "drizzle/0000_chubby_marrow.sql",
  "drizzle/migrations/0001_add_hr_attendance_and_leave.sql",
  "drizzle/migrations/0002_add_settlement_and_petty_cash.sql",
  "drizzle/migrations/0003_add_ticketing_and_expense_management.sql",
  "drizzle/migrations/0004_add_service_rates.sql",
  "drizzle/migrations/0005_add_public_tickets_gate_scans_whatsapp.sql",
  "drizzle/migrations/0006_add_super_admin_auth_and_ticket_fee_lines.sql",
  "drizzle/migrations/0007_fix_reservation_omr_precision.sql",
  "drizzle/migrations/0008_add_prd_ticketing_model.sql",
  "drizzle/migrations/0009_add_expense_receipt_attachment_and_categories.sql",
  "drizzle/migrations/0010_fix_guests_id_reference_column.sql",
  "drizzle/migrations/0011_add_expense_adjustments.sql",
  "drizzle/migrations/0012_widen_omr_amounts_to_baisa_precision.sql",
  "drizzle/migrations/0013_add_revenue_categories_and_records.sql",
  "drizzle/migrations/0014_fix_revenue_tables_timestamp_defaults.sql",
  "drizzle/migrations/0015_add_revenue_adjustments.sql",
  "drizzle/migrations/0016_add_ticket_purchase_refunds.sql",
  "drizzle/migrations/0017_add_assets.sql",
  "drizzle/migrations/0018_add_petty_cash_funds.sql",
  "drizzle/migrations/0019_widen_record_category_name_columns.sql",
  "drizzle/migrations/0020_water_park_capex_category_rename.sql",
  "drizzle/migrations/0021_add_ticket_refund_reason.sql",
  "drizzle/migrations/0022_add_petty_cash_spend_attachment.sql",
  "drizzle/migrations/0023_add_partner_entities.sql",
  "drizzle/migrations/0024_add_facility_bookings.sql",
  "drizzle/migrations/0025_add_revenue_asset_attachments.sql",
  "drizzle/migrations/0026_add_partner_discount_rules.sql",
  "drizzle/migrations/0027_add_asset_inventory_fields.sql",
  "drizzle/migrations/0028_add_facility_booking_lifecycle.sql",
  "drizzle/migrations/0029_add_attachments_and_petty_cash_allocations.sql",
  "drizzle/migrations/0030_add_ticket_types_and_categories.sql",
  "drizzle/migrations/0031_add_visitor_category_rules.sql",
  "drizzle/migrations/0032_scope_group_discount_tiers_by_ticket_type.sql",
  "drizzle/migrations/0033_add_per_price_vat_fields.sql",
  "drizzle/migrations/0034_add_addon_service_vat_fields.sql",
  "drizzle/migrations/0035_facility_booking_payment_stages.sql",
  "drizzle/migrations/0036_add_mixed_payment_breakdown.sql",
  "drizzle/migrations/0037_add_facility_booking_start_time.sql",
  "drizzle/migrations/0038_facility_type_auto_cancel.sql",
  "drizzle/migrations/0039_ticket_type_revenue_category.sql",
  "drizzle/migrations/0040_add_system_settings.sql",
  "drizzle/migrations/0041_category_parent.sql",
  "drizzle/migrations/0042_paid_balance_amounts.sql",
  "drizzle/migrations/0043_cash_flow_adjustments.sql",
  "drizzle/migrations/0044_cashier_role.sql",
  "drizzle/migrations/0045_finance_settlements.sql",
  "drizzle/migrations/0046_payment_accounts.sql",
  "drizzle/migrations/0047_facility_categories.sql",
  "drizzle/migrations/0048_data_restore_requests.sql",
  "drizzle/migrations/0049_round18_finance.sql",
  "drizzle/migrations/0050_round18_vat_activation.sql",
  "drizzle/migrations/0051_round20_user_soft_delete.sql",
  "drizzle/migrations/0052_round20_visitor_category_archive.sql",
  "drizzle/migrations/0053_round20_petty_cash_funding.sql",
  "drizzle/migrations/0054_round21_topup_payment_type.sql",
];

// A schema-object-already-exists error (duplicate column/key/table) from a
// migration's DDL means the effect this migration exists to produce is
// already there — the only realistic way that happens for a migration this
// runner hasn't recorded yet is two server instances booting concurrently
// (e.g. during a Coolify rolling redeploy) and racing to apply the same new
// migration: DDL auto-commits per statement, so the loser lands here mid-
// file rather than failing cleanly up front. Treating it as "this migration
// is already applied" instead of crashing the boot lets the losing instance
// come up rather than taking the whole deploy down. This assumes the race
// is whole-file (the winner ran every statement, not just the one the loser
// collided on) — true for every migration in MIGRATION_FILES today, whose
// statements are unconditional ALTER/CREATE with no earlier step that could
// legitimately fail independently of this one.
const ALREADY_APPLIED_ERROR_CODES = new Set([
  "ER_DUP_FIELDNAME", // ALTER TABLE ... ADD COLUMN — column already exists
  "ER_DUP_KEYNAME", // ALTER TABLE ... ADD KEY/INDEX — key already exists
  "ER_TABLE_EXISTS_ERROR", // CREATE TABLE — table already exists
]);

// Exported so server/_core/index.ts can run this automatically on every
// server boot (PRD Round 8: the recurring "insert fails" bug reports —
// guests, revenue_categories, expense/asset/revenue_records, and now
// ticket_types — all traced back to a migration that was never actually
// applied to the live database, because applying it was a manual,
// easy-to-forget deployment-checklist step. Since `_schema_migrations`
// already tracks what's applied, running this on every boot is a safe,
// idempotent no-op once a database is up to date, and eliminates the
// entire class of bug rather than fixing one more instance of it.
export async function applyLegacyMigrations(connectionString: string) {
  const connection = await mysql.createConnection({ uri: connectionString, multipleStatements: true });
  try {
    await connection.query(
      "CREATE TABLE IF NOT EXISTS `_schema_migrations` (`filename` VARCHAR(255) NOT NULL PRIMARY KEY, `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    );

    const [appliedRows] = await connection.query("SELECT filename FROM `_schema_migrations`");
    const applied = new Set((appliedRows as Array<{ filename: string }>).map((row) => row.filename));

    let appliedCount = 0;
    for (const relativePath of MIGRATION_FILES) {
      if (applied.has(relativePath)) continue;
      console.log(`apply ${relativePath} ...`);
      const raw = readFileSync(join(process.cwd(), relativePath), "utf8");
      // drizzle-kit's own generated files (e.g. 0000_chubby_marrow.sql) use
      // "--> statement-breakpoint" to mark statement boundaries for its own
      // migrator — it isn't valid SQL and must be stripped/split on, not
      // executed. Hand-written migrations don't contain this marker, so the
      // split is a no-op for them.
      const statements = raw.split(/--\>\s*statement-breakpoint/g).map((part) => part.trim()).filter(Boolean);
      try {
        for (const statement of statements) await connection.query(statement);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (!code || !ALREADY_APPLIED_ERROR_CODES.has(code)) throw error;
        console.warn(`skip  ${relativePath} — already applied (${code}), likely a concurrent deploy race`);
      }
      try {
        await connection.query("INSERT INTO `_schema_migrations` (filename) VALUES (?)", [relativePath]);
      } catch (error) {
        const code = (error as { code?: string }).code;
        // The DDL race above can be won by a concurrent instance between
        // this one's last ALTER/CREATE statement and this INSERT — that
        // instance's own INSERT already recorded the migration as applied,
        // so this one hitting the same primary key here is the same
        // "already applied" race, just one statement later.
        if (code !== "ER_DUP_ENTRY") throw error;
        console.warn(`skip  ${relativePath} — tracking row already inserted (${code}), likely a concurrent deploy race`);
      }
      console.log(`done  ${relativePath}`);
      appliedCount += 1;
    }
    return { appliedCount, totalCount: MIGRATION_FILES.length };
  } finally {
    await connection.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  applyLegacyMigrations(connectionString)
    .then(({ appliedCount, totalCount }) => console.log(`All migrations applied (${appliedCount} newly applied, ${totalCount} total).`))
    .catch((error) => {
      console.error("Migration failed:", error);
      process.exit(1);
    });
}

import {
  int, mysqlEnum, mysqlTable, text, timestamp, varchar, decimal, boolean, date, datetime, unique
} from "drizzle-orm/mysql-core";

// ─── Users & Auth ────────────────────────────────────────────────────────────
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["staff", "manager", "admin", "guard", "super_admin", "petty_cash", "cashier"]).default("staff").notNull(),
  username: varchar("username", { length: 64 }).unique(),
  passwordHash: text("passwordHash"),
  mustChangePassword: boolean("mustChangePassword").default(true).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  // PRD Round 20, item A5: a deleted account is kept (disabled, no password)
  // so the history it created still shows its name, marked "(deleted)".
  deletedAt: timestamp("deletedAt"),
});
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const userSessions = mysqlTable("user_sessions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  lastUsedAt: timestamp("lastUsedAt").defaultNow().notNull(),
  revokedAt: timestamp("revokedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type UserSession = typeof userSessions.$inferSelect;

// ─── Property Units ───────────────────────────────────────────────────────────
export const propertyUnits = mysqlTable("property_units", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 128 }).notNull(),
  type: mysqlEnum("type", ["room", "chalet"]).default("room").notNull(),
  capacity: int("capacity").default(2).notNull(),
  ratePerNight: decimal("ratePerNight", { precision: 10, scale: 2 }).default("0").notNull(),
  status: mysqlEnum("status", ["available", "occupied", "maintenance", "out_of_order"]).default("available").notNull(),
  floor: varchar("floor", { length: 16 }),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type PropertyUnit = typeof propertyUnits.$inferSelect;

// ─── Guests ───────────────────────────────────────────────────────────────────
export const guests = mysqlTable("guests", {
  id: int("id").autoincrement().primaryKey(),
  fullName: varchar("fullName", { length: 128 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  email: varchar("email", { length: 320 }),
  nationality: varchar("nationality", { length: 64 }),
  idReference: varchar("idReference", { length: 96 }),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Guest = typeof guests.$inferSelect;

// ─── Reservations ─────────────────────────────────────────────────────────────
export const reservations = mysqlTable("reservations", {
  id: int("id").autoincrement().primaryKey(),
  reference: varchar("reference", { length: 40 }).notNull().unique(),
  kind: mysqlEnum("kind", ["room", "chalet", "aqua_day_pass"]).notNull(),
  guestId: int("guestId").notNull(),
  unitId: int("unitId"),
  checkInAt: timestamp("checkInAt"),
  checkOutAt: timestamp("checkOutAt"),
  visitDate: timestamp("visitDate"),
  adults: int("adults").default(1).notNull(),
  children: int("children").default(0).notNull(),
  quantity: int("quantity").default(1).notNull(),
  unitRate: decimal("unitRate", { precision: 12, scale: 2 }).default("0").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 2 }).default("0").notNull(),
  status: mysqlEnum("status", ["pending", "confirmed", "checked_in", "checked_out", "cancelled"]).default("pending").notNull(),
  source: mysqlEnum("source", ["walk_in", "phone", "online", "agent"]).default("walk_in").notNull(),
  notes: text("notes"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Reservation = typeof reservations.$inferSelect;

// ─── Aqua Park ────────────────────────────────────────────────────────────────
export const aquaParkCapacity = mysqlTable("aqua_park_capacity", {
  id: int("id").autoincrement().primaryKey(),
  date: date("date").notNull().unique(),
  maxCapacity: int("maxCapacity").default(200).notNull(),
  updatedBy: int("updatedBy"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const aquaParkTickets = mysqlTable("aqua_park_tickets", {
  id: int("id").autoincrement().primaryKey(),
  date: date("date").notNull(),
  guestName: varchar("guestName", { length: 128 }).notNull(),
  quantity: int("quantity").default(1).notNull(),
  pricePerTicket: decimal("pricePerTicket", { precision: 10, scale: 2 }).notNull(),
  totalAmount: decimal("totalAmount", { precision: 10, scale: 2 }).notNull(),
  ticketType: mysqlEnum("ticketType", ["adult", "child", "group"]).default("adult").notNull(),
  entered: boolean("entered").default(false).notNull(),
  enteredAt: timestamp("enteredAt"),
  issuedBy: int("issuedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type AquaParkTicket = typeof aquaParkTickets.$inferSelect;

// ─── Sales Tickets / Customer Visits ──────────────────────────────────────────
export const salesTicketSequences = mysqlTable("sales_ticket_sequences", {
  ticketYear: int("ticketYear").primaryKey(),
  lastSequence: int("lastSequence").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const serviceRates = mysqlTable("service_rates", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  department: mysqlEnum("department", ["aqua_park", "rooms", "fnb", "general"]).default("aqua_park").notNull(),
  ticketType: mysqlEnum("ticketType", ["waterpark", "companion"]),
  unitPrice: decimal("unitPrice", { precision: 12, scale: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("OMR").notNull(),
  description: text("description"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ServiceRate = typeof serviceRates.$inferSelect;

// ─── PRD Phase 1 Ticketing ─────────────────────────────────────────────────────
// These tables are intentionally separate from the future WhatsApp/QR ticket
// entities above. Ticket numbers are continuous and never include a date.
export const ticketNumberSequences = mysqlTable("ticket_number_sequences", {
  id: int("id").primaryKey().default(1),
  lastNumber: int("lastNumber").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// PRD Round 7: fully Admin-manageable ticket types (grouped "Water Park" /
// "Other Tickets") and visitor categories, with an editable price for every
// Ticket Type x Category combination — replaces the old fixed
// waterpark/companion ticketType enum and the hardcoded-free
// under_two/person_of_determination/senior categories.
export const ticketTypes = mysqlTable("ticket_types", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  ticketGroup: mysqlEnum("ticketGroup", ["water_park", "other_tickets"]).default("water_park").notNull(),
  // PRD Round 10: VAT moves from one hardcoded system-wide 5% into a direct
  // per-price field — an apply toggle and its own editable rate, defaulting
  // to the prior behavior (on, 5%) so migrating existing rows changes
  // nothing until an Admin edits one.
  applyVat: boolean("applyVat").default(true).notNull(),
  vatPercent: decimal("vatPercent", { precision: 5, scale: 2 }).default("5.00").notNull(),
  // PRD Round 15, Section 7.1: linked the same way Facility Types/Add-on
  // Services already are, so recording a manual Revenue transaction can
  // offer this exact ticket type as a category — nullable since rows
  // created before this round have none yet (lazily backfilled on first use).
  revenueCategoryId: int("revenueCategoryId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TicketTypeRow = typeof ticketTypes.$inferSelect;

export const visitorCategories = mysqlTable("visitor_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  displayOrder: int("displayOrder").default(0).notNull(),
  // PRD Round 8, Section 2: restored behavioral fields from the old fixed
  // Water Park categories — max per booking (e.g. Companion's cap of 2 per
  // family; null = unlimited) and whether this category's tickets count
  // toward the group-discount tier's ticket-count threshold (the old free
  // categories — Retiree, Special Needs, Under 2 — were excluded).
  maxPerBooking: int("maxPerBooking"),
  countsTowardGroupDiscount: boolean("countsTowardGroupDiscount").default(true).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  // PRD Round 20, item B11: set when an Admin removes a category that is
  // already on issued tickets (it is archived, never deleted). NULL = live.
  archivedAt: timestamp("archivedAt"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type VisitorCategory = typeof visitorCategories.$inferSelect;

export const ticketPrices = mysqlTable("ticket_prices", {
  id: int("id").autoincrement().primaryKey(),
  ticketTypeId: int("ticketTypeId").notNull(),
  categoryId: int("categoryId").notNull(),
  unitPrice: decimal("unitPrice", { precision: 12, scale: 3 }).default("0").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  typeCategoryUnique: unique("ticket_prices_type_category_unique").on(table.ticketTypeId, table.categoryId),
}));
export type TicketPrice = typeof ticketPrices.$inferSelect;

export const ticketDiscountTiers = mysqlTable("ticket_discount_tiers", {
  id: int("id").autoincrement().primaryKey(),
  // PRD Round 9 follow-up (group discounts, Section 2): each ticket type
  // now has its own independent set of quantity tiers — e.g. 25 tickets can
  // be 20% off for Water Park but only 10% off for a festival — instead of
  // one shared table applying everywhere.
  ticketTypeId: int("ticketTypeId").notNull(),
  minTickets: int("minTickets").notNull(),
  maxTickets: int("maxTickets"),
  percentage: decimal("percentage", { precision: 5, scale: 2 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TicketDiscountTier = typeof ticketDiscountTiers.$inferSelect;

export const ticketPurchases = mysqlTable("ticket_purchases", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  visitDate: date("visitDate").notNull(),
  chargeableTicketCount: int("chargeableTicketCount").default(0).notNull(),
  discountPercentage: decimal("discountPercentage", { precision: 5, scale: 2 }).default("0").notNull(),
  baseSubtotal: decimal("baseSubtotal", { precision: 12, scale: 3 }).default("0").notNull(),
  discountAmount: decimal("discountAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  vatAmount: decimal("vatAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  feeTotal: decimal("feeTotal", { precision: 12, scale: 3 }).default("0").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 3 }).notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank", "mixed"]).default("cash").notNull(),
  // PRD Round 14, Section 6: only ever set when paymentMethod is "mixed" —
  // the staff-entered split that must sum to totalAmount, so the receipt
  // can show the exact breakdown instead of one combined "Mixed" line.
  cashAmount: decimal("cashAmount", { precision: 12, scale: 3 }),
  cardAmount: decimal("cardAmount", { precision: 12, scale: 3 }),
  bankAmount: decimal("bankAmount", { precision: 12, scale: 3 }),
  notes: text("notes"),
  issuedBy: int("issuedBy").notNull(),
  status: mysqlEnum("status", ["issued", "refunded"]).default("issued").notNull(),
  refundedAt: timestamp("refundedAt"),
  refundedBy: int("refundedBy"),
  refundReason: text("refundReason"),
  partnerEntityId: int("partnerEntityId"),
  partnerEntityName: varchar("partnerEntityName", { length: 160 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type TicketPurchase = typeof ticketPurchases.$inferSelect;

export const ticketPurchaseLines = mysqlTable("ticket_purchase_lines", {
  id: int("id").autoincrement().primaryKey(),
  purchaseId: int("purchaseId").notNull(),
  ticketNumber: varchar("ticketNumber", { length: 40 }).notNull().unique(),
  // Legacy fixed enums, superseded by ticketTypeId/categoryId (PRD Round 7) —
  // kept nullable for historical rows (their basePrice/label are already
  // snapshotted and never re-derived from these), no longer written.
  ticketType: mysqlEnum("ticketType", ["waterpark", "companion"]),
  freeEntryCategory: mysqlEnum("freeEntryCategory", ["under_two", "person_of_determination", "senior"]),
  ticketTypeId: int("ticketTypeId"),
  categoryId: int("categoryId"),
  // Now holds a ticket_prices.id (the matrix cell), not a service_rates.id.
  rateId: int("rateId"),
  label: varchar("label", { length: 128 }).notNull(),
  basePrice: decimal("basePrice", { precision: 12, scale: 3 }).notNull(),
  discountPercentage: decimal("discountPercentage", { precision: 5, scale: 2 }).default("0").notNull(),
  discountAmount: decimal("discountAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  vatAmount: decimal("vatAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  feeAmount: decimal("feeAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type TicketPurchaseLine = typeof ticketPurchaseLines.$inferSelect;

export const ticketPurchaseFees = mysqlTable("ticket_purchase_fees", {
  id: int("id").autoincrement().primaryKey(),
  purchaseId: int("purchaseId").notNull(),
  feeId: int("feeId"),
  label: varchar("label", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }),
  calculationType: mysqlEnum("calculationType", ["fixed", "percentage"]).notNull(),
  applicationBasis: mysqlEnum("applicationBasis", ["per_ticket", "per_transaction"]).notNull(),
  value: decimal("value", { precision: 12, scale: 4 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type TicketPurchaseFee = typeof ticketPurchaseFees.$inferSelect;

export const ticketFeeDefinitions = mysqlTable("ticket_fee_definitions", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  calculationType: mysqlEnum("calculationType", ["fixed", "percentage"]).default("fixed").notNull(),
  value: decimal("value", { precision: 12, scale: 4 }).notNull(),
  applicationBasis: mysqlEnum("applicationBasis", ["per_ticket", "per_transaction"]).default("per_transaction").notNull(),
  appliesGlobally: boolean("appliesGlobally").default(false).notNull(),
  displayOrder: int("displayOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TicketFeeDefinition = typeof ticketFeeDefinitions.$inferSelect;

// PRD Round 10, Section 4: `rateId` alone can't tell a ticket type from a
// facility type apart (both are autoincrement PKs starting at 1, so id=3
// could mean either) now that a fee item can be assigned to either kind of
// price — `rateType` disambiguates which table `rateId` points into.
export const serviceRateFees = mysqlTable("service_rate_fees", {
  id: int("id").autoincrement().primaryKey(),
  rateType: mysqlEnum("rateType", ["ticket_type", "facility_type"]).default("ticket_type").notNull(),
  rateId: int("rateId").notNull(),
  feeId: int("feeId").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  rateFeeUnique: unique("service_rate_fee_unique").on(table.rateType, table.rateId, table.feeId),
}));

export const salesTransactions = mysqlTable("sales_transactions", {
  id: int("id").autoincrement().primaryKey(),
  ticketNumber: varchar("ticketNumber", { length: 40 }).notNull().unique(),
  publicToken: varchar("publicToken", { length: 96 }).notNull().unique(),
  status: mysqlEnum("status", ["paid", "voided", "checked_in", "expired"]).default("paid").notNull(),
  ticketYear: int("ticketYear").notNull(),
  sequenceNumber: int("sequenceNumber").notNull(),
  customerId: int("customerId").notNull(),
  rateId: int("rateId"),
  visitDate: date("visitDate").notNull(),
  department: mysqlEnum("department", ["aqua_park", "rooms", "fnb", "general"]).default("aqua_park").notNull(),
  quantity: int("quantity").default(1).notNull(),
  unitPrice: decimal("unitPrice", { precision: 12, scale: 2 }).notNull(),
  baseSubtotal: decimal("baseSubtotal", { precision: 12, scale: 2 }).default("0").notNull(),
  feeTotal: decimal("feeTotal", { precision: 12, scale: 2 }).default("0").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 2 }).notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank", "mixed"]).default("cash").notNull(),
  notes: text("notes"),
  issuedBy: int("issuedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  ticketYearSequenceUnique: unique("sales_ticket_year_sequence").on(table.ticketYear, table.sequenceNumber),
}));
export type SalesTransaction = typeof salesTransactions.$inferSelect;

export const salesTransactionLines = mysqlTable("sales_transaction_lines", {
  id: int("id").autoincrement().primaryKey(),
  transactionId: int("transactionId").notNull(),
  lineType: mysqlEnum("lineType", ["base", "fee"]).notNull(),
  label: varchar("label", { length: 128 }).notNull(),
  code: varchar("code", { length: 48 }),
  quantity: int("quantity").default(1).notNull(),
  unitAmount: decimal("unitAmount", { precision: 12, scale: 4 }).notNull(),
  lineAmount: decimal("lineAmount", { precision: 12, scale: 2 }).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type SalesTransactionLine = typeof salesTransactionLines.$inferSelect;

export const ticketCheckIns = mysqlTable("ticket_check_ins", {
  id: int("id").autoincrement().primaryKey(),
  ticketId: int("ticketId"),
  scannedBy: int("scannedBy"),
  scannedAt: timestamp("scannedAt").defaultNow().notNull(),
  result: mysqlEnum("result", ["allowed", "denied"]).notNull(),
  denialReason: varchar("denialReason", { length: 160 }),
  scannedValue: varchar("scannedValue", { length: 512 }).notNull(),
  requestKey: varchar("requestKey", { length: 96 }).notNull().unique(),
});
export type TicketCheckIn = typeof ticketCheckIns.$inferSelect;

export const whatsappMessages = mysqlTable("whatsapp_messages", {
  id: int("id").autoincrement().primaryKey(),
  ticketId: int("ticketId").notNull(),
  customerPhone: varchar("customerPhone", { length: 32 }).notNull(),
  provider: varchar("provider", { length: 48 }).notNull(),
  providerMessageId: varchar("providerMessageId", { length: 160 }),
  templateName: varchar("templateName", { length: 128 }).notNull(),
  status: mysqlEnum("status", ["queued", "sent", "delivered", "read", "failed"]).default("queued").notNull(),
  attempts: int("attempts").default(0).notNull(),
  errorMessage: text("errorMessage"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type WhatsappMessage = typeof whatsappMessages.$inferSelect;

export const whatsappWebhookEvents = mysqlTable("whatsapp_webhook_events", {
  id: int("id").autoincrement().primaryKey(),
  eventKey: varchar("eventKey", { length: 160 }).notNull().unique(),
  payload: text("payload").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type WhatsappWebhookEvent = typeof whatsappWebhookEvents.$inferSelect;

// ─── Housekeeping ─────────────────────────────────────────────────────────────
export const housekeepingTasks = mysqlTable("housekeeping_tasks", {
  id: int("id").autoincrement().primaryKey(),
  unitId: int("unitId").notNull(),
  assignedTo: int("assignedTo"),
  taskType: mysqlEnum("taskType", ["turnover", "daily", "deep_clean", "inspection"]).default("turnover").notNull(),
  status: mysqlEnum("status", ["pending", "in_progress", "done"]).default("pending").notNull(),
  roomStatus: mysqlEnum("roomStatus", ["clean", "dirty", "inspected", "out_of_order"]).default("dirty").notNull(),
  notes: text("notes"),
  scheduledFor: date("scheduledFor"),
  completedAt: timestamp("completedAt"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type HousekeepingTask = typeof housekeepingTasks.$inferSelect;

// ─── Maintenance ──────────────────────────────────────────────────────────────
export const maintenanceRequests = mysqlTable("maintenance_requests", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 256 }).notNull(),
  description: text("description"),
  location: varchar("location", { length: 128 }),
  unitId: int("unitId"),
  priority: mysqlEnum("priority", ["low", "medium", "high", "urgent"]).default("medium").notNull(),
  status: mysqlEnum("status", ["open", "assigned", "in_progress", "resolved", "closed"]).default("open").notNull(),
  assignedTo: int("assignedTo"),
  reportedBy: int("reportedBy"),
  resolvedAt: timestamp("resolvedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type MaintenanceRequest = typeof maintenanceRequests.$inferSelect;

// ─── Inventory ────────────────────────────────────────────────────────────────
export const inventoryItems = mysqlTable("inventory_items", {
  id: int("id").autoincrement().primaryKey(),
  sku: varchar("sku", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 128 }).notNull(),
  category: mysqlEnum("category", ["fnb", "housekeeping", "aqua_park", "maintenance", "general"]).default("general").notNull(),
  quantityOnHand: decimal("quantityOnHand", { precision: 10, scale: 2 }).default("0").notNull(),
  lowStockThreshold: decimal("lowStockThreshold", { precision: 10, scale: 2 }).default("10").notNull(),
  unit: varchar("unit", { length: 32 }).default("unit").notNull(),
  supplier: varchar("supplier", { length: 128 }),
  lastRestockedAt: timestamp("lastRestockedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type InventoryItem = typeof inventoryItems.$inferSelect;

// ─── Staff ────────────────────────────────────────────────────────────────────
export const staffProfiles = mysqlTable("staff_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").unique(),
  fullName: varchar("fullName", { length: 128 }).notNull(),
  position: varchar("position", { length: 128 }),
  department: mysqlEnum("department", ["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management"]).default("front_office").notNull(),
  phone: varchar("phone", { length: 32 }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type StaffProfile = typeof staffProfiles.$inferSelect;

export const staffShifts = mysqlTable("staff_shifts", {
  id: int("id").autoincrement().primaryKey(),
  staffId: int("staffId").notNull(),
  department: varchar("department", { length: 64 }),
  startTime: timestamp("startTime").notNull(),
  endTime: timestamp("endTime").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const staffAttendance = mysqlTable("staff_attendance", {
  id: int("id").autoincrement().primaryKey(),
  staffId: int("staffId").notNull(),
  workDate: date("workDate").notNull(),
  status: mysqlEnum("status", ["present", "late", "absent", "leave"]).default("present").notNull(),
  clockInAt: timestamp("clockInAt"),
  clockOutAt: timestamp("clockOutAt"),
  notes: text("notes"),
  recordedBy: int("recordedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const staffLeaveRequests = mysqlTable("staff_leave_requests", {
  id: int("id").autoincrement().primaryKey(),
  staffId: int("staffId").notNull(),
  leaveType: mysqlEnum("leaveType", ["annual", "sick", "unpaid", "other"]).default("annual").notNull(),
  startDate: date("startDate").notNull(),
  endDate: date("endDate").notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "cancelled"]).default("pending").notNull(),
  notes: text("notes"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── Daily Tasks ──────────────────────────────────────────────────────────────
export const dailyTasks = mysqlTable("daily_tasks", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 256 }).notNull(),
  description: text("description"),
  assignedTo: int("assignedTo"),
  department: varchar("department", { length: 64 }),
  priority: mysqlEnum("priority", ["low", "medium", "high"]).default("medium").notNull(),
  status: mysqlEnum("status", ["pending", "in_progress", "done"]).default("pending").notNull(),
  dueDate: date("dueDate"),
  completedAt: timestamp("completedAt"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── Finance / Revenue ────────────────────────────────────────────────────────
export const financeEntries = mysqlTable("finance_entries", {
  id: int("id").autoincrement().primaryKey(),
  date: date("date").notNull(),
  stream: mysqlEnum("stream", ["rooms", "aqua_park", "fnb", "extras"]).notNull(),
  type: mysqlEnum("type", ["revenue", "expense"]).default("revenue").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  description: varchar("description", { length: 256 }),
  referenceId: int("referenceId"),
  referenceType: varchar("referenceType", { length: 64 }),
  sourceFile: varchar("sourceFile", { length: 512 }),
  // PRD Round 18, Section 8: VAT split of a revenue entry. amount stays the
  // gross; netAmount + vatAmount = amount. NULL = not split (amount is used).
  vatAmount: decimal("vatAmount", { precision: 12, scale: 3 }),
  netAmount: decimal("netAmount", { precision: 12, scale: 3 }),
  vatSource: varchar("vatSource", { length: 16 }),
  vatAppliedAt: timestamp("vatAppliedAt"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type FinanceEntry = typeof financeEntries.$inferSelect;

// ─── Daily Settlement / Cash Control ──────────────────────────────────────────
export const dailySettlements = mysqlTable("daily_settlements", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  department: mysqlEnum("department", ["aqua_park", "rooms", "fnb", "events", "general"]).default("general").notNull(),
  expectedAmount: decimal("expectedAmount", { precision: 12, scale: 2 }).default("0").notNull(),
  cashAmount: decimal("cashAmount", { precision: 12, scale: 2 }).default("0").notNull(),
  bankAmount: decimal("bankAmount", { precision: 12, scale: 2 }).default("0").notNull(),
  cardAmount: decimal("cardAmount", { precision: 12, scale: 2 }).default("0").notNull(),
  bankCharges: decimal("bankCharges", { precision: 12, scale: 2 }).default("0").notNull(),
  status: mysqlEnum("status", ["draft", "submitted", "approved", "variance"]).default("draft").notNull(),
  notes: text("notes"),
  submittedBy: int("submittedBy"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  businessDepartmentUnique: unique("daily_settlement_business_department").on(table.businessDate, table.department),
}));
export type DailySettlement = typeof dailySettlements.$inferSelect;

// ─── Expense / Petty Cash ─────────────────────────────────────────────────────
export const pettyCashRequests = mysqlTable("petty_cash_requests", {
  id: int("id").autoincrement().primaryKey(),
  requestDate: date("requestDate").notNull(),
  department: mysqlEnum("department", ["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management", "general"]).default("general").notNull(),
  category: mysqlEnum("category", ["petty_cash", "expense", "reimbursement"]).default("expense").notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  payee: varchar("payee", { length: 128 }).notNull(),
  purpose: varchar("purpose", { length: 256 }).notNull(),
  sourceReference: varchar("sourceReference", { length: 96 }),
  status: mysqlEnum("status", ["pending", "approved", "paid", "rejected"]).default("pending").notNull(),
  requestedBy: int("requestedBy").notNull(),
  approvedBy: int("approvedBy"),
  approvedAt: timestamp("approvedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PettyCashRequest = typeof pettyCashRequests.$inferSelect;

// ─── Expense Category and Expense Ledger ───────────────────────────────────────
export const expenseCategories = mysqlTable("expense_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  // PRD Round 16, item 2: NULL = a main category; otherwise the id of its
  // (top-level) parent. One level deep only.
  parentId: int("parentId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ExpenseCategory = typeof expenseCategories.$inferSelect;

// PRD Section 2: Partner/Entity Discounts. Selecting one on a purchase or
// facility booking replaces the automatic group-size discount tier with the
// entity's own agreed rate for that specific item (a negotiated rate, not a
// compounding promo) — see partnerDiscountRules below (PRD Round 4, Section 5:
// one entity can have a different percentage per ticket type or facility).
export const partnerEntities = mysqlTable("partner_entities", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PartnerEntity = typeof partnerEntities.$inferSelect;

// One row per (item, validity window) a partner entity gets a negotiated
// rate on. "Applies To" scopes "Specific Item" to either a ticket type
// (waterpark/companion) or a Facility Type — never both on the same rule.
// Resolution (see resolvePartnerDiscountRule in platform.ts) matches on the
// item plus whether TODAY's date (not the visit/booking date) falls inside
// [validFrom, validUntil]; no match for an item means no discount for it.
export const partnerDiscountRules = mysqlTable("partner_discount_rules", {
  id: int("id").autoincrement().primaryKey(),
  partnerEntityId: int("partnerEntityId").notNull(),
  appliesTo: mysqlEnum("appliesTo", ["ticket_type", "facility"]).notNull(),
  // Legacy fixed enum, superseded by ticketTypeId (PRD Round 7) — kept
  // nullable for historical rows, no longer written.
  ticketType: mysqlEnum("ticketType", ["waterpark", "companion"]),
  ticketTypeId: int("ticketTypeId"),
  facilityTypeId: int("facilityTypeId"),
  facilityTypeName: varchar("facilityTypeName", { length: 160 }),
  discountPercentage: decimal("discountPercentage", { precision: 5, scale: 2 }).notNull(),
  validFrom: date("validFrom").notNull(),
  validUntil: date("validUntil").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PartnerDiscountRule = typeof partnerDiscountRules.$inferSelect;

// PRD Round 5: any number of attachments per expense/revenue/asset entry,
// available on both create and edit. The single legacy attachmentPath/
// attachmentOriginalName columns on those three tables stay untouched (and
// keep showing) for entries created before this table existed; new uploads
// — for old and new entries alike — go here instead.
export const attachments = mysqlTable("attachments", {
  id: int("id").autoincrement().primaryKey(),
  entryType: mysqlEnum("entryType", ["expense", "revenue", "asset"]).notNull(),
  entryId: int("entryId").notNull(),
  path: varchar("path", { length: 512 }).notNull(),
  originalName: varchar("originalName", { length: 256 }).notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Attachment = typeof attachments.$inferSelect;

export const expenseRecords = mysqlTable("expense_records", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId"),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 16, item 4: `amount` stays the Total. paidAmount NULL is
  // treated as fully paid (= amount); balanceAmount = amount - paid.
  paidAmount: decimal("paidAmount", { precision: 12, scale: 3 }),
  balanceAmount: decimal("balanceAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  // PRD Round 17, item 5.1: which ledger the paid amount moved through.
  paymentAccount: mysqlEnum("paymentAccount", ["cash", "bank"]).default("cash").notNull(),
  // PRD Round 18, items 5.3 / 4.6.1: the method actually used (NULL = paymentAccount).
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank"]),
  payee: varchar("payee", { length: 128 }),
  description: varchar("description", { length: 256 }).notNull(),
  receiptNumber: varchar("receiptNumber", { length: 64 }),
  attachmentPath: varchar("attachmentPath", { length: 512 }),
  attachmentOriginalName: varchar("attachmentOriginalName", { length: 256 }),
  department: mysqlEnum("department", ["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management", "general"]).default("general").notNull(),
  financeEntryId: int("financeEntryId"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ExpenseRecord = typeof expenseRecords.$inferSelect;

// ─── Revenue Category and Manual Revenue Ledger ────────────────────────────────
// Ticket sales post to finance_entries automatically; this is for the other
// income sources (equipment rental, events hall, etc.) that don't come
// through the ticketing flow, mirroring the expense category/ledger shape.
export const revenueCategories = mysqlTable("revenue_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  // PRD Round 16, item 2: NULL = a main category; otherwise the id of its
  // (top-level) parent. One level deep only.
  parentId: int("parentId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RevenueCategory = typeof revenueCategories.$inferSelect;

export const revenueRecords = mysqlTable("revenue_records", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId"),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 16, item 4: `amount` stays the Total. paidAmount NULL is
  // treated as fully paid (= amount); balanceAmount = amount - paid.
  paidAmount: decimal("paidAmount", { precision: 12, scale: 3 }),
  balanceAmount: decimal("balanceAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  // PRD Round 17, item 5.1: which ledger the paid amount moved through.
  paymentAccount: mysqlEnum("paymentAccount", ["cash", "bank"]).default("cash").notNull(),
  // PRD Round 18, items 5.3 / 4.6.1: the method actually used (NULL = paymentAccount).
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank"]),
  source: varchar("source", { length: 128 }),
  description: varchar("description", { length: 256 }).notNull(),
  receiptNumber: varchar("receiptNumber", { length: 64 }),
  attachmentPath: varchar("attachmentPath", { length: 512 }),
  attachmentOriginalName: varchar("attachmentOriginalName", { length: 256 }),
  financeEntryId: int("financeEntryId"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RevenueRecord = typeof revenueRecords.$inferSelect;

// PRD Section 2: Events Hall Booking (Facility & Add-on System) — deliberately
// not a full booking/calendar system. Each Facility Type and Add-on Service
// is linked to a Revenue category so confirming a booking posts real revenue
// entries automatically, the same way ticket sales already do, without a
// separate financial subsystem.
export const facilityTypes = mysqlTable("facility_types", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  pricingMethod: mysqlEnum("pricingMethod", ["hourly", "daily", "fixed"]).notNull(),
  rate: decimal("rate", { precision: 12, scale: 3 }).notNull(),
  revenueCategoryId: int("revenueCategoryId").notNull(),
  // PRD Round 17, item 5.3: optional main/sub facility category.
  facilityCategoryId: int("facilityCategoryId"),
  // PRD Round 10: same direct VAT field as ticket types — facility bookings
  // had no VAT concept at all before this round, so this is a genuinely new
  // charge, not a relocated one; defaulting on/5% matches what tickets
  // already charge so nothing looks inconsistent between the two receipts.
  applyVat: boolean("applyVat").default(true).notNull(),
  vatPercent: decimal("vatPercent", { precision: 5, scale: 2 }).default("5.00").notNull(),
  // PRD Round 15, Section 6: this replaces the earlier single global
  // auto-cancellation window (facility_booking_settings) — each facility now
  // carries its own toggle and its own free/open number of hours, set by the
  // Admin here rather than shared across every facility.
  autoCancelEnabled: boolean("autoCancelEnabled").default(false).notNull(),
  autoCancelHours: int("autoCancelHours").default(24).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type FacilityType = typeof facilityTypes.$inferSelect;

export const addonServices = mysqlTable("addon_services", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  pricingMethod: mysqlEnum("pricingMethod", ["per_person", "fixed", "hourly"]).notNull(),
  rate: decimal("rate", { precision: 12, scale: 3 }).notNull(),
  revenueCategoryId: int("revenueCategoryId").notNull(),
  // PRD Round 13 (client feedback): same direct VAT field as ticket types
  // and facility types — add-ons had no VAT concept at all before this
  // round, so a facility booking's VAT line silently excluded them.
  // Defaulting on/5% matches what the other two already charge.
  applyVat: boolean("applyVat").default(true).notNull(),
  vatPercent: decimal("vatPercent", { precision: 5, scale: 2 }).default("5.00").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type AddonService = typeof addonServices.$inferSelect;

export const facilityBookings = mysqlTable("facility_bookings", {
  id: int("id").autoincrement().primaryKey(),
  facilityTypeId: int("facilityTypeId").notNull(),
  facilityTypeName: varchar("facilityTypeName", { length: 160 }).notNull(),
  bookingDate: date("bookingDate").notNull(),
  // PRD Round 14 follow-up (visual availability): an "hourly" facility's
  // quantity was only ever a duration (e.g. "2 hours") with no record of
  // WHEN in the day it started, so no timeline of actually-booked time
  // ranges could be shown. Null for daily/fixed facilities.
  startTime: varchar("startTime", { length: 5 }),
  quantity: decimal("quantity", { precision: 10, scale: 2 }).notNull(),
  facilityAmount: decimal("facilityAmount", { precision: 12, scale: 3 }).notNull(),
  addonsAmount: decimal("addonsAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  // PRD Round 10: VAT on the facility line's own rate, using its facility
  // type's VAT setting at the time of booking — snapshotted the same way
  // discountPercentage already is, so a later edit to the facility type's
  // VAT rate never reshapes an already-confirmed booking.
  // PRD Round 13: now the facility line's VAT plus every add-on line's own
  // VAT combined — add-ons never had a VAT rate to apply before this round.
  // The partner discount still excludes add-ons; only VAT was extended.
  vatAmount: decimal("vatAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  // PRD Round 10, Section 4: a Fee Item can now be assigned to a facility
  // type — this is the aggregate charge from every fee that applied, on
  // the facility line only (never add-ons). Kept as one snapshot total
  // rather than itemized per fee (unlike ticket_purchase_fees for tickets)
  // — a deliberately smaller lift for this round; the printed receipt
  // shows one "Fees" line rather than a per-fee breakdown.
  feeAmount: decimal("feeAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 4, Section 9.3: linked to the Customer Directory the same way
  // ticket_purchases links to guests — customerName stays as a display
  // snapshot (also covers the pre-Section-9 walk-in-name-only bookings still
  // in history) so the list/receipt never need a join just to show a name.
  customerId: int("customerId"),
  customerName: varchar("customerName", { length: 160 }),
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank", "mixed"]).default("cash").notNull(),
  notes: text("notes"),
  // PRD Round 4, Section 5: partner discount applies to the facility line
  // only (never the add-ons) — snapshotted the same way ticket_purchases
  // snapshots its partner entity, so a later rule/entity edit never
  // reshapes an already-confirmed booking's receipt or revenue history.
  partnerEntityId: int("partnerEntityId"),
  partnerEntityName: varchar("partnerEntityName", { length: 160 }),
  discountPercentage: decimal("discountPercentage", { precision: 5, scale: 2 }),
  // PRD Round 4, Section 9.4: cancelling a booking must reverse its revenue —
  // the booking row itself is never deleted (kept for record-keeping), only
  // its linked finance_entries/revenue_records rows are removed.
  // PRD Round 14, Section 5: "confirmed" now only means paid — a brand new
  // booking starts as "booking" (awaiting payment, no revenue posted at
  // all yet) and only becomes "confirmed" once Add Payment actually runs.
  // Default stays "confirmed" for any pre-existing insert path that never
  // sets status explicitly; every write from this round always sets it.
  status: mysqlEnum("status", ["booking", "confirmed", "cancelled"]).default("confirmed").notNull(),
  cancelledAt: timestamp("cancelledAt"),
  cancelledBy: int("cancelledBy"),
  cancelReason: text("cancelReason"),
  // Distinguishes a staff-initiated cancel from the auto-cancellation sweep
  // (Stage 3) — the client explicitly wants "Cancelled automatically
  // (unpaid)" shown differently from "Cancelled manually by [staff name]".
  cancelKind: mysqlEnum("cancelKind", ["manual", "auto"]),
  // Stage 2 (Add Payment): when and who actually recorded the payment —
  // separate from createdBy/createdAt, which is when the booking (Stage 1)
  // was first made, possibly well before payment.
  paidAt: timestamp("paidAt"),
  paidBy: int("paidBy"),
  // PRD Round 14, Section 6: same mixed-payment breakdown as ticket_purchases
  // — set on whichever event actually moved the money (Add Payment for a
  // facility booking, since createFacilityBooking itself never posts
  // revenue any more).
  cashAmount: decimal("cashAmount", { precision: 12, scale: 3 }),
  cardAmount: decimal("cardAmount", { precision: 12, scale: 3 }),
  bankAmount: decimal("bankAmount", { precision: 12, scale: 3 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type FacilityBooking = typeof facilityBookings.$inferSelect;

// PRD Round 14, Section 5, Stage 3: one global on/off toggle plus the
// auto-cancellation window (24/48/72h), Admin-configurable from Commercial
// Settings rather than hardcoded — a singleton row, same pattern as
// ticket_number_sequences.
export const facilityBookingSettings = mysqlTable("facility_booking_settings", {
  id: int("id").primaryKey().default(1),
  autoCancelEnabled: boolean("autoCancelEnabled").default(false).notNull(),
  autoCancelHours: int("autoCancelHours").default(24).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type FacilityBookingSettings = typeof facilityBookingSettings.$inferSelect;

// PRD Round 15 ("Reset All Data" feature): a singleton row, same pattern as
// facility_booking_settings above — resetAllDataToolEnabled is the "disable
// after one-time use, but keep the code" switch the client explicitly asked
// for (rather than deleting the feature), and lastResetAt/lastResetBy are a
// minimal audit trail for a genuinely irreversible action.
export const systemSettings = mysqlTable("system_settings", {
  id: int("id").primaryKey().default(1),
  resetAllDataToolEnabled: boolean("resetAllDataToolEnabled").default(true).notNull(),
  lastResetAt: timestamp("lastResetAt"),
  lastResetBy: int("lastResetBy"),
  // PRD Round 18, Section 8: VAT settings.
  vatRatePercent: decimal("vatRatePercent", { precision: 5, scale: 2 }).default("5.00").notNull(),
  vatPeriodStartMonth: int("vatPeriodStartMonth").default(1).notNull(),
  vatStartDate: date("vatStartDate").default("2026-10-08" as any).notNull(),
  vatSettledThrough: date("vatSettledThrough"),
  // Set when the VAT migration is applied (Section 8.4); NULL = revenue not split yet.
  vatActivatedAt: timestamp("vatActivatedAt"),
  vatActivatedBy: int("vatActivatedBy"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type SystemSettings = typeof systemSettings.$inferSelect;

// PRD Round 16, items 6/7/10: the Cash Flow balance is computed from
// existing records (revenue in, paid expenses/capital expenditure out); this
// only holds what the Admin enters by hand — an opening balance and manual
// add/deduct adjustments.
export const cashFlowAdjustments = mysqlTable("cash_flow_adjustments", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  type: mysqlEnum("type", ["opening", "add", "deduct"]).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 17, item 5.1: which ledger this opening balance/adjustment is for.
  account: mysqlEnum("account", ["cash", "bank"]).default("cash").notNull(),
  note: varchar("note", { length: 512 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type CashFlowAdjustment = typeof cashFlowAdjustments.$inferSelect;

// Round 16 follow-up: one row per payment made against an outstanding
// Balance — the settlement date is when the cash actually moved, which is
// the date Cash Flow counts that payment on.
export const financeSettlements = mysqlTable("finance_settlements", {
  id: int("id").autoincrement().primaryKey(),
  recordType: mysqlEnum("recordType", ["expense", "revenue", "asset"]).notNull(),
  recordId: int("recordId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  settlementDate: date("settlementDate").notNull(),
  // PRD Round 17, item 5.1: which ledger the paid amount moved through.
  paymentAccount: mysqlEnum("paymentAccount", ["cash", "bank"]).default("cash").notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type FinanceSettlement = typeof financeSettlements.$inferSelect;

export const facilityBookingAddons = mysqlTable("facility_booking_addons", {
  id: int("id").autoincrement().primaryKey(),
  bookingId: int("bookingId").notNull(),
  addonServiceId: int("addonServiceId").notNull(),
  addonServiceName: varchar("addonServiceName", { length: 160 }).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 2 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 13: snapshot of the VAT actually charged on this line at the
  // time it was attached, using the add-on's own applyVat/vatPercent —
  // mirrors how facility_bookings.vatAmount already snapshots the facility
  // line's VAT, so a later rate change never reshapes a confirmed booking.
  vatAmount: decimal("vatAmount", { precision: 12, scale: 3 }).default("0").notNull(),
});
export type FacilityBookingAddon = typeof facilityBookingAddons.$inferSelect;

// A manual +/- correction against one category's running total, or a
// transfer between two categories (recorded as a linked transfer_out /
// transfer_in pair so the log always nets to zero across the pair). Kept
// separate from expenseRecords (real, receipted expenses) so this stays a
// simple, exportable audit trail rather than another expense-entry path.
export const expenseAdjustments = mysqlTable("expense_adjustments", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId").notNull(),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  type: mysqlEnum("type", ["add", "deduct", "transfer_out", "transfer_in"]).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  relatedCategoryId: int("relatedCategoryId"),
  relatedCategoryName: varchar("relatedCategoryName", { length: 160 }),
  note: varchar("note", { length: 512 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type ExpenseAdjustment = typeof expenseAdjustments.$inferSelect;

// A manual +/- correction against one revenue category's running total, or a
// transfer between two revenue categories — the exact mirror of
// expenseAdjustments, kept as a separate table since expense and revenue
// categories are two independent pools that must never mix (a transfer
// between them would distort the P&L).
export const revenueAdjustments = mysqlTable("revenue_adjustments", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId").notNull(),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  type: mysqlEnum("type", ["add", "deduct", "transfer_out", "transfer_in"]).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  relatedCategoryId: int("relatedCategoryId"),
  relatedCategoryName: varchar("relatedCategoryName", { length: 160 }),
  note: varchar("note", { length: 512 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type RevenueAdjustment = typeof revenueAdjustments.$inferSelect;

// ─── Asset Category and Fixed-Asset Register ───────────────────────────────────
// Capital purchases (fixed assets, fixtures & furniture, waterpark
// infrastructure) tracked as their own ledger, mirroring the expense/revenue
// category shape — but deliberately NEVER posted to finance_entries, since a
// capital asset is not a period cost and must never move the
// Revenue-vs-Expense Net Result.
export const assetCategories = mysqlTable("asset_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  // PRD Round 16, item 2: NULL = a main category; otherwise the id of its
  // (top-level) parent. One level deep only.
  parentId: int("parentId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type AssetCategory = typeof assetCategories.$inferSelect;

// PRD Round 4, Section 6: "Asset ID / Tag" is derived from `id` at read time
// (e.g. AST-000001) rather than stored — it's already unique and sequential,
// so a second generated identifier would just be redundant state to keep in
// sync. Depreciation, net book value, and warranty tracking are deliberately
// out of scope — usefulLifeYears is a plain reference number only.
export const assetRecords = mysqlTable("asset_records", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId"),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  // PRD Round 16, item 4: `amount` stays the Total. paidAmount NULL is
  // treated as fully paid (= amount); balanceAmount = amount - paid.
  paidAmount: decimal("paidAmount", { precision: 12, scale: 3 }),
  balanceAmount: decimal("balanceAmount", { precision: 12, scale: 3 }).default("0").notNull(),
  // PRD Round 17, item 5.1: which ledger the paid amount moved through.
  paymentAccount: mysqlEnum("paymentAccount", ["cash", "bank"]).default("cash").notNull(),
  // PRD Round 18, items 5.3 / 4.6.1: the method actually used (NULL = paymentAccount).
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "bank"]),
  vendor: varchar("vendor", { length: 128 }),
  description: varchar("description", { length: 256 }).notNull(),
  receiptNumber: varchar("receiptNumber", { length: 64 }),
  attachmentPath: varchar("attachmentPath", { length: 512 }),
  attachmentOriginalName: varchar("attachmentOriginalName", { length: 256 }),
  location: varchar("location", { length: 160 }),
  status: mysqlEnum("status", ["active", "under_maintenance", "disposed"]).default("active").notNull(),
  usefulLifeYears: int("usefulLifeYears"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type AssetRecord = typeof assetRecords.$inferSelect;

// A manual +/- correction against one asset category's running total, or a
// transfer between two asset categories — the exact mirror of
// expenseAdjustments/revenueAdjustments, kept as its own table so a transfer
// can never cross from an asset category into an expense or revenue category.
export const assetAdjustments = mysqlTable("asset_adjustments", {
  id: int("id").autoincrement().primaryKey(),
  businessDate: date("businessDate").notNull(),
  categoryId: int("categoryId").notNull(),
  categoryName: varchar("categoryName", { length: 160 }).notNull(),
  type: mysqlEnum("type", ["add", "deduct", "transfer_out", "transfer_in"]).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  relatedCategoryId: int("relatedCategoryId"),
  relatedCategoryName: varchar("relatedCategoryName", { length: 160 }),
  note: varchar("note", { length: 512 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type AssetAdjustment = typeof assetAdjustments.$inferSelect;

// ─── Petty Cash Custodian Funds ─────────────────────────────────────────────
// A manager hands a fixed cash float to one custodian (a dedicated
// `petty_cash`-role account that can only see its own fund). The custodian
// logs spending against it; each spend also posts a real expense record
// under the existing "Petty Cash" expense category, so it reduces the
// Revenue-vs-Expense Net Result like any other real expense. The custodian
// can never change fixedAmount — only manager/admin/super_admin can.
export const pettyCashFunds = mysqlTable("petty_cash_funds", {
  id: int("id").autoincrement().primaryKey(),
  custodianUserId: int("custodianUserId").notNull().unique(),
  fixedAmount: decimal("fixedAmount", { precision: 12, scale: 3 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PettyCashFund = typeof pettyCashFunds.$inferSelect;

export const pettyCashSpends = mysqlTable("petty_cash_spends", {
  id: int("id").autoincrement().primaryKey(),
  fundId: int("fundId").notNull(),
  businessDate: date("businessDate").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  description: varchar("description", { length: 256 }).notNull(),
  expenseRecordId: int("expenseRecordId"),
  attachmentPath: varchar("attachmentPath", { length: 512 }),
  attachmentOriginalName: varchar("attachmentOriginalName", { length: 256 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type PettyCashSpend = typeof pettyCashSpends.$inferSelect;

// PRD Round 5: a discrete log of every time the Admin tops up a custodian's
// fund — separate from pettyCashSpends (what the custodian spent) so both
// sides of the account (money in via allocations, money out via spends) are
// visible as their own histories. createPettyCashAllocation adds `amount`
// onto the fund's fixedAmount in the same transaction as this insert.
export const pettyCashAllocations = mysqlTable("petty_cash_allocations", {
  id: int("id").autoincrement().primaryKey(),
  fundId: int("fundId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  note: varchar("note", { length: 256 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  // PRD Round 20, item C2: no longer written since Round 21 (always NULL).
  // Kept because columns are never dropped; see paymentType below.
  sourceAccount: mysqlEnum("sourceAccount", ["cash", "bank"]),
  businessDate: date("businessDate"),
  // PRD Round 21, item 6: the top-up's payment type, Cash or Bank, and its
  // date (chosen by the Admin, today for the Accountant). Record only — no
  // account balance is kept for either. NULL on every older top-up.
  paymentType: mysqlEnum("paymentType", ["cash", "bank"]),
  topUpDate: date("topUpDate"),
});
export type PettyCashAllocation = typeof pettyCashAllocations.$inferSelect;

// PRD Round 20, item C2: counted Cash and Bank starting balances. No longer
// used since Round 21 (the client wants top-ups recorded as Cash or Bank only,
// with no account balances). Kept because tables are never dropped; the app
// neither reads nor writes it.
export const accountStartingBalances = mysqlTable("account_starting_balances", {
  id: int("id").autoincrement().primaryKey(),
  account: mysqlEnum("account", ["cash", "bank"]).notNull().unique(),
  businessDate: date("businessDate").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type AccountStartingBalance = typeof accountStartingBalances.$inferSelect;

// ─── Activity Log ─────────────────────────────────────────────────────────────
export const activityLog = mysqlTable("activity_log", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  action: varchar("action", { length: 128 }).notNull(),
  entityType: varchar("entityType", { length: 64 }),
  entityId: int("entityId"),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Workbook Imports ─────────────────────────────────────────────────────────
export const workbookImports = mysqlTable("workbook_imports", {
  id: int("id").autoincrement().primaryKey(),
  fileName: varchar("fileName", { length: 256 }).notNull(),
  fileKey: varchar("fileKey", { length: 512 }),
  rowsImported: int("rowsImported").default(0).notNull(),
  mapping: text("mapping"),
  importedBy: int("importedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// PRD Round 17, item 5.3: main/sub categories for Facility Types (one level
// deep, like the Round 16 expense/revenue/CapEx categories).
export const facilityCategories = mysqlTable("facility_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  parentId: int("parentId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type FacilityCategory = typeof facilityCategories.$inferSelect;

// PRD Round 17, item 5.4: client-submitted restore requests, reviewed and
// performed by NewMux — never an automatic restore.
export const dataRestoreRequests = mysqlTable("data_restore_requests", {
  id: int("id").autoincrement().primaryKey(),
  restorePoint: datetime("restorePoint").notNull(),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", ["pending", "in_progress", "completed", "rejected", "cancelled"]).default("pending").notNull(),
  requestedBy: int("requestedBy").notNull(),
  handledBy: int("handledBy"),
  handledNote: text("handledNote"),
  handledAt: timestamp("handledAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type DataRestoreRequest = typeof dataRestoreRequests.$inferSelect;

// PRD Round 18, items 4.4 / 4.6.4: append-only finance audit trail. No
// endpoint edits or deletes these rows; a deleted transaction's complete
// original record is kept in oldValues.
export const financeAuditLog = mysqlTable("finance_audit_log", {
  id: int("id").autoincrement().primaryKey(),
  action: varchar("action", { length: 40 }).notNull(),
  recordType: varchar("recordType", { length: 40 }).notNull(),
  recordId: int("recordId"),
  reference: varchar("reference", { length: 255 }),
  amount: decimal("amount", { precision: 12, scale: 3 }),
  oldValues: text("oldValues"),
  newValues: text("newValues"),
  reason: text("reason"),
  businessDate: date("businessDate"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type FinanceAuditLog = typeof financeAuditLog.$inferSelect;

// PRD Round 18, items 4.6.2 / 4.6.3 / 8.3: Cash <-> Bank transfers, balance
// adjustments and VAT payments — never revenue or expense.
export const accountMovements = mysqlTable("account_movements", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["transfer", "adjustment", "vat_payment"]).notNull(),
  businessDate: date("businessDate").notNull(),
  fromAccount: mysqlEnum("fromAccount", ["cash", "bank"]),
  toAccount: mysqlEnum("toAccount", ["cash", "bank"]),
  account: mysqlEnum("account", ["cash", "bank"]),
  direction: mysqlEnum("direction", ["increase", "decrease"]),
  category: varchar("category", { length: 40 }),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  reason: text("reason").notNull(),
  vatPeriodFrom: date("vatPeriodFrom"),
  vatPeriodTo: date("vatPeriodTo"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type AccountMovement = typeof accountMovements.$inferSelect;

// PRD Round 18, item 7.1: a security deposit held against a facility
// booking — a liability, not revenue.
export const facilityDeposits = mysqlTable("facility_deposits", {
  id: int("id").autoincrement().primaryKey(),
  bookingId: int("bookingId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "card"]).notNull(),
  businessDate: date("businessDate").notNull(),
  status: mysqlEnum("status", ["held", "returned", "returned_partial", "forfeited"]).default("held").notNull(),
  refundAmount: decimal("refundAmount", { precision: 12, scale: 3 }),
  deductionAmount: decimal("deductionAmount", { precision: 12, scale: 3 }),
  deductionReason: text("deductionReason"),
  refundMethod: mysqlEnum("refundMethod", ["cash", "card"]),
  settledDate: date("settledDate"),
  settledAt: timestamp("settledAt"),
  settledBy: int("settledBy"),
  deductionFinanceEntryId: int("deductionFinanceEntryId"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type FacilityDeposit = typeof facilityDeposits.$inferSelect;


import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  applyVatMigration, entryIncludesVat, getLastVatMigrationRun, getTaxAccount, getVatReport, listVatItemConfiguration, listVatPayments, listVatPeriods, planVatMigration,
  recordVatPayment, refreshEntryVat, refreshVatForReference, revenueCategoryCarriesVat, rollbackVatMigration, setVatSettledThrough, updateVatSettings,
} from "../vat";
import { listDeposits, recordDeposit, settleDeposit } from "../deposits";
import { verifyData } from "../dataVerification";
import {
  createAquaTicket, createDailyTask, createFinanceEntry, createGuest, createLocalUser, createPettyCashRequest, deleteFinanceEntry, deleteFinanceEntryByReference,
  createHousekeepingTask, createInventoryItem, createMaintenanceRequest,
  createLeaveRequest, createReservation, createShift, createStaffProfile, createUnit,
  createWorkbookImport, getActivityLog, getAquaAttendance, getAquaCapacity, getFinanceEntry,
  getOccupancyStats, getRevenueSummary, getUserByUsername, getUserById, deleteLocalUser, linkStaffToUser,
  isValidDateRange, listAquaTickets, listAttendance, listDailyTasks, listFinanceEntries, listGuests,
  listHousekeepingTasks, listInventory, listMaintenanceRequests,
  listDailySettlements, listLeaveRequests, listPettyCashRequests, listReservations, listShifts, listStaff, listUnits, listUsers,
  hasReservationOverlap, isQaReservationRecord, listWorkbookImports, logActivity, recordAttendance, recordEntry, reviewDailySettlement, reviewLeaveRequest, reviewPettyCashRequest, saveDailySettlement, setAquaCapacity,
  updateDailyTask, updateFinanceEntry, updateHousekeepingTask, updateInventoryItem,
  revokeAllUserSessions, updateLocalUser, updateMaintenanceRequest, updateReservationStatus, updateUnitStatus,
  updateUserRole,
} from "../db";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { hashPassword } from "../auth";
import { canIssueAquaTickets, remainingAquaCapacity } from "../operationRules";
import {
  createExpenseCategory, createExpenseRecord, createSalesTransaction, createTicketFee, deleteExpenseCategory,
  deleteExpenseRecord, deleteTicketFee, getExpenseCategory, getExpenseRecord, getOperationalFinancialSummary, getSalesTransactionByToken,
  getServiceRate, listApplicableFees, listExpenseCategories, listExpenseRecords, listFeeAssignments, listRecentTicketScans,
  listSalesTransactionLines, listSalesTransactions, listTicketFees, recordTicketScan, replaceFeeAssignments,
  searchCustomers, getCustomerByPhone, upsertGuestByPhone, updateGuest, deleteGuest, updateExpenseCategory, updateExpenseRecord, updateTicketFee,
  createPrdTicketPurchase, listTicketDiscountTiers, getTicketDiscountTier, createTicketDiscountTier, updateTicketDiscountTier, deleteTicketDiscountTier, findOverlappingActiveTier,
  listTicketTypes, getTicketType, getTicketTypeByCode, createTicketType, updateTicketType, deleteTicketType, listVisitorCategories, createVisitorCategory, updateVisitorCategory, listTicketPrices, upsertTicketPrice,
  summariseTicketRevenueByType, summariseFacilityRevenueByType, listRevenueCategoryOptionsForRecording, describeSettingDependents,
  getSystemSettings, setResetAllDataToolEnabled, resetAllOperationalData,
  listPayables, recordSettlement, listSettlementsFor, businessToday, getSettledTotal, listCashFlowAdjustments, createCashFlowAdjustment, deleteCashFlowAdjustment, getCashFlowStatus, listRevenueLedger, deleteFinanceSettlementsFor, assertValidCategoryParent, listFacilityCategories, createFacilityCategory, updateFacilityCategory, deleteFacilityCategory, getFacilityCategoryReport, getCategoryReport,
  listPartnerEntities, getPartnerEntity, createPartnerEntity, updatePartnerEntity, deletePartnerEntity,
  listPartnerDiscountRules, createPartnerDiscountRule, updatePartnerDiscountRule, deletePartnerDiscountRule, resolveActivePartnerDiscountRule,
  listFacilityTypes, getFacilityType, createFacilityType, updateFacilityType, deleteFacilityType,
  listAddonServices, getAddonService, createAddonService, updateAddonService, deleteAddonService,
  findOrCreateRevenueCategoryForFacility, createFacilityBooking, listFacilityBookings, listFacilityBookingAddons, getFacilityBooking, addFacilityBookingAddons, updateFacilityBookingDetails, cancelFacilityBooking, deleteFacilityBooking,
  addFacilityBookingPayment, autoCancelOverdueFacilityBookings, findFacilityBookingConflict, findFacilityOverlap, listFacilityBookingsForFacility, getUserDisplayName, fillMissingGuestPhone, getRevenueByPaymentMethod, deleteVisitorCategory,
  listPrdTicketPurchases, listPrdTicketLines, getCustomerById, refundPrdTicketPurchase, deletePrdTicketPurchase, getPrdTicketPurchase,
  listExpenseAdjustments, createExpenseAdjustment, createExpenseTransfer, getExpenseCategoryBalances,
  listRevenueCategories, createRevenueCategory, updateRevenueCategory, deleteRevenueCategory, getRevenueCategory,
  listRevenueRecords, createRevenueRecord, getRevenueRecord, updateRevenueRecord, deleteRevenueRecord,
  listRevenueAdjustments, createRevenueAdjustment, createRevenueTransfer, getRevenueCategoryBalances,
  listAssetCategories, createAssetCategory, updateAssetCategory, deleteAssetCategory, getAssetCategory,
  listAssetRecords, createAssetRecord, getAssetRecord, updateAssetRecord, deleteAssetRecord,
  listAssetAdjustments, createAssetAdjustment, createAssetTransfer, getAssetCategoryBalances,
  getExpenseCategoryByCode, createPettyCashFund, ensurePettyCashFundForCustodian, getPettyCashFund, getPettyCashFundByCustodian, updatePettyCashFundAmount,
  listPettyCashFundsWithBalances, listPettyCashSpends, createPettyCashSpendWithExpense, getPettyCashSpend, deletePettyCashSpendWithExpense, getPettyCashFundBalance,
  updatePettyCashSpendWithExpense, adjustPettyCashFundBalance, setPettyCashFundActive,
  createPettyCashAllocation, listPettyCashAllocations, getAccountStartingBalances, setAccountStartingBalances,
  listAttachmentsForEntry, listAttachmentsForEntries, createAttachment, getAttachment, deleteAttachment,
} from "../ticketingDb";
import { applyFacilityDiscount, calculateFacilityFees, calculateFacilityLineAmount, calculateFacilityVat, calculatePrdPurchasePricing, calculateTicketPricing, extractTicketToken, isPositiveMoney, MAX_TICKETS_PER_PURCHASE, minorToMoney, moneyToMinor, percentageToBasisPoints } from "../ticketingRules";
import { normalizeRateCode } from "../rateCatalogRules";
import { bookingRange, hasPhoneNumber, NAME_AND_PHONE_REQUIRED_MESSAGE, overlapMessage } from "../facilityBookingRules";
import { topUpFundingActive } from "../pettyCashFunding";
import { assertNotInSettledPeriod, getVatSettings, SettledPeriodError, writeFinanceAudit, snapshotLedgerRecord, findPettyCashSpendForExpense, changePaymentMethod, createAccountTransfer, createAccountAdjustment, listAccountMovements, listFinanceAudit, getAccountBalancesAsAt, ADJUSTMENT_CATEGORIES } from "../financeControl";
import { createRestoreRequest, getRestoreRequest, isRestoreSupportUser, listRestoreRequests, updateRestoreRequest } from "../backup";
import { publicTicketUrl, requestOrigin } from "../ticketUrl";
import { deleteAttachmentFile, isAllowedAttachmentMimeType, saveExpenseAttachment } from "../attachments";

const managerProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!['manager', 'admin', 'super_admin'].includes(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Manager or admin required" });
  return next({ ctx });
});

const superAdminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "super_admin")
    throw new TRPCError({ code: "FORBIDDEN", message: "Super Admin required" });
  return next({ ctx });
});

// PRD Round 16, item 12: "Admin Operations" reaches everything including
// Commercial Settings, EXCEPT Audit Activity and the Danger Zone reset tool,
// which stay on superAdminProcedure above.
const CONFIG_ADMIN_ROLES = ["admin", "super_admin"];
const isConfigAdmin = (role: string) => CONFIG_ADMIN_ROLES.includes(role);
const configAdminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isConfigAdmin(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin Operations or Super Admin required" });
  return next({ ctx });
});

// PRD Round 16, item 12: Finance Control (record/list transactions) is for
// Staff/Accountant and above — never a Cashier, Guard, or Petty Cash custodian.
const FINANCE_ROLES = ["staff", "manager", "admin", "super_admin"];
const financeProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!FINANCE_ROLES.includes(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Finance access required" });
  return next({ ctx });
});

// PRD Round 20, item B7: the Accountant (role "staff") gets the Petty Cash
// screen and the admin's "Send a top-up" pop-up. Creating or editing a
// custodian's account, adjusting a balance and deleting a spend stay with
// the roles that had them before.
const PETTY_CASH_VIEW_ROLES = ["staff", "manager", "admin", "super_admin"];
const pettyCashViewProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!PETTY_CASH_VIEW_ROLES.includes(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Accountant, manager or admin required" });
  return next({ ctx });
});
const PETTY_CASH_TOP_UP_ROLES = ["staff", "admin", "super_admin"];
const pettyCashTopUpProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!PETTY_CASH_TOP_UP_ROLES.includes(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Accountant or admin required" });
  return next({ ctx });
});

// PRD Round 16, item 12: a Cashier works the Front Office but only ever
// sees and acts on their own transactions (ticket purchases they issued,
// facility bookings they created). Every other role is unaffected.
const isCashier = (role: string) => role === "cashier";
function assertOwnTransaction(user: { id: number; role: string }, ownerId: number | null | undefined) {
  if (isCashier(user.role) && ownerId !== user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Cashiers can only access their own transactions" });
}

// PRD Round 18, item 4.4: amend / delete in the General Ledger — the
// Finance roles (Staff / Accountant, Manager, Admin, Super Admin). The
// Cashier, Guard and Petty Cash custodian never get it.
const ledgerEditorProcedure = financeProcedure;
const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date");

// PRD Round 18, item 8.7: a change inside a settled VAT period must be
// confirmed explicitly; the client retries with confirmSettledPeriod: true.
async function guardSettledPeriod(dates: Array<unknown>, confirmed?: boolean) {
  for (const value of dates) {
    if (!value) continue;
    const date = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
    try { await assertNotInSettledPeriod(date, confirmed); }
    catch (error) {
      if (error instanceof SettledPeriodError) throw new TRPCError({ code: "PRECONDITION_FAILED", message: error.message });
      throw error;
    }
  }
}

async function auditLedgerAmend(kind: "expense" | "revenue" | "asset", before: any, after: any, reason: string | undefined, userId: number) {
  const fields = ["businessDate", "categoryId", "categoryName", "amount", "paidAmount", "balanceAmount", "description", "receiptNumber", "payee", "source", "vendor", "location", "status", "usefulLifeYears", "paymentAccount", "paymentMethod"];
  const pick = (row: any) => Object.fromEntries(fields.filter((field) => row && field in row).map((field) => [field, row[field] instanceof Date ? row[field].toISOString().slice(0, 10) : row[field]]));
  const oldValues = pick(before); const newValues = pick(after);
  const changed = Object.keys(newValues).filter((key) => String(oldValues[key] ?? "") !== String(newValues[key] ?? ""));
  if (!changed.length) return;
  await writeFinanceAudit({
    action: "amend", recordType: `${kind}_record`, recordId: before.id, reference: before.description, amount: after?.amount ?? before.amount,
    oldValues: Object.fromEntries(changed.map((key) => [key, oldValues[key]])), newValues: Object.fromEntries(changed.map((key) => [key, newValues[key]])),
    reason, businessDate: newValues.businessDate ?? oldValues.businessDate, userId,
  });
}

async function auditLedgerDelete(kind: "expense" | "revenue" | "asset", record: any, reason: string | undefined, userId: number) {
  const snapshot = await snapshotLedgerRecord(kind, record);
  await writeFinanceAudit({
    action: "delete", recordType: `${kind}_record`, recordId: record.id, reference: record.description, amount: record.amount,
    oldValues: snapshot, reason, businessDate: record.businessDate instanceof Date ? record.businessDate.toISOString().slice(0, 10) : String(record.businessDate).slice(0, 10), userId,
  });
}

const gateProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!["guard", "manager", "admin", "super_admin"].includes(ctx.user.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Gate access required" });
  }
  return next({ ctx });
});

export function recordFromJoin<T>(entry: T | { r?: T; t?: T; s?: T }) {
  const joined = entry as { r?: T; t?: T; s?: T };
  return joined.r ?? joined.t ?? joined.s ?? entry as T;
}

// PRD Round 17, item 5.1: Cash Account or Bank Account (card counts as
// Bank). Optional on input so older clients keep working; omitted = cash,
// the same default every pre-existing record was backfilled with.
const paymentAccountInput = z.enum(["cash", "bank"]).default("cash");

const prdLineInput = z.object({
  priceId: z.number().int().positive(),
});

// PRD Round 7, Section 1: a line just names the Category Pricing matrix cell
// it wants (Ticket Type x Visitor Category) — ticketTypeId/categoryId and
// the price itself are all resolved from that one id, so the client never
// needs to send them separately (and can't send a mismatched pair).
async function resolvePrdPricing(linesInput: Array<z.infer<typeof prdLineInput>>, partnerEntityId?: number | null) {
  const priceCatalog = await listTicketPrices();
  const priceById = new Map(priceCatalog.map((price) => [price.id, price]));
  const lines = linesInput.map((line) => {
    const price = priceById.get(line.priceId);
    if (!price || !price.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "One of the selected ticket prices is no longer active" });
    return {
      price: { id: price.id, name: `${price.ticketTypeName} — ${price.categoryName}`, code: `${price.ticketTypeCode}_${price.categoryCode}`, unitPrice: String(price.unitPrice) },
      ticketTypeId: price.ticketTypeId, categoryId: price.categoryId, countsTowardGroupDiscount: price.categoryCountsTowardGroupDiscount,
      // PRD Round 10, Section 1: VAT is this line's own ticket type's
      // setting now, not one hardcoded system-wide rate.
      vatPercent: price.ticketTypeApplyVat ? String(price.ticketTypeVatPercent) : "0",
      categoryName: price.categoryName, categoryMaxPerBooking: price.categoryMaxPerBooking,
    };
  });
  // PRD Round 8, Section 2: enforce each category's "Max per booking" limit
  // server-side too (the client clamps the input, but this is the actual
  // guard) — e.g. Companion's cap of 2 per family.
  const countByCategory = new Map<number, number>();
  for (const line of lines) countByCategory.set(line.categoryId, (countByCategory.get(line.categoryId) ?? 0) + 1);
  for (const line of lines) {
    const max = line.categoryMaxPerBooking;
    if (max !== null && max !== undefined && (countByCategory.get(line.categoryId) ?? 0) > max) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `${line.categoryName} is limited to ${max} per booking` });
    }
  }
  const tiers = await listTicketDiscountTiers();
  const feeMap = new Map<number, any>();
  for (const line of lines) for (const fee of await listApplicableFees("ticket_type", line.ticketTypeId)) feeMap.set(fee.id, { ...fee, value: String(fee.value) });
  const fees = Array.from(feeMap.values());
  let partnerEntity: { id: number; name: string } | null = null;
  let overrideDiscountByTicketType: Record<string, string> | undefined;
  if (partnerEntityId) {
    const entity = await getPartnerEntity(partnerEntityId);
    if (!entity || !entity.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected partner entity is no longer active" });
    partnerEntity = { id: entity.id, name: entity.name };
    overrideDiscountByTicketType = {};
    for (const ticketTypeId of Array.from(new Set(lines.map((line) => line.ticketTypeId)))) {
      const rule = await resolveActivePartnerDiscountRule(entity.id, "ticket_type", { ticketTypeId });
      if (rule) overrideDiscountByTicketType[String(ticketTypeId)] = String(rule.discountPercentage);
    }
  }
  const pricing = calculatePrdPurchasePricing({
    lines, discountTiers: tiers.map((tier) => ({ ...tier, percentage: String(tier.percentage), maxTickets: tier.maxTickets === null ? null : Number(tier.maxTickets) })), fees,
    overrideDiscountByTicketType,
  });
  return { lines, tiers, fees, pricing, partnerEntity, overrideDiscountByTicketType };
}

// PRD Round 20, item A1: the overlap check and the insert/update for one
// facility run one at a time, so two cashiers pressing "Confirm" for the
// same slot at the same moment cannot both pass the check. The app runs as
// a single Node process, so an in-process queue per facility is enough.
const facilityBookingQueues = new Map<number, Promise<unknown>>();
async function withFacilityLock<T>(facilityTypeId: number, task: () => Promise<T>): Promise<T> {
  const previous = facilityBookingQueues.get(facilityTypeId) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(task);
  facilityBookingQueues.set(facilityTypeId, run);
  try {
    return await run;
  } finally {
    if (facilityBookingQueues.get(facilityTypeId) === run) facilityBookingQueues.delete(facilityTypeId);
  }
}

// PRD Round 20, item A1: every booking type is checked (client answer,
// 13 Dec) — hourly by its time slot, daily by its whole days, fixed-price
// as the whole day.
async function assertNoFacilityOverlap(facilityTypeId: number, bookingDate: string, startTime: string | null | undefined, quantity: number, excludeBookingId?: number) {
  await autoCancelOverdueFacilityBookings();
  const overlap = await findFacilityOverlap(facilityTypeId, bookingDate, startTime, quantity, excludeBookingId);
  if (overlap) throw new TRPCError({ code: "CONFLICT", message: overlapMessage(overlap.from, overlap.to, overlap.referenceNumber, overlap.wholeDay) });
}

const daysInclusive = (fromDate: string, toDate: string) => Math.max(1, Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000) + 1);

async function resolveFacilityBookingPricing(input: { facilityTypeId: number; quantity: number; addons: Array<{ addonServiceId: number; quantity: number }>; partnerEntityId?: number }) {
  const facility = await getFacilityType(input.facilityTypeId);
  if (!facility || !facility.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected facility is no longer active" });
  const facilityQuantity = facility.pricingMethod === "fixed" ? 1 : input.quantity;
  const fullFacilityAmount = calculateFacilityLineAmount(String(facility.rate), facilityQuantity);
  const facilityCategory = await getRevenueCategory(facility.revenueCategoryId);
  if (!facilityCategory) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "This facility's revenue category is missing" });
  // PRD Round 4, Section 5: a partner entity's discount applies only to the
  // facility line, never to add-ons — "Applies To" only ever offers
  // "Ticket Type" or "Facility".
  let partnerEntity: { id: number; name: string } | null = null;
  let discountPercentage: string | null = null;
  if (input.partnerEntityId) {
    const entity = await getPartnerEntity(input.partnerEntityId);
    if (!entity || !entity.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected partner entity is no longer active" });
    partnerEntity = { id: entity.id, name: entity.name };
    const rule = await resolveActivePartnerDiscountRule(entity.id, "facility", { facilityTypeId: facility.id });
    if (rule) discountPercentage = String(rule.discountPercentage);
  }
  const { discountedAmount: facilityAmount, discountAmount } = applyFacilityDiscount(fullFacilityAmount, discountPercentage);
  // PRD Round 10, Sections 1-2: VAT on the facility line's own rate — using
  // this facility type's own apply-toggle and rate (facility bookings had
  // no VAT concept at all before this round).
  const { vatAmount: facilityVatAmount } = calculateFacilityVat(facilityAmount, facility.applyVat, String(facility.vatPercent));
  const facilityFees = (await listApplicableFees("facility_type", facility.id)).map((fee: any) => ({ ...fee, value: String(fee.value) }));
  const { feeAmount, fees: feeBreakdown } = calculateFacilityFees(facilityAmount, facilityFees);
  // PRD Round 13 (client feedback): each add-on now carries its own VAT
  // apply-toggle and rate too — a facility booking's VAT line previously
  // covered the facility only, silently excluding every add-on attached to
  // it. No discount ever applies to add-ons (unchanged), so VAT is simply
  // computed on each add-on's own raw amount.
  const addonsWithRate = await Promise.all(input.addons.map(async (line) => {
    const addon = await getAddonService(line.addonServiceId);
    if (!addon || !addon.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "One of the selected add-on services is no longer active" });
    const addonQuantity = addon.pricingMethod === "fixed" ? 1 : line.quantity;
    const category = await getRevenueCategory(addon.revenueCategoryId);
    if (!category) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "This add-on's revenue category is missing" });
    const amount = calculateFacilityLineAmount(String(addon.rate), addonQuantity);
    const vatBasisPoints = percentageToBasisPoints(addon.applyVat ? String(addon.vatPercent) : "0");
    const { vatAmount: addonVatAmount } = calculateFacilityVat(amount, addon.applyVat, String(addon.vatPercent));
    return { addonServiceId: addon.id, addonServiceName: addon.name, categoryId: category.id, categoryName: category.name, quantity: String(addonQuantity), amount, vatAmount: addonVatAmount, vatBasisPoints };
  }));
  const addons = addonsWithRate.map(({ vatBasisPoints, ...addon }) => addon);
  const addonsAmount = addons.reduce((sum, addon) => sum + Number(addon.amount), 0);
  const addonsVatAmount = addons.reduce((sum, addon) => sum + Number(addon.vatAmount), 0);
  const vatAmount = (Number(facilityVatAmount) + addonsVatAmount).toFixed(3);
  // The displayed rate is the literal shared rate when every taxed
  // component (the facility plus each add-on) is actually configured at
  // the same rate — true for the overwhelming majority of bookings, since
  // add-ons default to the same 5% as everything else — and only falls
  // back to a money-derived blended rate when they genuinely differ.
  // Deriving from amounts unconditionally (dividing the combined VAT by
  // the combined base) looks right but silently drifts a clean 5% into
  // "5.01%" purely from independently baisa-rounded VAT amounts being
  // summed and divided back out — the same class of rounding-noise bug
  // already fixed for the ticket receipt's VAT percentage, reusing that
  // fix's approach.
  const facilityVatBasisPoints = percentageToBasisPoints(facility.applyVat ? String(facility.vatPercent) : "0");
  const distinctVatBasisPoints = new Set([facilityVatBasisPoints, ...addonsWithRate.map((addon) => addon.vatBasisPoints)]);
  const taxableBase = Number(facilityAmount) + addonsAmount;
  const vatPercent = distinctVatBasisPoints.size === 1
    ? (distinctVatBasisPoints.values().next().value! / 100).toFixed(2)
    : (taxableBase > 0 ? ((Number(vatAmount) / taxableBase) * 100).toFixed(2) : "0.00");
  return {
    facility, facilityCategory, facilityQuantity, facilityAmount, discountAmount, discountPercentage, partnerEntity, addons, vatAmount, vatPercent, facilityVatAmount,
    feeAmount, fees: feeBreakdown,
    addonsAmount: addonsAmount.toFixed(3), totalAmount: (Number(facilityAmount) + Number(vatAmount) + Number(feeAmount) + addonsAmount).toFixed(3),
  };
}

const attachmentInputSchema = z.object({ dataBase64: z.string(), mimeType: z.string(), fileName: z.string().max(256) });

// PRD Round 5, Section 1/2: any number of attachments, addable on both
// create and edit — shared across expense/revenue/asset entries since the
// upload/validate/store steps never differ by entry type.
async function saveEntryAttachments(entryType: "expense" | "revenue" | "asset", entryId: number, files: Array<{ dataBase64: string; mimeType: string; fileName: string }> | undefined, uploadedBy: number) {
  if (!files?.length) return;
  for (const file of files) {
    if (!isAllowedAttachmentMimeType(file.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Attachments must be JPEG, PNG, WEBP images, or PDFs" });
  }
  for (const file of files) {
    const saved = await saveExpenseAttachment(file);
    await createAttachment({ entryType, entryId, path: saved.attachmentPath, originalName: saved.attachmentOriginalName, uploadedBy });
  }
}

// Batch-embeds each row's attachments (fetched in one query, grouped in JS)
// so ledger tables can render "View attachment" links with no per-row query.
async function withAttachments<T extends { id: number }>(entryType: "expense" | "revenue" | "asset", rows: T[]) {
  const rowAttachments = await listAttachmentsForEntries(entryType, rows.map((row) => row.id));
  const byEntry = new Map<number, typeof rowAttachments>();
  for (const attachment of rowAttachments) byEntry.set(attachment.entryId, [...(byEntry.get(attachment.entryId) ?? []), attachment]);
  return rows.map((row) => ({ ...row, attachments: byEntry.get(row.id) ?? [] }));
}

// PRD Round 16, item 12: Admin Operations manages users too, but can never
// create, edit, delete, or promote anyone to/from Super Admin — only a
// Super Admin can touch a Super Admin account.
function assertCanManageAccount(actor: { role: string }, target: { role: string } | undefined, requestedRole?: string) {
  if (actor.role === "super_admin") return;
  if (target?.role === "super_admin" || requestedRole === "super_admin")
    throw new TRPCError({ code: "FORBIDDEN", message: "Only a Super Admin can manage Super Admin accounts" });
}

// PRD Round 16, item 4: `amount` is the Total; Paid defaults to the full
// Total (exactly how every transaction behaved before this round), and
// Balance is always derived — never entered — so the three can't disagree.
const nonNegativeMoney = z.string().regex(/^\d+(\.\d{1,3})?$/, "Enter an amount with up to three decimals");
// An edit may correct a transaction's Paid amount, but never below what has
// already been paid through later settlements (those payments happened).
async function assertPaidCoversSettlements(type: "expense" | "revenue" | "asset", id: number, paidAmount: string) {
  const settled = await getSettledTotal(type, id);
  if (settled > 0 && Number(paidAmount) + 0.0005 < settled) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `OMR ${settled.toFixed(3)} has already been paid against this transaction's balance, so its Paid amount can't be lower than that` });
  }
}

function resolvePaidBalance(total: string, paid: string | undefined, existing?: { amount: string; paidAmount: string | null; balanceAmount: string }) {
  const totalMinor = moneyToMinor(total);
  let paidMinor: number;
  if (paid !== undefined) paidMinor = moneyToMinor(paid);
  else if (existing) {
    const fullyPaid = Number(existing.balanceAmount) < 0.0005;
    paidMinor = fullyPaid ? totalMinor : Math.min(moneyToMinor(String(existing.paidAmount ?? existing.amount)), totalMinor);
  } else paidMinor = totalMinor;
  if (paidMinor > totalMinor) throw new TRPCError({ code: "BAD_REQUEST", message: "The paid amount cannot be more than the total amount" });
  return { paidAmount: minorToMoney(paidMinor), balanceAmount: minorToMoney(totalMinor - paidMinor) };
}

export const platformRouter = router({
  units: router({
    list: protectedProcedure.query(() => listUnits()),
    create: configAdminProcedure.input(z.object({
      code: z.string().min(1), name: z.string().min(1),
      type: z.enum(["room", "chalet"]).default("room"),
      capacity: z.number().int().min(1).default(2),
      ratePerNight: z.string().default("0"),
      floor: z.string().optional(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const unit = await createUnit(input as any);
      await logActivity(ctx.user.id, "unit.create", "property_unit", undefined, input.code);
      return unit;
    }),
    updateStatus: managerProcedure.input(z.object({
      id: z.number(), status: z.enum(["available", "occupied", "maintenance", "out_of_order"]),
    })).mutation(async ({ input, ctx }) => {
      await updateUnitStatus(input.id, input.status);
      await logActivity(ctx.user.id, "unit.status", "property_unit", input.id, input.status);
    }),
  }),

  guests: router({
    list: protectedProcedure.query(() => listGuests()),
    create: protectedProcedure.input(z.object({
      fullName: z.string().min(1), phone: z.string().optional(),
      email: z.string().optional(), nationality: z.string().optional(),
      idNumber: z.string().optional(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const guest = await createGuest(input);
      await logActivity(ctx.user.id, "guest.create", "guest", guest?.id);
      return guest;
    }),
  }),

  customers: router({
    search: protectedProcedure.input(z.object({ query: z.string().optional(), country: z.string().optional() }).optional())
      .query(({ input }) => searchCustomers(input?.query, input?.country)),
    findByPhone: protectedProcedure.input(z.object({ phone: z.string() })).query(async ({ input }) => (await getCustomerByPhone(input.phone)) ?? null),
    create: protectedProcedure.input(z.object({
      fullName: z.string().min(1), phone: z.string().min(3), email: z.string().email().optional().or(z.literal("")),
      nationality: z.string().optional(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const customer = await createGuest({ ...input, email: input.email || undefined });
      await logActivity(ctx.user.id, "customer.create", "guest", customer?.id, `${input.fullName}:${input.phone}`);
      return customer;
    }),
    // PRD Round 11, Section 1: the Ticket Desk saves the walk-in's record as
    // soon as phone/name/email are entered, before any ticket type or
    // category is picked, so the record survives an abandoned or
    // interrupted transaction — updating the matching phone's record rather
    // than creating a duplicate.
    upsertByPhone: protectedProcedure.input(z.object({
      fullName: z.string().min(1), phone: z.string().min(3), email: z.string().email().optional().or(z.literal("")),
      nationality: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const customer = await upsertGuestByPhone({ ...input, email: input.email || undefined });
      await logActivity(ctx.user.id, "customer.upsert", "guest", customer?.id, `${input.fullName}:${input.phone}`);
      return customer;
    }),
    // PRD Round 15, Section 5: edit/remove a customer from the Directory.
    update: protectedProcedure.input(z.object({
      id: z.number(), fullName: z.string().min(1), phone: z.string().min(3), email: z.string().email().optional().or(z.literal("")),
      nationality: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const customer = await updateGuest(input.id, { ...input, email: input.email || undefined });
      await logActivity(ctx.user.id, "customer.update", "guest", input.id, `${input.fullName}:${input.phone}`);
      return customer;
    }),
    delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      await deleteGuest(input.id);
      await logActivity(ctx.user.id, "customer.delete", "guest", input.id);
      return { success: true };
    }),
  }),

  // PRD Round 7, Section 1.2/1.3: Base Prices became a fully open,
  // Admin-managed Ticket Types list (each belonging to a Water Park / Other
  // Tickets group), and a separate Category Pricing matrix gives every
  // Ticket Type x Visitor Category combination its own editable price —
  // replacing the old fixed waterpark/companion `rates` router.
  ticketTypes: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
      .query(({ input, ctx }) => listTicketTypes(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    // PRD Round 10, Section 1: VAT is a direct field on the price itself —
    // an apply toggle and its own editable rate — defaulting to on/5% for
    // every new type, matching the (now-removed) old system-wide behavior.
    create: configAdminProcedure.input(z.object({
      name: z.string().trim().min(2).max(128), code: z.string().trim().min(2).max(48), ticketGroup: z.enum(["water_park", "other_tickets"]),
      applyVat: z.boolean().default(true), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).default("5.00"),
    })).mutation(async ({ input, ctx }) => {
      if (Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const type = await createTicketType({ name: input.name, code: normalizeRateCode(input.code), ticketGroup: input.ticketGroup, applyVat: input.applyVat, vatPercent: input.vatPercent, createdBy: ctx.user.id });
      await logActivity(ctx.user.id, "ticket_type.create", "ticket_type", type.id, type.code);
      return type;
    }),
    // PRD Round 9, Section 2: the code is editable after creation. Nothing
    // downstream re-reads it — purchase lines keep their own label snapshot
    // and reference the type by id — so a correction here cannot rewrite or
    // mislabel an already-issued ticket. It stays unique, since the code is
    // what identifies the type to an operator.
    update: configAdminProcedure.input(z.object({
      id: z.number().int().positive(), name: z.string().trim().min(2).max(128).optional(), code: z.string().trim().min(2).max(48).optional(), ticketGroup: z.enum(["water_park", "other_tickets"]).optional(), isActive: z.boolean().optional(),
      applyVat: z.boolean().optional(), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
    })).mutation(async ({ input, ctx }) => {
      if (input.vatPercent !== undefined && Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const { id, code, ...rest } = input;
      const patch: Record<string, unknown> = { ...rest };
      if (code !== undefined) {
        const normalized = normalizeRateCode(code);
        const clash = await getTicketTypeByCode(normalized);
        if (clash && clash.id !== id) throw new TRPCError({ code: "BAD_REQUEST", message: `Code ${normalized} is already used by ${clash.name}` });
        patch.code = normalized;
      }
      const type = await updateTicketType(id, patch);
      if (!type) throw new TRPCError({ code: "NOT_FOUND", message: "Ticket type was not found" });
      await logActivity(ctx.user.id, "ticket_type.update", "ticket_type", id, JSON.stringify(patch));
      return type;
    }),
    // PRD Round 11, Section 4: a retired ticket type had no way to actually
    // be removed — mirrors facilityTypes.delete/addonServices.delete.
    delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const result = await deleteTicketType(input.id);
      await logActivity(ctx.user.id, "ticket_type.delete", "ticket_type", input.id, result.deactivated ? "retired" : "deleted");
      return result;
    }),
  }),
  // PRD Round 9, Section 10: what else is built on a library entry, asked
  // before the Admin retires or removes it.
  settings: router({
    dependents: configAdminProcedure.input(z.object({
      entity: z.enum(["ticket_type", "visitor_category", "revenue_category", "expense_category", "asset_category", "facility_type", "addon_service", "partner_entity"]),
      id: z.number().int().positive(),
    })).query(({ input }) => describeSettingDependents(input.entity, input.id)),
    // PRD Round 15 ("Reset All Data" feature): a one-time-use, super-admin-
    // only wipe of every ticket/booking/financial/customer record, gated by
    // a persisted enabled flag (disabled automatically after use, per the
    // client's explicit request to keep the tool intact for a future
    // season) and a typed "RESET" confirmation phrase.
    // PRD Round 17, item 5.4: "Request Data Restore". The client's Super
    // Admin files a request for a point in time; it is never executed by the
    // app. NewMux (accounts listed in NEWMUX_SUPPORT_USERNAMES on the server)
    // works the queue in-app and performs the actual restore server-side.
    dataRestore: router({
      list: protectedProcedure.query(async ({ ctx }) => {
        const support = isRestoreSupportUser(ctx.user);
        if (ctx.user.role !== "super_admin" && !support) throw new TRPCError({ code: "FORBIDDEN", message: "Super Admin required" });
        return { requests: await listRestoreRequests(), canManage: support };
      }),
      create: superAdminProcedure.input(z.object({
        restorePoint: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose the date and time to restore to"),
        reason: z.string().trim().min(5, "Say briefly why the restore is needed").max(2000),
      })).mutation(async ({ input, ctx }) => {
        // Entered as the resort's local time (Oman, UTC+4).
        const restorePoint = new Date(`${input.restorePoint}:00+04:00`);
        if (Number.isNaN(restorePoint.getTime())) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a valid date and time" });
        if (restorePoint.getTime() > Date.now()) throw new TRPCError({ code: "BAD_REQUEST", message: "The restore point must be in the past" });
        const request = await createRestoreRequest({ restorePoint, reason: input.reason, requestedBy: ctx.user.id });
        await logActivity(ctx.user.id, "data_restore.request", "data_restore_request", request.id, `${input.restorePoint} (Oman time)`);
        return request;
      }),
      cancel: superAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const request = await getRestoreRequest(input.id);
        if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Restore request was not found" });
        if (request.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Only a request NewMux hasn't started yet can be cancelled" });
        const updated = await updateRestoreRequest(input.id, { status: "cancelled" });
        await logActivity(ctx.user.id, "data_restore.cancel", "data_restore_request", input.id);
        return updated;
      }),
      updateStatus: protectedProcedure.input(z.object({
        id: z.number().int().positive(), status: z.enum(["pending", "in_progress", "completed", "rejected"]), note: z.string().max(2000).optional(),
      })).mutation(async ({ input, ctx }) => {
        if (!isRestoreSupportUser(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Only NewMux support can update a restore request" });
        const request = await getRestoreRequest(input.id);
        if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Restore request was not found" });
        if (request.status === "cancelled") throw new TRPCError({ code: "BAD_REQUEST", message: "This request was cancelled by the client" });
        const updated = await updateRestoreRequest(input.id, { status: input.status, handledBy: ctx.user.id, handledNote: input.note?.trim() || request.handledNote || null });
        await logActivity(ctx.user.id, "data_restore.status", "data_restore_request", input.id, input.status);
        return updated;
      }),
    }),
    systemReset: router({
      get: superAdminProcedure.query(async () => {
        const settings = await getSystemSettings();
        const lastResetByName = settings.lastResetBy ? await getUserDisplayName(settings.lastResetBy) : null;
        return { ...settings, lastResetByName };
      }),
      setToolEnabled: superAdminProcedure.input(z.object({ enabled: z.boolean() })).mutation(async ({ input, ctx }) => {
        const updated = await setResetAllDataToolEnabled(input.enabled);
        await logActivity(ctx.user.id, "system.reset_tool_toggle", "system_settings", 1, String(input.enabled));
        return updated;
      }),
      execute: superAdminProcedure.input(z.object({ confirmationPhrase: z.string() })).mutation(async ({ input, ctx }) => {
        if (input.confirmationPhrase.trim().toUpperCase() !== "RESET") throw new TRPCError({ code: "BAD_REQUEST", message: "Type RESET exactly to confirm" });
        const settings = await getSystemSettings();
        if (!settings.resetAllDataToolEnabled) throw new TRPCError({ code: "FORBIDDEN", message: "This tool has already been used and is currently disabled. Re-enable it first." });
        await resetAllOperationalData(ctx.user.id);
        await logActivity(ctx.user.id, "system.reset_all_data", "system_settings", 1, "Full ticket/booking/financial/customer data reset");
        return { success: true };
      }),
    }),
  }),
  visitorCategories: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
      .query(({ input, ctx }) => listVisitorCategories(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    create: configAdminProcedure.input(z.object({
      name: z.string().trim().min(2).max(128), code: z.string().trim().min(2).max(48), displayOrder: z.number().int().min(0).max(999).default(0),
      // PRD Round 8, Section 2: restored behavioral fields from the old
      // fixed Water Park categories.
      maxPerBooking: z.number().int().positive().nullable().optional(),
      countsTowardGroupDiscount: z.boolean().default(true),
    })).mutation(async ({ input, ctx }) => {
      const category = await createVisitorCategory({ name: input.name, code: normalizeRateCode(input.code), displayOrder: input.displayOrder, maxPerBooking: input.maxPerBooking ?? null, countsTowardGroupDiscount: input.countsTowardGroupDiscount, createdBy: ctx.user.id });
      await logActivity(ctx.user.id, "visitor_category.create", "visitor_category", category.id, category.code);
      return category;
    }),
    update: configAdminProcedure.input(z.object({
      id: z.number().int().positive(), name: z.string().trim().min(2).max(128).optional(), displayOrder: z.number().int().min(0).max(999).optional(), isActive: z.boolean().optional(),
      maxPerBooking: z.number().int().positive().nullable().optional(), countsTowardGroupDiscount: z.boolean().optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, ...rest } = input;
      // PRD Round 20, item B11: a removed (archived) category stays removed.
      if (rest.isActive === true && (await listVisitorCategories(true)).find((entry) => entry.id === id)?.archivedAt) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This visitor category was removed and is kept only for old tickets" });
      }
      const category = await updateVisitorCategory(id, rest);
      if (!category) throw new TRPCError({ code: "NOT_FOUND", message: "Visitor category was not found" });
      await logActivity(ctx.user.id, "visitor_category.update", "visitor_category", id, JSON.stringify(rest));
      return category;
    }),
    // PRD Round 20, item B11: Admin only (Admin Operations and Super Admin).
    delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const result = await deleteVisitorCategory(input.id);
      if (!result) throw new TRPCError({ code: "NOT_FOUND", message: "Visitor category was not found" });
      await logActivity(ctx.user.id, "visitor_category.delete", "visitor_category", input.id, `${result.code}:${result.archived ? "archived" : "deleted"}`);
      return result;
    }),
  }),
  ticketPrices: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
      .query(({ input, ctx }) => listTicketPrices(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    // PRD Round 11, Section 3: `isActive` here means "linked" — whether this
    // ticket type shows this visitor category at all on the Ticket Desk,
    // independent of its price.
    set: configAdminProcedure.input(z.object({
      ticketTypeId: z.number().int().positive(), categoryId: z.number().int().positive(), unitPrice: z.string().regex(/^\d+(\.\d{1,3})?$/, "Enter an OMR amount with up to three decimals"),
      isActive: z.boolean().optional(),
    })).mutation(async ({ input, ctx }) => {
      const price = await upsertTicketPrice(input.ticketTypeId, input.categoryId, input.unitPrice, ctx.user.id, input.isActive);
      await logActivity(ctx.user.id, "ticket_price.set", "ticket_price", price.id, `${input.ticketTypeId}x${input.categoryId}:${input.unitPrice}`);
      return price;
    }),
  }),

  fees: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
      .query(({ input, ctx }) => listTicketFees(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    assignments: configAdminProcedure.query(() => listFeeAssignments()),
    preview: protectedProcedure.input(z.object({ rateId: z.number(), quantity: z.number().int().min(1) })).query(async ({ input }) => {
      const rate = await getServiceRate(input.rateId);
      if (!rate?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active price" });
      const fees = await listApplicableFees("ticket_type", rate.id);
      return calculateTicketPricing({ unitPrice: String(rate.unitPrice), quantity: input.quantity, rateName: rate.name, rateCode: rate.code, fees: fees.map((fee) => ({ ...fee, value: String(fee.value) })) });
    }),
    // PRD Round 10, Section 4: a fee item can now be assigned to Facility
    // Types too, not just Ticket Types — "applies globally" still only ever
    // means every ticket type (unchanged), so a facility type only picks up
    // a fee it's explicitly assigned to here.
    create: configAdminProcedure.input(z.object({
      name: z.string().min(2).max(128), code: z.string().min(2).max(48), calculationType: z.enum(["fixed", "percentage"]),
      value: z.string().regex(/^\d+(\.\d{1,4})?$/), applicationBasis: z.enum(["per_ticket", "per_transaction"]),
      appliesGlobally: z.boolean().default(false), displayOrder: z.number().int().min(0).max(999).default(0),
      ticketTypeIds: z.array(z.number()).default([]), facilityTypeIds: z.array(z.number()).default([]),
    }).refine((input) => input.appliesGlobally || input.ticketTypeIds.length > 0 || input.facilityTypeIds.length > 0, { path: ["ticketTypeIds"], message: "Apply the fee globally or select at least one price" })).mutation(async ({ input, ctx }) => {
      if (Number(input.value) <= 0 || (input.calculationType === "percentage" && Number(input.value) > 100)) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid positive fee value" });
      const { ticketTypeIds, facilityTypeIds, ...data } = input;
      const fee = await createTicketFee({ ...data, name: data.name.trim(), code: normalizeRateCode(data.code), createdBy: ctx.user.id });
      if (!fee.appliesGlobally) await replaceFeeAssignments(fee.id, [
        ...ticketTypeIds.map((rateId) => ({ rateType: "ticket_type" as const, rateId })),
        ...facilityTypeIds.map((rateId) => ({ rateType: "facility_type" as const, rateId })),
      ]);
      await logActivity(ctx.user.id, "ticket_fee.create", "ticket_fee", fee.id, JSON.stringify(data));
      return fee;
    }),
    // ticketTypeIds/facilityTypeIds are always sent as the complete,
    // authoritative assignment list on every update (never a partial diff)
    // — matching how ticketTypeIds already worked before facility types
    // existed — so there's no ambiguity between "leave as-is" and "clear".
    update: configAdminProcedure.input(z.object({
      id: z.number(), name: z.string().min(2).max(128).optional(), code: z.string().min(2).max(48).optional(),
      calculationType: z.enum(["fixed", "percentage"]).optional(), value: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
      applicationBasis: z.enum(["per_ticket", "per_transaction"]).optional(), appliesGlobally: z.boolean().optional(),
      displayOrder: z.number().int().min(0).max(999).optional(), isActive: z.boolean().optional(),
      ticketTypeIds: z.array(z.number()).default([]), facilityTypeIds: z.array(z.number()).default([]),
    })).mutation(async ({ input, ctx }) => {
      if (input.value && Number(input.value) <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Fee value must be positive" });
      if (input.calculationType === "percentage" && input.value && Number(input.value) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "Percentage cannot exceed 100" });
      if (input.appliesGlobally === false && input.ticketTypeIds.length === 0 && input.facilityTypeIds.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Apply the fee globally or select at least one price" });
      const { id, ticketTypeIds, facilityTypeIds, code, name, ...rest } = input;
      const fee = await updateTicketFee(id, { ...rest, code: code ? normalizeRateCode(code) : undefined, name: name?.trim() });
      if (!fee) throw new TRPCError({ code: "NOT_FOUND", message: "Fee item was not found" });
      await replaceFeeAssignments(id, fee.appliesGlobally ? [] : [
        ...ticketTypeIds.map((rateId) => ({ rateType: "ticket_type" as const, rateId })),
        ...facilityTypeIds.map((rateId) => ({ rateType: "facility_type" as const, rateId })),
      ]);
      await logActivity(ctx.user.id, "ticket_fee.update", "ticket_fee", id, JSON.stringify(input));
      return fee;
    }),
    delete: configAdminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const result = await deleteTicketFee(input.id);
      await logActivity(ctx.user.id, "ticket_fee.delete", "ticket_fee", input.id);
      return result;
    }),
  }),

  // PRD Round 17, item 5.3: main/sub categories grouping Facility Types.
  facilityCategories: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional()).query(({ input, ctx }) => listFacilityCategories(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    create: configAdminProcedure.input(z.object({ name: z.string().trim().min(1).max(160), code: z.string().min(2).max(32), parentId: z.number().int().positive().nullable().optional() }))
      .mutation(async ({ input, ctx }) => {
        await assertValidCategoryParent("facility", undefined, input.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        const category = await createFacilityCategory({ name: input.name, code: normalizeRateCode(input.code), parentId: input.parentId ?? null, createdBy: ctx.user.id })
          .catch((error: any) => { throw new TRPCError({ code: "CONFLICT", message: String(error?.message || error).includes("Duplicate") ? "A facility category with this name or code already exists" : "Facility category could not be saved" }); });
        await logActivity(ctx.user.id, "facility_category.create", "facility_category", category.id, input.code);
        return category;
      }),
    update: configAdminProcedure.input(z.object({
      id: z.number().int().positive(), name: z.string().trim().min(1).max(160).optional(), code: z.string().min(2).max(32).optional(), isActive: z.boolean().optional(),
      parentId: z.number().int().positive().nullable().optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, code, ...data } = input;
      await assertValidCategoryParent("facility", id, data.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
      const category = await updateFacilityCategory(id, { ...data, ...(code ? { code: normalizeRateCode(code) } : {}) })
        .catch((error: any) => { throw new TRPCError({ code: "CONFLICT", message: String(error?.message || error).includes("Duplicate") ? "A facility category with this name or code already exists" : "Facility category could not be saved" }); });
      await logActivity(ctx.user.id, "facility_category.update", "facility_category", id, JSON.stringify(input));
      return category;
    }),
    delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const result = await deleteFacilityCategory(input.id);
      await logActivity(ctx.user.id, "facility_category.delete", "facility_category", input.id, result.deactivated ? "retired" : "deleted");
      return result;
    }),
    report: managerProcedure.input(z.object({ from: z.string(), to: z.string(), facilityCategoryId: z.number().int().positive().optional() }))
      .query(({ input }) => getFacilityCategoryReport(input.from, input.to, input.facilityCategoryId)),
  }),
  facilityTypes: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional()).query(({ input, ctx }) => listFacilityTypes(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    // PRD Round 10, Section 1: same direct VAT field as ticket types —
    // facility bookings had no VAT concept at all before this round.
    create: configAdminProcedure.input(z.object({
      name: z.string().trim().min(1).max(160), code: z.string().min(2).max(32),
      pricingMethod: z.enum(["hourly", "daily", "fixed"]), rate: z.string().refine(isPositiveMoney, "Enter a positive OMR rate with up to three decimals"),
      applyVat: z.boolean().default(true), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).default("5.00"),
      // PRD Round 15, Section 6: per-facility auto-cancellation window,
      // replacing the old single global setting.
      autoCancelEnabled: z.boolean().default(false), autoCancelHours: z.number().int().positive().default(24),
      // PRD Round 17, item 5.3: optional main/sub facility category.
      facilityCategoryId: z.number().int().positive().nullable().optional(),
    })).mutation(async ({ input, ctx }) => {
      if (Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const category = await findOrCreateRevenueCategoryForFacility(input.name, normalizeRateCode(input.code), ctx.user.id);
      const facility = await createFacilityType({ name: input.name, code: normalizeRateCode(input.code), pricingMethod: input.pricingMethod, rate: input.rate, applyVat: input.applyVat, vatPercent: input.vatPercent, autoCancelEnabled: input.autoCancelEnabled, autoCancelHours: input.autoCancelHours, facilityCategoryId: input.facilityCategoryId ?? null, revenueCategoryId: category.id, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "facility_type.create", "facility_type", facility.id, JSON.stringify(input));
      return facility;
    }),
    update: configAdminProcedure.input(z.object({
      id: z.number().int().positive(), name: z.string().trim().min(1).max(160).optional(), code: z.string().min(2).max(32).optional(),
      pricingMethod: z.enum(["hourly", "daily", "fixed"]).optional(), rate: z.string().refine(isPositiveMoney, "Enter a positive OMR rate with up to three decimals").optional(), isActive: z.boolean().optional(),
      applyVat: z.boolean().optional(), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
      autoCancelEnabled: z.boolean().optional(), autoCancelHours: z.number().int().positive().optional(),
      facilityCategoryId: z.number().int().positive().nullable().optional(),
    })).mutation(async ({ input, ctx }) => {
      if (input.vatPercent !== undefined && Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const { id, code, ...rest } = input;
      const facility = await updateFacilityType(id, { ...rest, code: code ? normalizeRateCode(code) : undefined });
      if (!facility) throw new TRPCError({ code: "NOT_FOUND", message: "Facility type was not found" });
      await logActivity(ctx.user.id, "facility_type.update", "facility_type", id, JSON.stringify(input));
      return facility;
    }),
    delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const result = await deleteFacilityType(input.id);
      await logActivity(ctx.user.id, "facility_type.delete", "facility_type", input.id, result.deactivated ? "retired" : "deleted");
      return result;
    }),
  }),

  addonServices: router({
    list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional()).query(({ input, ctx }) => listAddonServices(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
    // PRD Round 13 (client feedback): same direct VAT field as ticket types
    // and facility types — add-ons had no VAT concept at all before this
    // round, so a facility booking's VAT line silently excluded them.
    create: configAdminProcedure.input(z.object({
      name: z.string().trim().min(1).max(160), code: z.string().min(2).max(32),
      pricingMethod: z.enum(["per_person", "fixed", "hourly"]), rate: z.string().refine(isPositiveMoney, "Enter a positive OMR rate with up to three decimals"),
      applyVat: z.boolean().default(true), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).default("5.00"),
    })).mutation(async ({ input, ctx }) => {
      if (Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const category = await findOrCreateRevenueCategoryForFacility(input.name, normalizeRateCode(input.code), ctx.user.id);
      const addon = await createAddonService({ name: input.name, code: normalizeRateCode(input.code), pricingMethod: input.pricingMethod, rate: input.rate, applyVat: input.applyVat, vatPercent: input.vatPercent, revenueCategoryId: category.id, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "addon_service.create", "addon_service", addon.id, JSON.stringify(input));
      return addon;
    }),
    update: configAdminProcedure.input(z.object({
      id: z.number().int().positive(), name: z.string().trim().min(1).max(160).optional(), code: z.string().min(2).max(32).optional(),
      pricingMethod: z.enum(["per_person", "fixed", "hourly"]).optional(), rate: z.string().refine(isPositiveMoney, "Enter a positive OMR rate with up to three decimals").optional(), isActive: z.boolean().optional(),
      applyVat: z.boolean().optional(), vatPercent: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
    })).mutation(async ({ input, ctx }) => {
      if (input.vatPercent !== undefined && Number(input.vatPercent) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "VAT rate cannot exceed 100" });
      const { id, code, ...rest } = input;
      const addon = await updateAddonService(id, { ...rest, code: code ? normalizeRateCode(code) : undefined });
      if (!addon) throw new TRPCError({ code: "NOT_FOUND", message: "Add-on service was not found" });
      await logActivity(ctx.user.id, "addon_service.update", "addon_service", id, JSON.stringify(input));
      return addon;
    }),
    delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const result = await deleteAddonService(input.id);
      await logActivity(ctx.user.id, "addon_service.delete", "addon_service", input.id, result.deactivated ? "retired" : "deleted");
      return result;
    }),
  }),

  facilityBookings: router({
    catalog: protectedProcedure.query(async () => ({ facilityTypes: await listFacilityTypes(false), addonServices: await listAddonServices(false), partnerEntities: await listPartnerEntities(false) })),
    list: protectedProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional(), query: z.string().optional(), createdBy: z.number().int().positive().optional() }).optional()).query(async ({ input, ctx }) => {
      await autoCancelOverdueFacilityBookings();
      // PRD Round 20, item B9: createdBy narrows to one cashier's bookings.
      const rows = await listFacilityBookings(input?.from, input?.to, input?.query, isCashier(ctx.user.role) ? ctx.user.id : input?.createdBy);
      return Promise.all((rows as any[]).map(async (row) => ({ booking: row.booking, customer: row.customer, cancelledByName: row.cancelledByName, addons: await listFacilityBookingAddons(row.booking.id) })));
    }),
    get: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input, ctx }) => {
      await autoCancelOverdueFacilityBookings();
      const booking = await getFacilityBooking(input.id);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Facility booking was not found" });
      assertOwnTransaction(ctx.user, booking.createdBy);
      const customer = booking.customerId ? await getCustomerById(booking.customerId) : null;
      const cancelledByName = booking.cancelledBy ? await getUserDisplayName(booking.cancelledBy) : null;
      return { booking, customer, cancelledByName, addons: await listFacilityBookingAddons(booking.id) };
    }),
    // PRD Round 14, Section 5: staff-facing warning before double-booking a
    // facility on a date that already has an unpaid or paid booking — the
    // client calls this as the facility+date are picked, before Create.
    checkConflict: protectedProcedure.input(z.object({
      facilityTypeId: z.number().int().positive(), fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      // PRD Round 18, item 4.5: when an existing booking is edited, its own
      // current slot is never reported as a conflict with itself.
      excludeBookingId: z.number().int().positive().optional(),
      // PRD Round 20, item A1: for an hourly facility the screen also sends
      // the wanted time. For every facility type the booking that blocks the
      // wanted period (if any) comes back as `timeOverlap`.
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      hours: z.number().positive().optional(),
    })).query(async ({ input }) => {
      await autoCancelOverdueFacilityBookings();
      const facility = await getFacilityType(input.facilityTypeId);
      const conflict = await findFacilityBookingConflict(input.facilityTypeId, input.fromDate, input.toDate, input.excludeBookingId);
      // An hourly booking can only be placed once its time is known; daily
      // and fixed-price bookings occupy whole days.
      const timeOverlap = facility?.pricingMethod === "hourly"
        ? (input.startTime && input.hours ? await findFacilityOverlap(input.facilityTypeId, input.fromDate, input.startTime, input.hours, input.excludeBookingId) : null)
        : await findFacilityOverlap(input.facilityTypeId, input.fromDate, null, facility?.pricingMethod === "daily" ? daysInclusive(input.fromDate, input.toDate) : 1, input.excludeBookingId);
      if (!conflict && !timeOverlap) return null;
      if (!conflict) return { referenceNumber: timeOverlap!.referenceNumber, customerName: timeOverlap!.customerName, status: null, hoursRemaining: null, timeOverlap };
      const hoursRemaining = conflict.booking.status === "booking" && facility?.autoCancelEnabled
        ? Math.max(0, facility.autoCancelHours - (Date.now() - new Date(conflict.booking.createdAt).getTime()) / 3_600_000)
        : null;
      return {
        referenceNumber: conflict.booking.id, customerName: conflict.customer?.fullName || conflict.booking.customerName || null,
        status: conflict.booking.status, hoursRemaining, timeOverlap,
      };
    }),
    // PRD Round 14 follow-up, item 2: the visual availability calendar
    // (daily facilities) and timeline (hourly facilities) both highlight
    // days/slots from this same list — the New Booking screen fetches it
    // once the facility is chosen, before any date is picked.
    listForFacility: protectedProcedure.input(z.object({ facilityTypeId: z.number().int().positive() })).query(async ({ input }) => {
      await autoCancelOverdueFacilityBookings();
      const bookings = await listFacilityBookingsForFacility(input.facilityTypeId);
      const facility = await getFacilityType(input.facilityTypeId);
      return bookings.map((row) => ({
        referenceNumber: row.booking.id, start: row.start, end: row.end, startTime: row.booking.startTime,
        quantity: row.booking.quantity, customerName: row.customer?.fullName || row.booking.customerName || null,
        status: row.booking.status,
        hoursRemaining: row.booking.status === "booking" && facility?.autoCancelEnabled
          ? Math.max(0, facility.autoCancelHours - (Date.now() - new Date(row.booking.createdAt).getTime()) / 3_600_000)
          : null,
      }));
    }),
    preview: protectedProcedure.input(z.object({
      facilityTypeId: z.number().int().positive(), quantity: z.number().positive(),
      addons: z.array(z.object({ addonServiceId: z.number().int().positive(), quantity: z.number().positive() })).default([]),
      partnerEntityId: z.number().int().positive().optional(),
    })).query(async ({ input }) => {
      const resolved = await resolveFacilityBookingPricing(input);
      return { facilityAmount: resolved.facilityAmount, discountAmount: resolved.discountAmount, discountPercentage: resolved.discountPercentage, vatAmount: resolved.vatAmount, vatPercent: resolved.vatPercent, feeAmount: resolved.feeAmount, fees: resolved.fees, partnerEntity: resolved.partnerEntity, addonsAmount: resolved.addonsAmount, totalAmount: resolved.totalAmount, addons: resolved.addons };
    }),
    create: protectedProcedure.input(z.object({
      facilityTypeId: z.number().int().positive(), bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      // PRD Round 14 follow-up, item 2: an hourly facility's actual start
      // time, so the availability timeline can show real booked ranges
      // instead of only a duration with no time-of-day.
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      quantity: z.number().positive(),
      addons: z.array(z.object({ addonServiceId: z.number().int().positive(), quantity: z.number().positive() })).default([]),
      customerId: z.number().int().positive().optional(), customerName: z.string().max(160).optional(),
      customerPhone: z.string().max(32).optional(), customerEmail: z.string().email().optional(), customerCountry: z.string().max(64).optional(),
      paymentMethod: z.enum(["cash", "card", "bank", "mixed"]).default("cash"),
      notes: z.string().max(1000).optional(),
      partnerEntityId: z.number().int().positive().optional(),
    })).mutation(async ({ input, ctx }) => {
      // PRD Round 20, item A2: name and phone are required. An existing
      // customer brings both from the Customer Directory.
      const existingCustomer = input.customerId ? await getCustomerById(input.customerId) : undefined;
      if (input.customerId && !existingCustomer) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected customer was not found" });
      const nameForBooking = existingCustomer ? existingCustomer.fullName : input.customerName?.trim();
      const phoneForBooking = existingCustomer ? existingCustomer.phone : input.customerPhone?.trim();
      if (!nameForBooking?.trim() || !hasPhoneNumber(phoneForBooking)) throw new TRPCError({ code: "BAD_REQUEST", message: NAME_AND_PHONE_REQUIRED_MESSAGE });
      const resolved = await resolveFacilityBookingPricing(input);
      if (resolved.facility.pricingMethod === "hourly" && !input.startTime) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter the start time for an hourly booking. / أدخل وقت البدء للحجز بالساعة." });
      return withFacilityLock(resolved.facility.id, async () => {
      await assertNoFacilityOverlap(resolved.facility.id, input.bookingDate, resolved.facility.pricingMethod === "hourly" ? input.startTime : null, resolved.facilityQuantity);
      // PRD Round 4, Section 9.3: same phone-first pattern as Ticket Desk —
      // an existing customerId is used as-is, a name+phone with no id
      // creates a new guest record, and neither leaves the booking with no
      // linked customer (still allowed, e.g. an internal/no-customer hold).
      const customer = input.customerId ? await getCustomerById(input.customerId)
        : (input.customerName?.trim() && input.customerPhone?.trim()) ? await createGuest({ fullName: input.customerName.trim(), phone: input.customerPhone.trim(), email: input.customerEmail, nationality: input.customerCountry } as any)
        : null;
      const booking = await createFacilityBooking({
        facilityTypeId: resolved.facility.id, facilityTypeName: resolved.facility.name, facilityCategoryId: resolved.facilityCategory.id, facilityCategoryName: resolved.facilityCategory.name,
        bookingDate: input.bookingDate, startTime: input.startTime, quantity: String(resolved.facilityQuantity), facilityAmount: resolved.facilityAmount, vatAmount: resolved.vatAmount, facilityVatAmount: resolved.facilityVatAmount, feeAmount: resolved.feeAmount, addons: resolved.addons,
        customerId: customer?.id ?? null, customerName: customer?.fullName || input.customerName?.trim(), paymentMethod: input.paymentMethod, notes: input.notes?.trim(), createdBy: ctx.user.id,
        partnerEntity: resolved.partnerEntity && resolved.discountPercentage ? { ...resolved.partnerEntity, discountPercentage: resolved.discountPercentage } : null,
      });
      await logActivity(ctx.user.id, "facility_booking.create", "facility_booking", booking.id, `${resolved.facility.code}:${booking.totalAmount}`);
      return { booking, customer, addons: await listFacilityBookingAddons(booking.id) };
      });
    }),
    // PRD Round 4, Section 9.2: edit an existing confirmed booking's date
    // and, for daily/hourly facilities, its duration — the facility, partner
    // entity and add-ons are untouched; only the facility line's amount and
    // date are recalculated and kept in sync with its linked revenue entry.
    update: protectedProcedure.input(z.object({
      id: z.number().int().positive(), bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), quantity: z.number().positive().optional(),
      // PRD Round 7, Section 3: the purchaser name can be added or corrected
      // from the Edit action too, not only at booking creation time.
      customerName: z.string().trim().max(160).optional(),
      // PRD Round 18, item 4.5: while a booking is unpaid it can also be
      // re-priced for a partner (null removes the partner), moved to another
      // start time, and have its notes changed. Add-ons keep their own
      // "Add add-on" action on the same booking.
      partnerEntityId: z.number().int().positive().nullable().optional(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
      notes: z.string().max(1000).optional(),
      // PRD Round 20, item A2: only needed when the booking's customer has
      // no phone number yet (old bookings); an existing number is kept.
      customerPhone: z.string().trim().max(32).optional(),
    })).mutation(async ({ input, ctx }) => {
      const existing = await getFacilityBooking(input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Facility booking was not found" });
      return withFacilityLock(existing.facilityTypeId, async () => {
      const booking = (await getFacilityBooking(input.id))!;
      assertOwnTransaction(ctx.user, booking.createdBy);
      if (booking.status === "cancelled") throw new TRPCError({ code: "BAD_REQUEST", message: "This booking has been cancelled and can no longer be edited" });
      const facility = await getFacilityType(booking.facilityTypeId);
      if (!facility) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "This booking's facility is missing" });
      // PRD Round 20, item A2: an edit must leave the booking with a name and a phone number.
      const linkedCustomer = booking.customerId ? await getCustomerById(booking.customerId) : undefined;
      const finalName = (input.customerName !== undefined ? input.customerName : (booking.customerName || linkedCustomer?.fullName || "")).trim();
      const needsPhone = !hasPhoneNumber(linkedCustomer?.phone);
      if (!finalName || (needsPhone && !hasPhoneNumber(input.customerPhone))) throw new TRPCError({ code: "BAD_REQUEST", message: NAME_AND_PHONE_REQUIRED_MESSAGE });
      const partnerChanged = input.partnerEntityId !== undefined && (input.partnerEntityId ?? null) !== (booking.partnerEntityId ?? null);
      // Once paid, the price is settled: partner changes go through the
      // General Ledger amend rules instead (Round 18, item 4.4).
      if (partnerChanged && booking.status !== "booking") throw new TRPCError({ code: "BAD_REQUEST", message: "The partner can only be changed before the booking is paid" });
      let partnerFields: { partnerEntityId?: number | null; partnerEntityName?: string | null; discountPercentage?: string | null } = {};
      if (partnerChanged) {
        if (input.partnerEntityId) {
          const entity = await getPartnerEntity(input.partnerEntityId);
          if (!entity || !entity.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected partner entity is no longer active" });
          const rule = await resolveActivePartnerDiscountRule(entity.id, "facility", { facilityTypeId: facility.id });
          partnerFields = { partnerEntityId: entity.id, partnerEntityName: entity.name, discountPercentage: rule ? String(rule.discountPercentage) : null };
        } else {
          partnerFields = { partnerEntityId: null, partnerEntityName: null, discountPercentage: null };
        }
      }
      const discountPercentage = partnerChanged ? partnerFields.discountPercentage ?? null : booking.discountPercentage;
      const quantity = facility.pricingMethod === "fixed" ? 1 : (input.quantity ?? Number(booking.quantity));
      if (facility.pricingMethod !== "fixed" && !(quantity > 0)) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid duration" });
      // PRD Round 20, items A1 / B3: the edited period must not overlap another
      // active booking (this one is ignored). Only checked when the period
      // actually changes, so correcting the name or notes of an older booking
      // that already overlapped (before this check existed) still works.
      const bookingDateBefore = typeof booking.bookingDate === "string" ? booking.bookingDate : (booking.bookingDate as unknown as Date).toISOString().slice(0, 10);
      const startTimeAfter = facility.pricingMethod === "hourly" ? (input.startTime !== undefined ? input.startTime : booking.startTime) : null;
      const periodBefore = bookingRange(facility.pricingMethod, bookingDateBefore, booking.startTime, Number(booking.quantity));
      const periodAfter = bookingRange(facility.pricingMethod, input.bookingDate, startTimeAfter, quantity);
      if (!periodBefore || !periodAfter || periodBefore.start !== periodAfter.start || periodBefore.end !== periodAfter.end) {
        await assertNoFacilityOverlap(facility.id, input.bookingDate, startTimeAfter, quantity, booking.id);
      }
      let customerIdUpdate: number | undefined;
      if (needsPhone) {
        const phone = input.customerPhone!.trim();
        if (linkedCustomer) await fillMissingGuestPhone(linkedCustomer.id, phone);
        else customerIdUpdate = ((await getCustomerByPhone(phone)) ?? (await createGuest({ fullName: finalName, phone } as any))).id;
      }
      const fullFacilityAmount = calculateFacilityLineAmount(String(facility.rate), quantity);
      const { discountedAmount: facilityAmount } = applyFacilityDiscount(fullFacilityAmount, discountPercentage as any);
      const { vatAmount: facilityVatAmount } = calculateFacilityVat(facilityAmount, facility.applyVat, String(facility.vatPercent));
      const facilityFees = (await listApplicableFees("facility_type", facility.id)).map((fee: any) => ({ ...fee, value: String(fee.value) }));
      const { feeAmount } = calculateFacilityFees(facilityAmount, facilityFees);
      // PRD Round 13: only the facility line's VAT is recomputed here — its
      // add-ons are untouched by a date/duration edit, so their already-
      // snapshotted VAT (persisted per line on facility_booking_addons) is
      // added back in rather than being dropped from the booking total.
      const existingAddons = await listFacilityBookingAddons(booking.id);
      const addonsVatAmount = (existingAddons as any[]).reduce((sum, addon) => sum + Number(addon.vatAmount || 0), 0);
      const vatAmount = (Number(facilityVatAmount) + addonsVatAmount).toFixed(3);
      const totalAmount = (Number(facilityAmount) + Number(vatAmount) + Number(feeAmount) + Number(booking.addonsAmount)).toFixed(3);
      const updated = await updateFacilityBookingDetails(input.id, {
        bookingDate: input.bookingDate, quantity: String(quantity), facilityAmount, vatAmount, feeAmount, totalAmount,
        customerName: input.customerName !== undefined ? (input.customerName || null) : undefined,
        startTime: input.startTime !== undefined ? input.startTime : undefined,
        notes: input.notes !== undefined ? (input.notes.trim() || null) : undefined,
        customerId: customerIdUpdate,
        ...partnerFields,
      });
      await refreshVatForReference(["facility_booking", "facility_booking_addon"], input.id);
      await logActivity(ctx.user.id, "facility_booking.update", "facility_booking", input.id, `${input.bookingDate}:${totalAmount}${partnerChanged ? `:partner=${partnerFields.partnerEntityName ?? "none"}` : ""}`);
      return { booking: updated, addons: await listFacilityBookingAddons(updated.id) };
      });
    }),
    // PRD Round 18, item 7.1: security deposits — held for the visitor, never
    // revenue or VAT. Recording and a full return by anyone handling
    // bookings; a deduction or forfeit by Manager / Admin / Accountant
    // (enforced in settleDeposit). All audited.
    deposits: router({
      list: protectedProcedure.input(z.object({ bookingIds: z.array(z.number().int().positive()).max(500).optional(), unsettledOnly: z.boolean().optional() }).optional())
        .query(({ input }) => listDeposits(input ?? {})),
      record: protectedProcedure.input(z.object({
        bookingId: z.number().int().positive(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        paymentMethod: z.enum(["cash", "card"]).default("card"), businessDate: dateInput,
      })).mutation(async ({ input, ctx }) => {
        const deposit = await recordDeposit({ ...input, userId: ctx.user.id }).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        await logActivity(ctx.user.id, "facility_deposit.record", "facility_deposit", deposit.id, `${input.bookingId}:${input.amount}:${input.paymentMethod}`);
        return deposit;
      }),
      settle: protectedProcedure.input(z.object({
        depositId: z.number().int().positive(), outcome: z.enum(["returned", "returned_partial", "forfeited"]),
        deductionAmount: z.string().optional(), deductionReason: z.string().max(500).optional(), refundMethod: z.enum(["cash", "card"]).optional(), businessDate: dateInput,
      })).mutation(async ({ input, ctx }) => {
        const deposit = await settleDeposit({ ...input, userId: ctx.user.id, userRole: ctx.user.role }).catch((error: Error) => {
          throw new TRPCError({ code: error.message.startsWith("Only a Manager") ? "FORBIDDEN" : "BAD_REQUEST", message: error.message });
        });
        await logActivity(ctx.user.id, `facility_deposit.${input.outcome}`, "facility_deposit", deposit.id, `${deposit.refundAmount}:${deposit.deductionAmount}`);
        return deposit;
      }),
    }),
    // PRD Round 4, Section 9.1/9.4: cancel a booking — its status flips to
    // "cancelled" (kept for record-keeping) and its revenue is reversed out
    // of finance_entries/revenue_records so it stops counting in reports.
    cancel: protectedProcedure.input(z.object({ id: z.number().int().positive(), reason: z.string().max(500).optional() })).mutation(async ({ input, ctx }) => {
      const ownedBooking = await getFacilityBooking(input.id);
      if (ownedBooking) assertOwnTransaction(ctx.user, ownedBooking.createdBy);
      const updated = await cancelFacilityBooking(input.id, ctx.user.id, input.reason?.trim() || undefined).catch((error: Error) => {
        throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
      });
      await logActivity(ctx.user.id, "facility_booking.cancel", "facility_booking", input.id, input.reason?.trim() || "");
      return { booking: updated, addons: await listFacilityBookingAddons(updated.id) };
    }),
    // PRD Round 14 (Client feedback, 25/9/2026): a permanent, reusable
    // "Delete" action, offered only once a booking is already cancelled —
    // replaces the Cancel button in place, protected by a confirm dialog on
    // the client.
    delete: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const ownedBooking = await getFacilityBooking(input.id);
      if (ownedBooking) assertOwnTransaction(ctx.user, ownedBooking.createdBy);
      await deleteFacilityBooking(input.id).catch((error: Error) => {
        throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
      });
      await logActivity(ctx.user.id, "facility_booking.delete", "facility_booking", input.id);
      return { success: true };
    }),
    // PRD Round 3, Section 5.2/5.3: log an add-on against a booking created
    // earlier — from the "Add-ons Only" flow (no facility re-selected) or a
    // booking's own details screen — without touching its original amount.
    addAddon: protectedProcedure.input(z.object({
      bookingId: z.number().int().positive(), businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      addons: z.array(z.object({ addonServiceId: z.number().int().positive(), quantity: z.number().positive() })).min(1),
    })).mutation(async ({ input, ctx }) => {
      const booking = await getFacilityBooking(input.bookingId);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Facility booking was not found" });
      assertOwnTransaction(ctx.user, booking.createdBy);
      if (booking.status === "cancelled") throw new TRPCError({ code: "BAD_REQUEST", message: "This booking has been cancelled and can no longer be changed" });
      const addons = await Promise.all(input.addons.map(async (line) => {
        const addon = await getAddonService(line.addonServiceId);
        if (!addon || !addon.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "One of the selected add-on services is no longer active" });
        const quantity = addon.pricingMethod === "fixed" ? 1 : line.quantity;
        const category = await getRevenueCategory(addon.revenueCategoryId);
        if (!category) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "This add-on's revenue category is missing" });
        const amount = calculateFacilityLineAmount(String(addon.rate), quantity);
        const { vatAmount } = calculateFacilityVat(amount, addon.applyVat, String(addon.vatPercent));
        return { addonServiceId: addon.id, addonServiceName: addon.name, categoryId: category.id, categoryName: category.name, quantity: String(quantity), amount, vatAmount };
      }));
      const updated = await addFacilityBookingAddons({ bookingId: booking.id, businessDate: input.businessDate, addons, createdBy: ctx.user.id });
      await refreshVatForReference(["facility_booking", "facility_booking_addon"], booking.id);
      await logActivity(ctx.user.id, "facility_booking.add_addon", "facility_booking", booking.id, addons.map((a) => a.addonServiceId).join(","));
      return { booking: updated, addons: await listFacilityBookingAddons(booking.id) };
    }),
    // PRD Round 14, Section 5, Stage 2: the only place revenue is ever
    // posted for a booking now — dated to when payment actually happened,
    // not the original booking date.
    addPayment: protectedProcedure.input(z.object({
      bookingId: z.number().int().positive(), paymentMethod: z.enum(["cash", "card", "bank", "mixed"]),
      businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      cashAmount: z.string().optional(), cardAmount: z.string().optional(), bankAmount: z.string().optional(),
    }).refine((input) => input.paymentMethod !== "mixed" || (input.cashAmount !== undefined && input.cardAmount !== undefined && input.bankAmount !== undefined), { message: "Enter the cash, card, and bank amounts for a mixed payment" })
    ).mutation(async ({ input, ctx }) => {
      const ownedBooking = await getFacilityBooking(input.bookingId);
      if (ownedBooking) assertOwnTransaction(ctx.user, ownedBooking.createdBy);
      const updated = await addFacilityBookingPayment({
        bookingId: input.bookingId, paymentMethod: input.paymentMethod, cashAmount: input.cashAmount, cardAmount: input.cardAmount, bankAmount: input.bankAmount,
        businessDate: input.businessDate, paidBy: ctx.user.id,
      }).catch((error: Error) => {
        throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
      });
      await refreshVatForReference(["facility_booking", "facility_booking_addon"], input.bookingId);
      await logActivity(ctx.user.id, "facility_booking.add_payment", "facility_booking", input.bookingId, `${input.paymentMethod}:${updated.totalAmount}`);
      return { booking: updated, addons: await listFacilityBookingAddons(updated.id) };
    }),
  }),

  tickets: router({
    prdCatalog: protectedProcedure.query(async ({ ctx }) => ({
      ticketTypes: await listTicketTypes(Boolean(ctx.user.role === "super_admin")),
      visitorCategories: await listVisitorCategories(Boolean(ctx.user.role === "super_admin")),
      prices: await listTicketPrices(Boolean(ctx.user.role === "super_admin")),
      discountTiers: await listTicketDiscountTiers(Boolean(ctx.user.role === "super_admin")),
      fees: await listTicketFees(Boolean(ctx.user.role === "super_admin")),
      partnerEntities: await listPartnerEntities(false),
      // PRD Round 10, Section 1: VAT is per ticket type now (each row in
      // ticketTypes already carries its own applyVat/vatPercent) — no more
      // single flat system-wide rate to report here.
      maxTicketsPerPurchase: MAX_TICKETS_PER_PURCHASE,
    })),
    partnerEntities: router({
      list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional()).query(({ input, ctx }) => listPartnerEntities(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
      create: configAdminProcedure.input(z.object({ name: z.string().trim().min(1).max(160) })).mutation(async ({ input, ctx }) => {
        const entity = await createPartnerEntity({ name: input.name, createdBy: ctx.user.id } as any);
        await logActivity(ctx.user.id, "partner_entity.create", "partner_entity", entity.id, JSON.stringify(input));
        return entity;
      }),
      update: configAdminProcedure.input(z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(160).optional(), isActive: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const entity = await updatePartnerEntity(id, data);
        await logActivity(ctx.user.id, "partner_entity.update", "partner_entity", id, JSON.stringify(data));
        return entity;
      }),
      delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const result = await deletePartnerEntity(input.id);
        await logActivity(ctx.user.id, "partner_entity.delete", "partner_entity", input.id, result.deactivated ? "retired" : "deleted");
        return result;
      }),
      discountRules: router({
        list: protectedProcedure.input(z.object({ partnerEntityId: z.number().int().positive().optional() }).optional()).query(({ input }) => listPartnerDiscountRules(input?.partnerEntityId)),
        create: configAdminProcedure.input(z.object({
          partnerEntityId: z.number().int().positive(),
          appliesTo: z.enum(["ticket_type", "facility"]),
          ticketTypeId: z.number().int().positive().optional(),
          facilityTypeId: z.number().int().positive().optional(),
          discountPercentage: z.string().regex(/^\d+(\.\d{1,2})?$/),
          validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        })).mutation(async ({ input, ctx }) => {
          if (Number(input.discountPercentage) <= 0 || Number(input.discountPercentage) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "Discount percentage must be between 0 and 100" });
          if (input.validUntil < input.validFrom) throw new TRPCError({ code: "BAD_REQUEST", message: "Valid Until must be on or after Valid From" });
          if (input.appliesTo === "ticket_type" && !input.ticketTypeId) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a ticket type" });
          if (input.appliesTo === "facility" && !input.facilityTypeId) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a facility" });
          let facilityTypeName: string | null = null;
          if (input.appliesTo === "facility") {
            const facility = await getFacilityType(input.facilityTypeId!);
            if (!facility) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected facility was not found" });
            facilityTypeName = facility.name;
          }
          if (input.appliesTo === "ticket_type") {
            const ticketType = await getTicketType(input.ticketTypeId!);
            if (!ticketType) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected ticket type was not found" });
          }
          const rule = await createPartnerDiscountRule({
            partnerEntityId: input.partnerEntityId, appliesTo: input.appliesTo,
            ticketTypeId: input.appliesTo === "ticket_type" ? input.ticketTypeId : null, facilityTypeId: input.appliesTo === "facility" ? input.facilityTypeId : null, facilityTypeName,
            discountPercentage: input.discountPercentage, validFrom: input.validFrom as any, validUntil: input.validUntil as any, createdBy: ctx.user.id,
          } as any);
          await logActivity(ctx.user.id, "partner_discount_rule.create", "partner_discount_rule", rule.id, JSON.stringify(input));
          return rule;
        }),
        update: configAdminProcedure.input(z.object({ id: z.number().int().positive(), isActive: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
          const rule = await updatePartnerDiscountRule(input.id, { isActive: input.isActive });
          await logActivity(ctx.user.id, "partner_discount_rule.update", "partner_discount_rule", input.id, JSON.stringify(input));
          return rule;
        }),
        delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
          const result = await deletePartnerDiscountRule(input.id);
          await logActivity(ctx.user.id, "partner_discount_rule.delete", "partner_discount_rule", input.id);
          return result;
        }),
      }),
    }),
    // PRD Round 9 follow-up (group discounts, Section 2): tiers now belong
    // to exactly one ticket type, mirroring the Water Park / Other Tickets
    // split already used on the Ticket Desk, with an overlap check so two
    // active tiers for the same type can never cover the same quantity
    // range at once (the finding that surfaced this: two Water Park tiers,
    // 100-500 and 100-1000, both active at 30%, with nothing stopping it).
    discountTiers: router({
      list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional(), ticketTypeId: z.number().int().positive().optional() }).optional()).query(({ input, ctx }) => listTicketDiscountTiers(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)), input?.ticketTypeId)),
      create: configAdminProcedure.input(z.object({ ticketTypeId: z.number().int().positive(), minTickets: z.number().int().min(1), maxTickets: z.number().int().min(1).nullable().optional(), percentage: z.string().regex(/^\d+(\.\d{1,2})?$/) })).mutation(async ({ input, ctx }) => {
        if (input.maxTickets !== null && input.maxTickets !== undefined && input.maxTickets < input.minTickets) throw new TRPCError({ code: "BAD_REQUEST", message: "Maximum tickets must be greater than or equal to the minimum" });
        if (Number(input.percentage) < 0 || Number(input.percentage) > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "Discount percentage must be between 0 and 100" });
        const overlap = await findOverlappingActiveTier(input.ticketTypeId, input.minTickets, input.maxTickets ?? null);
        if (overlap) throw new TRPCError({ code: "BAD_REQUEST", message: `Overlaps the existing ${overlap.minTickets}–${overlap.maxTickets ?? "∞"} tier for this ticket type` });
        const tier = await createTicketDiscountTier({ ticketTypeId: input.ticketTypeId, minTickets: input.minTickets, maxTickets: input.maxTickets ?? null, percentage: input.percentage, createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "ticket_discount.create", "ticket_discount_tier", tier.id, JSON.stringify(input)); return tier;
      }),
      update: configAdminProcedure.input(z.object({ id: z.number().int().positive(), minTickets: z.number().int().min(1).optional(), maxTickets: z.number().int().min(1).nullable().optional(), percentage: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(), isActive: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
        if (input.percentage !== undefined && (Number(input.percentage) < 0 || Number(input.percentage) > 100)) throw new TRPCError({ code: "BAD_REQUEST", message: "Discount percentage must be between 0 and 100" });
        // A range/activation change can only newly overlap another tier, so
        // it's only worth checking when one of those fields is in play.
        if (input.minTickets !== undefined || input.maxTickets !== undefined || input.isActive === true) {
          const existing = await getTicketDiscountTier(input.id);
          if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Discount tier not found" });
          const minTickets = input.minTickets ?? existing.minTickets;
          const maxTickets = input.maxTickets !== undefined ? input.maxTickets : existing.maxTickets;
          const willBeActive = input.isActive ?? existing.isActive;
          if (willBeActive) {
            const overlap = await findOverlappingActiveTier(existing.ticketTypeId, minTickets, maxTickets, existing.id);
            if (overlap) throw new TRPCError({ code: "BAD_REQUEST", message: `Overlaps the existing ${overlap.minTickets}–${overlap.maxTickets ?? "∞"} tier for this ticket type` });
          }
        }
        const tier = await updateTicketDiscountTier(input.id, input as any); if (!tier) throw new TRPCError({ code: "NOT_FOUND", message: "Discount tier not found" });
        await logActivity(ctx.user.id, "ticket_discount.update", "ticket_discount_tier", input.id, JSON.stringify(input)); return tier;
      }),
      delete: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => { const result = await deleteTicketDiscountTier(input.id); await logActivity(ctx.user.id, "ticket_discount.delete", "ticket_discount_tier", input.id); return result; }),
    }),
    // PRD Round 9, Section 5: the preview also reports which ticket types the
    // selected partner actually holds a rule for. A partner selection
    // deliberately replaces the group-discount tier (PRD Round 4, Section 5),
    // so a ticket type with no rule is charged at 0% — the desk needs to see
    // that rather than read it as "the discount didn't apply".
    purchasePreview: protectedProcedure.input(z.object({ lines: z.array(prdLineInput).min(1).max(MAX_TICKETS_PER_PURCHASE), partnerEntityId: z.number().int().positive().optional() })).query(async ({ input }) => {
      const resolved = await resolvePrdPricing(input.lines, input.partnerEntityId);
      return { ...resolved.pricing, partnerEntity: resolved.partnerEntity, partnerDiscountByTicketType: resolved.overrideDiscountByTicketType ?? null };
    }),
    // PRD Round 20, item B9: issuedBy narrows the list to one cashier's
    // purchases (the admin's per-cashier report). A cashier still only ever
    // sees their own, whatever is sent.
    purchaseList: protectedProcedure.input(z.object({ query: z.string().optional(), from: z.string().optional(), to: z.string().optional(), issuedBy: z.number().int().positive().optional() }).optional()).query(({ input, ctx }) => listPrdTicketPurchases(input?.query, input?.from, input?.to, isCashier(ctx.user.role) ? ctx.user.id : input?.issuedBy)),
    purchaseLines: protectedProcedure.input(z.object({ purchaseId: z.number().int().positive() })).query(async ({ input, ctx }) => {
      if (isCashier(ctx.user.role)) assertOwnTransaction(ctx.user, (await getPrdTicketPurchase(input.purchaseId))?.issuedBy);
      return listPrdTicketLines(input.purchaseId);
    }),
    purchaseCreate: protectedProcedure.input(z.object({
      customerId: z.number().int().positive().optional(), customerName: z.string().min(1).optional(), customerPhone: z.string().min(3).optional(),
      customerEmail: z.string().email().optional(), customerNationality: z.string().max(64).optional(), visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      lines: z.array(prdLineInput).min(1).max(MAX_TICKETS_PER_PURCHASE), paymentMethod: z.enum(["cash", "card", "bank", "mixed"]).default("cash"), notes: z.string().max(1000).optional(),
      partnerEntityId: z.number().int().positive().optional(),
      // PRD Round 14, Section 6: only meaningful (and required) when
      // paymentMethod is "mixed" — the exact Cash/Card/Bank split, validated
      // against the resolved total in createPrdTicketPurchase itself since
      // the total isn't known until pricing is resolved here.
      cashAmount: z.string().optional(), cardAmount: z.string().optional(), bankAmount: z.string().optional(),
    }).refine((input) => Boolean(input.customerId || (input.customerName && input.customerPhone)), { message: "Select an existing customer or provide name and phone" })
      .refine((input) => input.paymentMethod !== "mixed" || (input.cashAmount !== undefined && input.cardAmount !== undefined && input.bankAmount !== undefined), { message: "Enter the cash, card, and bank amounts for a mixed payment" })
    ).mutation(async ({ input, ctx }) => {
      const customer = input.customerId ? await getCustomerById(input.customerId) : await createGuest({ fullName: input.customerName!, phone: input.customerPhone!, email: input.customerEmail, nationality: input.customerNationality });
      if (!customer) throw new TRPCError({ code: "NOT_FOUND", message: "Customer record was not found" });
      const resolved = await resolvePrdPricing(input.lines, input.partnerEntityId);
      const result = await createPrdTicketPurchase({
        customerId: customer.id, visitDate: input.visitDate, lines: resolved.lines, discountTiers: resolved.tiers.map((tier) => ({ ...tier, percentage: String(tier.percentage), maxTickets: tier.maxTickets === null ? null : Number(tier.maxTickets) })), fees: resolved.fees, paymentMethod: input.paymentMethod,
        cashAmount: input.cashAmount, cardAmount: input.cardAmount, bankAmount: input.bankAmount,
        notes: input.notes?.trim(), issuedBy: ctx.user.id,
        overrideDiscountByTicketType: resolved.overrideDiscountByTicketType, partnerEntity: resolved.partnerEntity,
      }).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
      const purchaseEntry = await createFinanceEntry({ date: input.visitDate, stream: "aqua_park", type: "revenue", amount: result.purchase.totalAmount, description: `Ticket purchase – ${customer.fullName}`, referenceId: result.purchase.id, referenceType: "prd_ticket_purchase", createdBy: ctx.user.id } as any);
      await refreshEntryVat([purchaseEntry.id]);
      await logActivity(ctx.user.id, "prd_ticket_purchase.issue", "ticket_purchase", result.purchase.id, `${result.lines.map((line) => line.ticketNumber).join(",")}:${result.purchase.totalAmount}`);
      return { ...result, customer };
    }),
    purchaseRefund: protectedProcedure.input(z.object({ purchaseId: z.number().int().positive(), reason: z.string().max(500).optional() })).mutation(async ({ input, ctx }) => {
      if (isCashier(ctx.user.role)) assertOwnTransaction(ctx.user, (await getPrdTicketPurchase(input.purchaseId))?.issuedBy);
      const purchase = await refundPrdTicketPurchase(input.purchaseId, ctx.user.id, input.reason?.trim() || undefined);
      await deleteFinanceEntryByReference("prd_ticket_purchase", input.purchaseId);
      await logActivity(ctx.user.id, "prd_ticket_purchase.refund", "ticket_purchase", input.purchaseId, String(purchase?.totalAmount ?? ""));
      return purchase;
    }),
    // PRD Round 14 (Client feedback, 25/9/2026): a permanent, reusable
    // "Delete" action, offered only once a purchase is already returned —
    // replaces the Return button in place, protected by a confirm dialog on
    // the client.
    purchaseDelete: protectedProcedure.input(z.object({ purchaseId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      if (isCashier(ctx.user.role)) assertOwnTransaction(ctx.user, (await getPrdTicketPurchase(input.purchaseId))?.issuedBy);
      await deletePrdTicketPurchase(input.purchaseId).catch((error: Error) => {
        throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
      });
      await logActivity(ctx.user.id, "prd_ticket_purchase.delete", "ticket_purchase", input.purchaseId);
      return { success: true };
    }),
    list: protectedProcedure.input(z.object({
      from: z.string().optional(), to: z.string().optional(), customerQuery: z.string().optional(),
    }).optional()).query(({ input }) => listSalesTransactions(input?.from, input?.to, input?.customerQuery)),
    public: publicProcedure.input(z.object({ token: z.string().min(16).max(96) })).query(async ({ input, ctx }) => {
      const entry = await getSalesTransactionByToken(input.token);
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "This ticket could not be found" });
      const lines = await listSalesTransactionLines(entry.t.id);
      return {
        ticket: {
          ticketNumber: entry.t.ticketNumber, publicToken: entry.t.publicToken, status: entry.t.status,
          visitDate: entry.t.visitDate, department: entry.t.department, quantity: entry.t.quantity,
          unitPrice: entry.t.unitPrice, baseSubtotal: entry.t.baseSubtotal, feeTotal: entry.t.feeTotal, totalAmount: entry.t.totalAmount,
        },
        lines,
        customer: { fullName: entry.c?.fullName || "Guest" },
        rate: entry.r ? { name: entry.r.name, code: entry.r.code } : null,
        publicUrl: publicTicketUrl(entry.t.publicToken, requestOrigin(ctx.req)),
      };
    }),
    create: protectedProcedure.input(z.object({
      customerId: z.number().optional(), customerName: z.string().min(1).optional(), customerPhone: z.string().min(3).optional(),
      rateId: z.number(), visitDate: z.string(), quantity: z.number().int().min(1),
      paymentMethod: z.enum(["cash", "card", "bank", "mixed"]).default("cash"), notes: z.string().optional(),
    }).refine((value) => Boolean(value.customerId || (value.customerName && value.customerPhone)), {
      message: "Select an existing customer or provide a customer name and phone number",
    })).mutation(async ({ input, ctx }) => {
      const customer = input.customerId
        ? (await searchCustomers()).find((entry: any) => entry.id === input.customerId)
        : await createGuest({ fullName: input.customerName!, phone: input.customerPhone! });
      if (!customer) throw new TRPCError({ code: "NOT_FOUND", message: "Customer record was not found" });
      const selectedRate = await getServiceRate(input.rateId);
      if (!selectedRate?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Selected OMR price is no longer active" });
      const fees = await listApplicableFees("ticket_type", selectedRate.id);
      const pricing = calculateTicketPricing({
        unitPrice: String(selectedRate.unitPrice), quantity: input.quantity, rateName: selectedRate.name, rateCode: selectedRate.code,
        fees: fees.map((fee) => ({ ...fee, value: String(fee.value) })),
      });
      const ticket = await createSalesTransaction({
        customerId: customer.id, rateId: selectedRate.id, visitDate: input.visitDate, department: selectedRate.department,
        quantity: input.quantity, unitPrice: String(selectedRate.unitPrice), baseSubtotal: pricing.baseSubtotal,
        feeTotal: pricing.feeTotal, totalAmount: pricing.totalAmount, lines: pricing.lines as any,
        paymentMethod: input.paymentMethod, notes: input.notes, issuedBy: ctx.user.id,
      });
      const stream = selectedRate.department === "general" ? "extras" : selectedRate.department;
      await createFinanceEntry({
        date: input.visitDate, stream, type: "revenue", amount: pricing.totalAmount,
        description: `Ticket ${ticket.ticketNumber} – ${customer.fullName}`,
        referenceId: ticket.id, referenceType: "sales_ticket", createdBy: ctx.user.id,
      } as any);
      await logActivity(ctx.user.id, "ticket.issue", "sales_transaction", ticket.id, `${ticket.ticketNumber}:${pricing.totalAmount}`);
      return { ticket, lines: pricing.lines, pricing, customer, publicUrl: publicTicketUrl(ticket.publicToken, requestOrigin(ctx.req)) };
    }),
  }),

  gate: router({
    scan: gateProcedure.input(z.object({
      scannedValue: z.string().min(1).max(512),
      requestKey: z.string().min(8).max(96).optional(),
    })).mutation(async ({ input, ctx }) => {
      const publicToken = extractTicketToken(input.scannedValue);
      if (!publicToken) throw new TRPCError({ code: "BAD_REQUEST", message: "Scan a ticket QR code or enter its ticket link" });
      const result = await recordTicketScan({
        scannedValue: input.scannedValue,
        publicToken,
        scannedBy: ctx.user.id,
        requestKey: input.requestKey || randomUUID(),
        // PRD Round 18, item 5.1: "today" is the resort's day (Asia/Muscat).
        today: businessToday(),
      });
      if (!("ticket" in result)) {
        await logActivity(ctx.user.id, "gate.scan", "sales_transaction", undefined, result.reason);
        return { allowed: false, reason: result.reason, ticket: null, customer: null };
      }
      await logActivity(ctx.user.id, "gate.scan", "sales_transaction", result.ticket.id, result.allowed ? "allowed" : result.reason);
      return {
        allowed: result.allowed,
        reason: result.reason || null,
        ticket: {
          ticketNumber: result.ticket.ticketNumber,
          visitDate: result.ticket.visitDate,
          status: result.ticket.status,
        },
        customer: result.customer ? { fullName: result.customer.fullName } : null,
      };
    }),
    recentScans: gateProcedure.query(() => listRecentTicketScans(20)),
  }),

  reservations: router({
    list: protectedProcedure.query(() => listReservations()),
    create: protectedProcedure.input(z.object({
      guestId: z.number(), unitId: z.number(),
      checkIn: z.string(), checkOut: z.string(),
      adults: z.number().int().min(1).default(1),
      children: z.number().int().min(0).default(0),
      ratePerNight: z.string(), totalAmount: z.string(),
      source: z.string().optional(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const existingReservations = await listReservations();
      if (hasReservationOverlap(existingReservations, input.unitId, input.checkIn, input.checkOut)) {
        throw new TRPCError({ code: "CONFLICT", message: "This room already has an active booking on the selected dates" });
      }
      const res = await createReservation({ ...input, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "reservation.create", "reservation", res.id);
      await createFinanceEntry({
        date: input.checkIn, stream: "rooms", type: "revenue",
        amount: input.totalAmount, description: `Reservation #${res.id}`,
        referenceId: res.id, referenceType: "reservation", createdBy: ctx.user.id,
      } as any);
      return res;
    }),
    updateStatus: protectedProcedure.input(z.object({
      id: z.number(), status: z.enum(["pending", "confirmed", "checked_in", "checked_out", "cancelled"]),
    })).mutation(async ({ input, ctx }) => {
      await updateReservationStatus(input.id, input.status);
      await logActivity(ctx.user.id, "reservation.status", "reservation", input.id, input.status);
    }),
  }),

  aquaPark: router({
    getCapacity: protectedProcedure.input(z.object({ date: z.string() })).query(({ input }) => getAquaCapacity(input.date)),
    setCapacity: managerProcedure.input(z.object({ date: z.string(), maxCapacity: z.number().int().min(1) }))
      .mutation(async ({ input, ctx }) => {
        await setAquaCapacity(input.date, input.maxCapacity, ctx.user.id);
        await logActivity(ctx.user.id, "aqua.capacity.set", "aqua_capacity", undefined, `${input.date}:${input.maxCapacity}`);
      }),
    listTickets: protectedProcedure.input(z.object({ date: z.string() })).query(({ input }) => listAquaTickets(input.date)),
    issueTicket: protectedProcedure.input(z.object({
      date: z.string(), guestName: z.string().min(1),
      quantity: z.number().int().min(1),
      pricePerTicket: z.string(), totalAmount: z.string(),
      ticketType: z.enum(["adult", "child", "group"]).default("adult"),
    })).mutation(async ({ input, ctx }) => {
      const capacity = await getAquaCapacity(input.date);
      const issued = await listAquaTickets(input.date);
      const bookedQuantity = issued.reduce((sum: number, ticket: any) => sum + Number(ticket.quantity), 0);
      const maxCapacity = Number(capacity?.maxCapacity ?? 150);
      if (!canIssueAquaTickets(maxCapacity, bookedQuantity, input.quantity)) {
        throw new TRPCError({ code: "CONFLICT", message: `Only ${remainingAquaCapacity(maxCapacity, bookedQuantity)} aqua-park places remain for this date` });
      }
      const ticket = await createAquaTicket({ ...input, issuedBy: ctx.user.id } as any);
      await createFinanceEntry({
        date: input.date, stream: "aqua_park", type: "revenue",
        amount: input.totalAmount, description: `Ticket #${ticket.id} – ${input.guestName}`,
        referenceId: ticket.id, referenceType: "aqua_ticket", createdBy: ctx.user.id,
      } as any);
      await logActivity(ctx.user.id, "aqua.ticket.issue", "aqua_ticket", ticket.id);
      return ticket;
    }),
    recordEntry: protectedProcedure.input(z.object({ ticketId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await recordEntry(input.ticketId);
        await logActivity(ctx.user.id, "aqua.entry", "aqua_ticket", input.ticketId);
      }),
  }),

  housekeeping: router({
    list: protectedProcedure.query(() => listHousekeepingTasks()),
    create: protectedProcedure.input(z.object({
      unitId: z.number(), assignedTo: z.number().optional(),
      taskType: z.enum(["turnover", "daily", "deep_clean", "inspection"]).default("turnover"),
      roomStatus: z.enum(["clean", "dirty", "inspected", "out_of_order"]).default("dirty"),
      notes: z.string().optional(), scheduledFor: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const task = await createHousekeepingTask({ ...input, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "housekeeping.create", "housekeeping_task", task.id);
      return task;
    }),
    update: protectedProcedure.input(z.object({
      id: z.number(),
      status: z.enum(["pending", "in_progress", "done"]).optional(),
      roomStatus: z.enum(["clean", "dirty", "inspected", "out_of_order"]).optional(),
      notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      const updateData: any = { ...data };
      if (data.status === "done") updateData.completedAt = new Date();
      await updateHousekeepingTask(id, updateData);
      await logActivity(ctx.user.id, "housekeeping.update", "housekeeping_task", id, JSON.stringify(data));
    }),
  }),

  maintenance: router({
    list: protectedProcedure.query(() => listMaintenanceRequests()),
    create: protectedProcedure.input(z.object({
      title: z.string().min(1), description: z.string().optional(),
      location: z.string().optional(), unitId: z.number().optional(),
      priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
    })).mutation(async ({ input, ctx }) => {
      const req = await createMaintenanceRequest({ ...input, reportedBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "maintenance.create", "maintenance_request", req.id, input.title);
      return req;
    }),
    update: managerProcedure.input(z.object({
      id: z.number(),
      status: z.enum(["open", "assigned", "in_progress", "resolved", "closed"]).optional(),
      assignedTo: z.number().optional(),
      priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      const updateData: any = { ...data };
      if (data.status === "resolved") updateData.resolvedAt = new Date();
      await updateMaintenanceRequest(id, updateData);
      await logActivity(ctx.user.id, "maintenance.update", "maintenance_request", id, JSON.stringify(data));
    }),
  }),

  inventory: router({
    list: protectedProcedure.query(() => listInventory()),
    create: managerProcedure.input(z.object({
      sku: z.string().min(1), name: z.string().min(1),
      category: z.enum(["fnb", "housekeeping", "aqua_park", "maintenance", "general"]).default("general"),
      quantityOnHand: z.string().default("0"),
      lowStockThreshold: z.string().default("10"),
      unit: z.string().default("unit"), supplier: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const item = await createInventoryItem(input as any);
      await logActivity(ctx.user.id, "inventory.create", "inventory_item", item.id, input.sku);
      return item;
    }),
    update: protectedProcedure.input(z.object({
      id: z.number(), quantityOnHand: z.string().optional(),
      lowStockThreshold: z.string().optional(), supplier: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      await updateInventoryItem(id, data as any);
      await logActivity(ctx.user.id, "inventory.update", "inventory_item", id);
    }),
  }),

  staff: router({
    list: protectedProcedure.query(() => listStaff()),
    create: managerProcedure.input(z.object({
      fullName: z.string().min(1), position: z.string().optional(),
      department: z.enum(["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management"]).default("front_office"),
      phone: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const profile = await createStaffProfile(input as any);
      await logActivity(ctx.user.id, "staff.create", "staff_profile", profile.id, input.fullName);
      return profile;
    }),
    listShifts: protectedProcedure.query(() => listShifts()),
    createShift: managerProcedure.input(z.object({
      staffId: z.number(), department: z.string().optional(),
      startTime: z.string(), endTime: z.string(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const shift = await createShift({
        ...input,
        startTime: new Date(input.startTime),
        endTime: new Date(input.endTime),
      } as any);
      await logActivity(ctx.user.id, "shift.create", "staff_shift", shift.id);
      return shift;
    }),
    listAttendance: managerProcedure.input(z.object({ workDate: z.string().optional() }).optional())
      .query(({ input }) => listAttendance(input?.workDate)),
    recordAttendance: managerProcedure.input(z.object({
      staffId: z.number(), workDate: z.string(),
      status: z.enum(["present", "late", "absent", "leave"]).default("present"),
      clockInAt: z.string().optional(), clockOutAt: z.string().optional(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const record = await recordAttendance({
        ...input,
        workDate: input.workDate as any,
        clockInAt: input.clockInAt ? new Date(input.clockInAt) : undefined,
        clockOutAt: input.clockOutAt ? new Date(input.clockOutAt) : undefined,
        recordedBy: ctx.user.id,
      } as any);
      await logActivity(ctx.user.id, "attendance.record", "staff_attendance", record.id, `${input.staffId}:${input.workDate}:${input.status}`);
      return record;
    }),
    listLeaveRequests: managerProcedure.query(() => listLeaveRequests()),
    createLeaveRequest: managerProcedure.input(z.object({
      staffId: z.number(), leaveType: z.enum(["annual", "sick", "unpaid", "other"]).default("annual"),
      startDate: z.string(), endDate: z.string(), notes: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      if (!isValidDateRange(input.startDate, input.endDate)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Leave end date must be on or after the start date" });
      }
      const request = await createLeaveRequest({ ...input, startDate: input.startDate as any, endDate: input.endDate as any } as any);
      await logActivity(ctx.user.id, "leave.request", "staff_leave_request", request.id, `${input.staffId}:${input.startDate}-${input.endDate}`);
      return request;
    }),
    reviewLeaveRequest: managerProcedure.input(z.object({
      id: z.number(), status: z.enum(["approved", "rejected", "cancelled"]),
    })).mutation(async ({ input, ctx }) => {
      await reviewLeaveRequest(input.id, input.status, ctx.user.id);
      await logActivity(ctx.user.id, "leave.review", "staff_leave_request", input.id, input.status);
    }),
    listTasks: protectedProcedure.query(() => listDailyTasks()),
    createTask: managerProcedure.input(z.object({
      title: z.string().min(1), description: z.string().optional(),
      assignedTo: z.number().optional(), department: z.string().optional(),
      priority: z.enum(["low", "medium", "high"]).default("medium"),
      dueDate: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const task = await createDailyTask({ ...input, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "task.create", "daily_task", task.id, input.title);
      return task;
    }),
    updateTask: protectedProcedure.input(z.object({
      id: z.number(), status: z.enum(["pending", "in_progress", "done"]).optional(),
    })).mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      const updateData: any = { ...data };
      if (data.status === "done") updateData.completedAt = new Date();
      await updateDailyTask(id, updateData);
      await logActivity(ctx.user.id, "task.update", "daily_task", id, JSON.stringify(data));
    }),
  }),

  finance: router({
    list: managerProcedure.input(z.object({
      from: z.string().optional(), to: z.string().optional(), stream: z.string().optional(), descriptionPrefix: z.string().optional(),
    })).query(({ input }) => listFinanceEntries(input.from, input.to, input.stream, input.descriptionPrefix)),
    // PRD Round 20, item B8: the Revenue Report's Cash / Card / Bank split.
    revenueByPaymentMethod: managerProcedure.input(z.object({ from: dateInput, to: dateInput }))
      .query(({ input }) => getRevenueByPaymentMethod(input.from, input.to)),
    create: managerProcedure.input(z.object({
      date: z.string(), stream: z.enum(["rooms", "aqua_park", "fnb", "extras"]),
      type: z.enum(["revenue", "expense"]).default("revenue"),
      amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
      description: z.string().max(512).optional(),
    })).mutation(async ({ input, ctx }) => {
      const entry = await createFinanceEntry({ ...input, createdBy: ctx.user.id } as any);
      await logActivity(ctx.user.id, "finance.create", "finance_entry", entry.id, `${input.stream}:${input.amount}`);
      return entry;
    }),
    // Only for manually created entries (no referenceType) — ticket- and
    // reservation-derived finance entries must stay in sync with their
    // source record, so they're never deletable through this endpoint.
    delete: configAdminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const entry = await getFinanceEntry(input.id);
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Finance entry was not found" });
      if (entry.referenceType) throw new TRPCError({ code: "BAD_REQUEST", message: "This entry is linked to a ticket or reservation and cannot be removed here" });
      await deleteFinanceEntry(input.id);
      await logActivity(ctx.user.id, "finance.delete", "finance_entry", input.id);
    }),
    summary: managerProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => getRevenueSummary(input.from, input.to)),
    // PRD Round 9, Section 11: the breakdown behind the combined Tickets total.
    // PRD Round 20, item A4: also feeds the Comprehensive Operations Report,
    // which the Accountant (staff) prints too.
    ticketRevenueByType: financeProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => summariseTicketRevenueByType({ from: input.from, to: input.to })),
    // PRD Round 15, Section 7.2: the Facility Type equivalent.
    facilityRevenueByType: managerProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => summariseFacilityRevenueByType({ from: input.from, to: input.to })),
    // PRD Round 15, Section 7.1: the live Ticket Type + Facility Type list
    // offered when recording a manual Revenue transaction.
    // PRD Round 16, item 4: every transaction with a Balance still owed.
    // PRD Round 16, item 2: one category's transactions, sub-categories included.
    categoryReport: managerProcedure.input(z.object({ kind: z.enum(["expense", "revenue", "asset"]), categoryId: z.number().int().positive(), from: z.string().optional(), to: z.string().optional() }))
      .query(({ input }) => getCategoryReport(input.kind, input.categoryId, input.from, input.to)),
    payables: financeProcedure.query(() => listPayables()),
    // Raises (or lowers) only the Paid amount of one transaction — Finance
    // staff can settle a payable without full edit rights to the record.
    // Records one payment against an outstanding Balance. The settlement
    // date is captured automatically (today, Oman time) and is the date Cash
    // Flow counts this payment on — never the transaction's original date.
    settlePayable: financeProcedure.input(z.object({
      type: z.enum(["expense", "revenue", "asset"]), id: z.number().int().positive(),
      amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
      // PRD Round 17, item 5.1: the ledger this payment moved through.
      paymentAccount: paymentAccountInput,
    })).mutation(async ({ input, ctx }) => {
      try {
        const result = await recordSettlement(input.type, input.id, input.amount, ctx.user.id, input.paymentAccount);
        await logActivity(ctx.user.id, `${input.type}.settle`, `${input.type}_record`, input.id, `paid ${input.amount} on ${result.settlementDate} / balance ${result.balanceAmount}`);
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Payment could not be recorded";
        throw new TRPCError({ code: message === "Transaction was not found" ? "NOT_FOUND" : "BAD_REQUEST", message });
      }
    }),
    payableSettlements: financeProcedure.input(z.object({ type: z.enum(["expense", "revenue", "asset"]), id: z.number().int().positive() }))
      .query(({ input }) => listSettlementsFor(input.type, input.id)),
    // PRD Round 16, items 6/7/10: Cash Flow status (Finance Reports) plus the
    // Admin's opening balance / manual adjustments (Commercial Settings).
    cashFlow: router({
      status: managerProcedure.input(z.object({ from: z.string(), to: z.string() })).query(async ({ input }) => {
        // PRD Round 18, item 8.3: the Tax Account (VAT owed to the authority)
        // as a line next to Payable — money held that is not the resort's own.
        const [status, taxAccount] = await Promise.all([getCashFlowStatus(input.from, input.to), getTaxAccount(input.to, input.from)]);
        return { ...status, taxAccount };
      }),
      adjustments: configAdminProcedure.query(() => listCashFlowAdjustments()),
      adjust: configAdminProcedure.input(z.object({
        businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), type: z.enum(["opening", "add", "deduct"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
        account: paymentAccountInput,
      })).mutation(async ({ input, ctx }) => {
        const adjustment = await createCashFlowAdjustment({ ...input, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "cash_flow.adjust", "cash_flow_adjustment", adjustment.id, `${input.type}:${input.amount}`);
        return adjustment;
      }),
      removeAdjustment: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        await deleteCashFlowAdjustment(input.id);
        await logActivity(ctx.user.id, "cash_flow.adjustment_delete", "cash_flow_adjustment", input.id);
      }),
    }),
    revenueCategoryOptionsForRecording: financeProcedure.query(() => listRevenueCategoryOptionsForRecording()),
    occupancy: managerProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => getOccupancyStats(input.from, input.to)),
    aquaAttendance: managerProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => getAquaAttendance(input.from, input.to)),
    workbookImports: managerProcedure.query(() => listWorkbookImports()),
    createImport: managerProcedure.input(z.object({
      fileName: z.string(), rowsImported: z.number().int().min(0),
      mapping: z.string().optional(), fileKey: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      return createWorkbookImport({ ...input, importedBy: ctx.user.id });
    }),
    settlements: router({
      list: managerProcedure.query(() => listDailySettlements()),
      save: managerProcedure.input(z.object({
        businessDate: z.string(), department: z.enum(["aqua_park", "rooms", "fnb", "events", "general"]),
        expectedAmount: z.string(), cashAmount: z.string(), bankAmount: z.string(), cardAmount: z.string(), bankCharges: z.string(), notes: z.string().optional(),
      })).mutation(async ({ input, ctx }) => {
        const settlement = await saveDailySettlement({ ...input, businessDate: input.businessDate as any, submittedBy: ctx.user.id, status: "submitted" } as any);
        await logActivity(ctx.user.id, "settlement.submit", "daily_settlement", settlement.id, `${input.businessDate}:${input.department}`);
        return settlement;
      }),
      approve: managerProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
        await reviewDailySettlement(input.id, ctx.user.id);
        await logActivity(ctx.user.id, "settlement.approve", "daily_settlement", input.id);
      }),
    }),
    expenseCategories: router({
      list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
        .query(({ input, ctx }) => listExpenseCategories(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
      create: configAdminProcedure.input(z.object({ name: z.string().min(1), code: z.string().min(2).max(32), parentId: z.number().int().positive().nullable().optional() }))
        .mutation(async ({ input, ctx }) => {
          await assertValidCategoryParent("expense", undefined, input.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
          const category = await createExpenseCategory({ ...input, parentId: input.parentId ?? null, createdBy: ctx.user.id });
          await logActivity(ctx.user.id, "expense_category.create", "expense_category", category.id, input.code);
          return category;
        }),
      update: configAdminProcedure.input(z.object({
        id: z.number(), name: z.string().min(1).optional(), code: z.string().min(2).max(32).optional(), isActive: z.boolean().optional(),
        parentId: z.number().int().positive().nullable().optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        await assertValidCategoryParent("expense", id, data.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        const category = await updateExpenseCategory(id, data);
        await logActivity(ctx.user.id, "expense_category.update", "expense_category", id, JSON.stringify(data));
        return category;
      }),
      delete: configAdminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
        const result = await deleteExpenseCategory(input.id);
        await logActivity(ctx.user.id, "expense_category.delete", "expense_category", input.id, result.deactivated ? "retired" : "deleted");
        return result;
      }),
    }),
    expenses: router({
      list: financeProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional(), descriptionPrefix: z.string().optional() }).optional())
        .query(async ({ input }) => withAttachments("expense", await listExpenseRecords(input?.from, input?.to, input?.descriptionPrefix))),
      create: financeProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        payee: z.string().optional(), description: z.string().min(1),
        receiptNumber: z.string().max(64).optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: paymentAccountInput,
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
        department: z.enum(["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management", "general"]).default("general"),
      })).mutation(async ({ input, ctx }) => {
        const paidBalance = resolvePaidBalance(input.amount, input.paidAmount);
        const category = await getExpenseCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active expense category" });
        const stream = input.department === "aqua_park" || input.department === "fnb" ? input.department : "extras";
        const financeEntry = await createFinanceEntry({
          date: input.businessDate, stream, type: "expense", amount: input.amount,
          description: input.description, referenceType: "expense_record", createdBy: ctx.user.id,
        } as any);
        const { attachments: attachmentFiles, ...expenseInput } = input;
        const expense = await createExpenseRecord({
          ...expenseInput, ...paidBalance, businessDate: input.businessDate as any, categoryName: category.name,
          financeEntryId: financeEntry.id, createdBy: ctx.user.id,
        } as any);
        await saveEntryAttachments("expense", expense.id, attachmentFiles, ctx.user.id);
        await logActivity(ctx.user.id, "expense.create", "expense_record", expense.id, `${category.code}:${input.amount}`);
        return { ...expense, attachments: await listAttachmentsForEntry("expense", expense.id) };
      }),
      update: ledgerEditorProcedure.input(z.object({
        id: z.number(), businessDate: z.string().optional(), categoryId: z.number().optional(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals").optional(),
        payee: z.string().optional(), description: z.string().min(1).optional(), receiptNumber: z.string().max(64).optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: z.enum(["cash", "bank"]).optional(),
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional(),
        department: z.enum(["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management", "general"]).optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, categoryId, attachments: attachmentFiles, paidAmount, reason: amendReason, confirmSettledPeriod, ...data } = input;
        const existing = await getExpenseRecord(id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Expense record was not found" });
        await guardSettledPeriod([existing.businessDate, data.businessDate], confirmSettledPeriod);
        Object.assign(data, resolvePaidBalance(data.amount ?? String(existing.amount), paidAmount, existing as any));
        await assertPaidCoversSettlements("expense", id, (data as any).paidAmount);
        const category = categoryId ? await getExpenseCategory(categoryId) : undefined;
        if (categoryId && !category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active expense category" });
        await updateExpenseRecord(id, { ...data, ...(category ? { categoryId, categoryName: category.name } : {}) } as any);
        if (existing.financeEntryId) {
          const department = data.department ?? existing.department;
          const stream = department === "aqua_park" || department === "fnb" ? department : "extras";
          await updateFinanceEntry(existing.financeEntryId, {
            date: (data.businessDate ?? existing.businessDate) as any, amount: data.amount ?? existing.amount,
            description: data.description ?? existing.description, stream,
          } as any);
        }
        await saveEntryAttachments("expense", id, attachmentFiles, ctx.user.id);
        await auditLedgerAmend("expense", existing, await getExpenseRecord(id), amendReason, ctx.user.id);
        await logActivity(ctx.user.id, "expense.update", "expense_record", id, JSON.stringify(data));
      }),
      // PRD Round 18, item 4.4: Manager, Admin, Super Admin and Accountant
      // can delete; the complete original record goes into the audit trail
      // first, then the transaction leaves every total.
      delete: ledgerEditorProcedure.input(z.object({ id: z.number(), reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
        const existing = await getExpenseRecord(input.id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Expense record was not found" });
        await guardSettledPeriod([existing.businessDate], input.confirmSettledPeriod);
        await auditLedgerDelete("expense", existing, input.reason, ctx.user.id);
        // A petty cash spend's expense goes together with the spend, so the
        // custodian's balance stops counting it too.
        const spend = await findPettyCashSpendForExpense(input.id);
        if (spend) {
          await deletePettyCashSpendWithExpense(spend.id);
          await deleteFinanceSettlementsFor("expense", input.id);
          await logActivity(ctx.user.id, "expense.delete", "expense_record", input.id, `petty cash spend ${spend.id}`);
          return;
        }
        await deleteExpenseRecord(input.id);
        if (existing.financeEntryId) await deleteFinanceEntry(existing.financeEntryId);
        await logActivity(ctx.user.id, "expense.delete", "expense_record", input.id);
      }),
    }),
    revenueCategories: router({
      list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
        .query(({ input, ctx }) => listRevenueCategories(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
      create: configAdminProcedure.input(z.object({ name: z.string().min(1), code: z.string().min(2).max(32), parentId: z.number().int().positive().nullable().optional() }))
        .mutation(async ({ input, ctx }) => {
          await assertValidCategoryParent("revenue", undefined, input.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
          const category = await createRevenueCategory({ ...input, parentId: input.parentId ?? null, createdBy: ctx.user.id });
          await logActivity(ctx.user.id, "revenue_category.create", "revenue_category", category.id, input.code);
          return category;
        }),
      update: configAdminProcedure.input(z.object({
        id: z.number(), name: z.string().min(1).optional(), code: z.string().min(2).max(32).optional(), isActive: z.boolean().optional(),
        parentId: z.number().int().positive().nullable().optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        await assertValidCategoryParent("revenue", id, data.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        const category = await updateRevenueCategory(id, data);
        await logActivity(ctx.user.id, "revenue_category.update", "revenue_category", id, JSON.stringify(data));
        return category;
      }),
      delete: configAdminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
        const result = await deleteRevenueCategory(input.id);
        await logActivity(ctx.user.id, "revenue_category.delete", "revenue_category", input.id, result.deactivated ? "retired" : "deleted");
        return result;
      }),
    }),
    // PRD Round 18, items 4.4 / 4.6: General Ledger corrections. Finance roles
    // only (never Cashier); every action is written to the audit trail.
    // PRD Round 18, Section 8: Tax Account (VAT).
    vat: router({
      settings: financeProcedure.query(() => getVatSettings()),
      updateSettings: configAdminProcedure.input(z.object({ vatRatePercent: z.string().regex(/^\d{1,2}(\.\d{1,2})?$/), vatPeriodStartMonth: z.number().int().min(1).max(12) }))
        .mutation(async ({ input, ctx }) => { await updateVatSettings(input, ctx.user.id); await logActivity(ctx.user.id, "vat.settings", "system_settings", 1, JSON.stringify(input)); }),
      account: financeProcedure.input(z.object({ asAt: dateInput, from: dateInput.optional() })).query(({ input }) => getTaxAccount(input.asAt, input.from)),
      periods: financeProcedure.query(() => listVatPeriods()),
      report: financeProcedure.input(z.object({ from: dateInput, to: dateInput })).query(({ input }) => getVatReport(input.from, input.to)),
      payments: financeProcedure.input(z.object({ from: dateInput.optional(), to: dateInput.optional() }).optional()).query(({ input }) => listVatPayments(input?.from, input?.to)),
      categoryCarriesVat: financeProcedure.input(z.object({ categoryId: z.number().int().positive() })).query(({ input }) => revenueCategoryCarriesVat(input.categoryId)),
      recordPayment: ledgerEditorProcedure.input(z.object({
        businessDate: dateInput, fromAccount: z.enum(["cash", "bank"]), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        periodFrom: dateInput, periodTo: dateInput, reason: z.string().max(500).default(""),
      })).mutation(async ({ input, ctx }) => {
        const movement = await recordVatPayment({ ...input, userId: ctx.user.id }).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        await logActivity(ctx.user.id, "vat.payment", "account_movement", movement.id, `${input.fromAccount}:${input.amount}`);
        return movement;
      }),
      // 8.7: settling is for the finance roles; reopening a settled period
      // is an Admin decision.
      settleThrough: ledgerEditorProcedure.input(z.object({ through: dateInput, reason: z.string().max(500).optional() }))
        .mutation(async ({ input, ctx }) => { await setVatSettledThrough(input.through, ctx.user.id, input.reason); }),
      reopen: configAdminProcedure.input(z.object({ reason: z.string().min(3).max(500) }))
        .mutation(async ({ input, ctx }) => { await setVatSettledThrough(null, ctx.user.id, input.reason); }),
      // 8.4: the migration of the existing transactions. Super Admin only.
      migrationPlan: superAdminProcedure.query(async () => {
        const plan = await planVatMigration();
        return { ...plan, lastRun: await getLastVatMigrationRun() };
      }),
      items: financeProcedure.query(() => listVatItemConfiguration()),
      // Section 9: read-only verification of the data (per day, consistency
      // across screens, orphaned records).
      verifyData: superAdminProcedure.input(z.object({ days: z.array(dateInput).max(31).optional() }).optional()).query(({ input }) => verifyData({ days: input?.days })),
      applyMigration: superAdminProcedure.input(z.object({ confirmBackup: z.literal(true) })).mutation(async ({ input, ctx }) => {
        const result = await applyVatMigration(ctx.user.id, input.confirmBackup).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        await logActivity(ctx.user.id, result.applied ? "vat.migration_applied" : "vat.migration_failed", "system_settings", 1, String(result.totalVat));
        return result;
      }),
      rollbackMigration: superAdminProcedure.input(z.object({ reason: z.string().min(3).max(500) })).mutation(async ({ input, ctx }) => {
        const result = await rollbackVatMigration(ctx.user.id, input.reason);
        await logActivity(ctx.user.id, "vat.migration_rolled_back", "system_settings", 1, input.reason);
        return result;
      }),
    }),
    corrections: router({
      changePaymentMethod: ledgerEditorProcedure.input(z.object({
        target: z.enum(["ticket", "facility", "revenue", "expense", "asset"]), id: z.number().int().positive(),
        method: z.enum(["cash", "card", "bank", "mixed"]), cashAmount: z.string().optional(), cardAmount: z.string().optional(), bankAmount: z.string().optional(),
        reason: z.string().trim().min(3, "Enter a reason for the change").max(500), confirmSettledPeriod: z.boolean().optional(),
      })).mutation(async ({ input, ctx }) => {
        try {
          return await changePaymentMethod({ ...input, userId: ctx.user.id });
        } catch (error) {
          if (error instanceof SettledPeriodError) throw new TRPCError({ code: "PRECONDITION_FAILED", message: error.message });
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The payment method could not be changed" });
        }
      }),
      // Deleting a ticket- or facility-derived ledger row voids the sale
      // itself (the ticket purchase is returned / the booking cancelled), so
      // its revenue — and its VAT — stop counting everywhere at once.
      voidSale: ledgerEditorProcedure.input(z.object({
        kind: z.enum(["ticket", "facility"]), id: z.number().int().positive(),
        reason: z.string().trim().min(3, "Enter a reason").max(500), confirmSettledPeriod: z.boolean().optional(),
      })).mutation(async ({ input, ctx }) => {
        if (input.kind === "ticket") {
          const purchase = await getPrdTicketPurchase(input.id);
          if (!purchase) throw new TRPCError({ code: "NOT_FOUND", message: "Ticket purchase was not found" });
          if (purchase.status === "refunded") throw new TRPCError({ code: "BAD_REQUEST", message: "This purchase was already returned" });
          await guardSettledPeriod([purchase.visitDate], input.confirmSettledPeriod);
          const lines = await listPrdTicketLines(input.id);
          await refundPrdTicketPurchase(input.id, ctx.user.id, `Voided from General Ledger: ${input.reason}`);
          await deleteFinanceEntryByReference("prd_ticket_purchase", input.id);
          await writeFinanceAudit({ action: "void_ticket_sale", recordType: "ticket_purchase", recordId: input.id, reference: (lines as any[]).map((line) => line.ticketNumber).join(", ").slice(0, 255), amount: purchase.totalAmount, oldValues: { purchase, lines }, newValues: { status: "refunded" }, reason: input.reason, businessDate: String(purchase.visitDate instanceof Date ? purchase.visitDate.toISOString() : purchase.visitDate).slice(0, 10), userId: ctx.user.id });
          await logActivity(ctx.user.id, "prd_ticket_purchase.void", "ticket_purchase", input.id, input.reason);
          return { success: true };
        }
        const booking = await getFacilityBooking(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Facility booking was not found" });
        if (booking.status === "cancelled") throw new TRPCError({ code: "BAD_REQUEST", message: "This booking was already cancelled" });
        await guardSettledPeriod([booking.bookingDate, booking.paidAt], input.confirmSettledPeriod);
        await cancelFacilityBooking(input.id, ctx.user.id, `Voided from General Ledger: ${input.reason}`);
        await writeFinanceAudit({ action: "void_facility_booking", recordType: "facility_booking", recordId: input.id, reference: `${booking.facilityTypeName} #${booking.id}`, amount: booking.totalAmount, oldValues: { booking }, newValues: { status: "cancelled" }, reason: input.reason, businessDate: String(booking.bookingDate instanceof Date ? booking.bookingDate.toISOString() : booking.bookingDate).slice(0, 10), userId: ctx.user.id });
        await logActivity(ctx.user.id, "facility_booking.void", "facility_booking", input.id, input.reason);
        return { success: true };
      }),
      balances: ledgerEditorProcedure.input(z.object({ asAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })).query(({ input }) => getAccountBalancesAsAt(input.asAt)),
      // PRD Round 20, item C2: the counted Cash and Bank balances, set once
      // by the Accountant at a start date of today or later. Also read by the
      // top-up pop-up (whose roles are all finance roles) to know whether to
      // ask for the source account.
      startingBalances: ledgerEditorProcedure.query(async () => {
        const starting = await getAccountStartingBalances();
        return { starting, fundingActive: topUpFundingActive(starting, businessToday()), today: businessToday() };
      }),
      setStartingBalances: ledgerEditorProcedure.input(z.object({
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid start date"),
        cash: z.string().trim().regex(/^\d+(\.\d{1,3})?$/, "Enter the Cash balance with up to three decimals"),
        bank: z.string().trim().regex(/^\d+(\.\d{1,3})?$/, "Enter the Bank balance with up to three decimals"),
      })).mutation(async ({ input, ctx }) => {
        let saved: Awaited<ReturnType<typeof setAccountStartingBalances>>;
        try { saved = await setAccountStartingBalances({ ...input, createdBy: ctx.user.id }); }
        catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The starting balances could not be saved" }); }
        await writeFinanceAudit({
          action: "starting_balances", recordType: "account_starting_balances", reference: `Cash ${saved.cash.toFixed(3)} · Bank ${saved.bank.toFixed(3)} from ${saved.startDate}`,
          amount: saved.cash + saved.bank, oldValues: { recordedBeforeStartDate: saved.recordedBefore }, newValues: { startDate: saved.startDate, cash: saved.cash, bank: saved.bank },
          reason: "Starting balances (counted) set once", businessDate: saved.startDate, userId: ctx.user.id,
        });
        await logActivity(ctx.user.id, "cash_flow.starting_balances", "account_starting_balances", undefined, `cash:${saved.cash.toFixed(3)} bank:${saved.bank.toFixed(3)} from:${saved.startDate}`);
        return saved;
      }),
      transfer: ledgerEditorProcedure.input(z.object({
        businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fromAccount: z.enum(["cash", "bank"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), reason: z.string().trim().min(3, "Enter a reason").max(500),
      })).mutation(async ({ input, ctx }) => {
        try { return await createAccountTransfer({ ...input, userId: ctx.user.id }); }
        catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The transfer could not be recorded" }); }
      }),
      adjust: ledgerEditorProcedure.input(z.object({
        businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), account: z.enum(["cash", "bank"]), direction: z.enum(["increase", "decrease"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), category: z.enum(ADJUSTMENT_CATEGORIES),
        reason: z.string().trim().min(3, "Enter a reason").max(500),
      })).mutation(async ({ input, ctx }) => {
        try { return await createAccountAdjustment({ ...input, userId: ctx.user.id }); }
        catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The adjustment could not be recorded" }); }
      }),
      movements: ledgerEditorProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional()).query(({ input }) => listAccountMovements(input?.from, input?.to)),
      // 4.6.4: the audit report. Read-only; there is no edit or delete.
      auditReport: ledgerEditorProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional(), userId: z.number().int().positive().optional(), action: z.string().max(40).optional() }).optional())
        .query(({ input }) => listFinanceAudit(input ?? {})),
      auditUsers: ledgerEditorProcedure.query(async () => (await listUsers()).map((user) => ({ id: user.id, name: user.name || user.username }))),
    }),
    // PRD Round 18, items 4.1 / 4.3: the General Ledger's Revenue listing —
    // ticket sales, facility bookings and manual revenue, each once.
    revenueLedger: financeProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const rows = await listRevenueLedger(input?.from, input?.to);
        const manualIds = rows.filter((row) => row.id && !row.readOnly).map((row) => row.id!) as number[];
        const attachments = await listAttachmentsForEntries("revenue", manualIds);
        return rows.map((row) => ({ ...row, attachments: row.id && !row.readOnly ? attachments.filter((attachment) => attachment.entryId === row.id) : [] }));
      }),
    revenues: router({
      list: financeProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(async ({ input }) => withAttachments("revenue", await listRevenueRecords(input?.from, input?.to))),
      create: financeProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        source: z.string().max(128).optional(), description: z.string().min(1),
        receiptNumber: z.string().max(64).optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: paymentAccountInput,
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        // PRD Round 18, Section 8: whether the amount includes VAT (omitted =
        // whether the category carries VAT).
        includesVat: z.boolean().optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
      })).mutation(async ({ input, ctx }) => {
        const paidBalance = resolvePaidBalance(input.amount, input.paidAmount);
        const category = await getRevenueCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active revenue category" });
        const financeEntry = await createFinanceEntry({
          date: input.businessDate, stream: "extras", type: "revenue", amount: input.amount,
          description: input.description, referenceType: "revenue_record", createdBy: ctx.user.id,
        } as any);
        const { attachments: attachmentFiles, includesVat, ...revenueInput } = input;
        const revenue = await createRevenueRecord({
          ...revenueInput, ...paidBalance, businessDate: input.businessDate as any, categoryName: category.name,
          financeEntryId: financeEntry.id, createdBy: ctx.user.id,
        } as any);
        await refreshEntryVat([financeEntry.id], includesVat);
        await saveEntryAttachments("revenue", revenue.id, attachmentFiles, ctx.user.id);
        await logActivity(ctx.user.id, "revenue.create", "revenue_record", revenue.id, `${category.code}:${input.amount}`);
        return { ...revenue, attachments: await listAttachmentsForEntry("revenue", revenue.id) };
      }),
      update: ledgerEditorProcedure.input(z.object({
        id: z.number(), businessDate: z.string().optional(), categoryId: z.number().optional(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals").optional(),
        source: z.string().max(128).optional(), description: z.string().min(1).optional(), receiptNumber: z.string().max(64).optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: z.enum(["cash", "bank"]).optional(),
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional(),
        includesVat: z.boolean().optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, categoryId, attachments: attachmentFiles, paidAmount, reason: amendReason, confirmSettledPeriod, includesVat, ...data } = input;
        const existing = await getRevenueRecord(id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Revenue record was not found" });
        await guardSettledPeriod([existing.businessDate, data.businessDate], confirmSettledPeriod);
        Object.assign(data, resolvePaidBalance(data.amount ?? String(existing.amount), paidAmount, existing as any));
        await assertPaidCoversSettlements("revenue", id, (data as any).paidAmount);
        const category = categoryId ? await getRevenueCategory(categoryId) : undefined;
        if (categoryId && !category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active revenue category" });
        await updateRevenueRecord(id, { ...data, ...(category ? { categoryId, categoryName: category.name } : {}) } as any);
        if (existing.financeEntryId) {
          await updateFinanceEntry(existing.financeEntryId, {
            date: (data.businessDate ?? existing.businessDate) as any, amount: data.amount ?? existing.amount,
            description: data.description ?? existing.description,
          } as any);
          // Section 8.3: an amended amount re-splits its VAT, keeping the
          // with / without VAT choice unless it was changed.
          await refreshEntryVat([existing.financeEntryId], includesVat ?? await entryIncludesVat(existing.financeEntryId));
        }
        await saveEntryAttachments("revenue", id, attachmentFiles, ctx.user.id);
        await auditLedgerAmend("revenue", existing, await getRevenueRecord(id), amendReason, ctx.user.id);
        await logActivity(ctx.user.id, "revenue.update", "revenue_record", id, JSON.stringify(data));
      }),
      // PRD Round 18, item 4.4: Manager, Admin, Super Admin and Accountant
      // can delete; the complete original record goes into the audit trail
      // first, then the transaction leaves every total.
      delete: ledgerEditorProcedure.input(z.object({ id: z.number(), reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
        const existing = await getRevenueRecord(input.id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Revenue record was not found" });
        await guardSettledPeriod([existing.businessDate], input.confirmSettledPeriod);
        await auditLedgerDelete("revenue", existing, input.reason, ctx.user.id);
        await deleteRevenueRecord(input.id);
        if (existing.financeEntryId) await deleteFinanceEntry(existing.financeEntryId);
        await logActivity(ctx.user.id, "revenue.delete", "revenue_record", input.id);
      }),
    }),
    assetCategories: router({
      list: protectedProcedure.input(z.object({ includeInactive: z.boolean().optional() }).optional())
        .query(({ input, ctx }) => listAssetCategories(Boolean(input?.includeInactive && isConfigAdmin(ctx.user.role)))),
      create: configAdminProcedure.input(z.object({ name: z.string().min(1), code: z.string().min(2).max(32), parentId: z.number().int().positive().nullable().optional() }))
        .mutation(async ({ input, ctx }) => {
          await assertValidCategoryParent("asset", undefined, input.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
          const category = await createAssetCategory({ ...input, parentId: input.parentId ?? null, createdBy: ctx.user.id });
          await logActivity(ctx.user.id, "asset_category.create", "asset_category", category.id, input.code);
          return category;
        }),
      update: configAdminProcedure.input(z.object({
        id: z.number(), name: z.string().min(1).optional(), code: z.string().min(2).max(32).optional(), isActive: z.boolean().optional(),
        parentId: z.number().int().positive().nullable().optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        await assertValidCategoryParent("asset", id, data.parentId).catch((error: Error) => { throw new TRPCError({ code: "BAD_REQUEST", message: error.message }); });
        const category = await updateAssetCategory(id, data);
        await logActivity(ctx.user.id, "asset_category.update", "asset_category", id, JSON.stringify(data));
        return category;
      }),
      delete: configAdminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
        const result = await deleteAssetCategory(input.id);
        await logActivity(ctx.user.id, "asset_category.delete", "asset_category", input.id, result.deactivated ? "retired" : "deleted");
        return result;
      }),
    }),
    assets: router({
      list: financeProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(async ({ input }) => withAttachments("asset", await listAssetRecords(input?.from, input?.to))),
      create: financeProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        vendor: z.string().max(128).optional(), description: z.string().min(1),
        receiptNumber: z.string().max(64).optional(),
        location: z.string().max(160).optional(),
        status: z.enum(["active", "under_maintenance", "disposed"]).default("active"),
        usefulLifeYears: z.number().int().min(1).max(100).optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: paymentAccountInput,
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
      })).mutation(async ({ input, ctx }) => {
        const paidBalance = resolvePaidBalance(input.amount, input.paidAmount);
        const category = await getAssetCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active asset category" });
        const { attachments: attachmentFiles, ...assetInput } = input;
        const asset = await createAssetRecord({
          ...assetInput, ...paidBalance, businessDate: input.businessDate as any, categoryName: category.name, createdBy: ctx.user.id,
        } as any);
        await saveEntryAttachments("asset", asset.id, attachmentFiles, ctx.user.id);
        await logActivity(ctx.user.id, "asset.create", "asset_record", asset.id, `${category.code}:${input.amount}`);
        return { ...asset, attachments: await listAttachmentsForEntry("asset", asset.id) };
      }),
      update: ledgerEditorProcedure.input(z.object({
        id: z.number(), businessDate: z.string().optional(), categoryId: z.number().optional(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals").optional(),
        vendor: z.string().max(128).optional(), description: z.string().min(1).optional(), receiptNumber: z.string().max(64).optional(),
        location: z.string().max(160).optional(),
        status: z.enum(["active", "under_maintenance", "disposed"]).optional(),
        usefulLifeYears: z.number().int().min(1).max(100).nullable().optional(),
        paidAmount: nonNegativeMoney.optional(),
        paymentAccount: z.enum(["cash", "bank"]).optional(),
        paymentMethod: z.enum(["cash", "card", "bank"]).optional(),
        reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional(),
        attachments: z.array(attachmentInputSchema).max(10).optional(),
      })).mutation(async ({ input, ctx }) => {
        const { id, categoryId, attachments: attachmentFiles, paidAmount, reason: amendReason, confirmSettledPeriod, ...data } = input;
        const existing = await getAssetRecord(id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Asset record was not found" });
        await guardSettledPeriod([existing.businessDate, data.businessDate], confirmSettledPeriod);
        Object.assign(data, resolvePaidBalance(data.amount ?? String(existing.amount), paidAmount, existing as any));
        await assertPaidCoversSettlements("asset", id, (data as any).paidAmount);
        const category = categoryId ? await getAssetCategory(categoryId) : undefined;
        if (categoryId && !category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active asset category" });
        await updateAssetRecord(id, { ...data, ...(category ? { categoryId, categoryName: category.name } : {}) } as any);
        await saveEntryAttachments("asset", id, attachmentFiles, ctx.user.id);
        await auditLedgerAmend("asset", existing, await getAssetRecord(id), amendReason, ctx.user.id);
        await logActivity(ctx.user.id, "asset.update", "asset_record", id, JSON.stringify(data));
      }),
      // PRD Round 18, item 4.4: Manager, Admin, Super Admin and Accountant
      // can delete; the complete original record goes into the audit trail
      // first, then the transaction leaves every total.
      delete: ledgerEditorProcedure.input(z.object({ id: z.number(), reason: z.string().max(500).optional(), confirmSettledPeriod: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
        const existing = await getAssetRecord(input.id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Asset record was not found" });
        await guardSettledPeriod([existing.businessDate], input.confirmSettledPeriod);
        await auditLedgerDelete("asset", existing, input.reason, ctx.user.id);
        await deleteAssetRecord(input.id);
        await logActivity(ctx.user.id, "asset.delete", "asset_record", input.id);
      }),
    }),
    attachments: router({
      delete: managerProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const attachment = await getAttachment(input.id);
        if (!attachment) throw new TRPCError({ code: "NOT_FOUND", message: "Attachment was not found" });
        await deleteAttachment(input.id);
        await deleteAttachmentFile(attachment.path);
        await logActivity(ctx.user.id, "attachment.delete", "attachment", input.id, attachment.originalName);
      }),
    }),
    assetAdjustments: router({
      list: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => listAssetAdjustments(input?.from, input?.to)),
      balances: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => getAssetCategoryBalances(input?.from, input?.to)),
      adjust: managerProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number().int().positive(), type: z.enum(["add", "deduct"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      })).mutation(async ({ input, ctx }) => {
        const category = await getAssetCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active asset category" });
        const adjustment = await createAssetAdjustment({ businessDate: input.businessDate, categoryId: category.id, categoryName: category.name, type: input.type, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "asset_adjustment.create", "asset_adjustment", adjustment.id, `${input.type}:${category.code}:${input.amount}`);
        return adjustment;
      }),
      transfer: managerProcedure.input(z.object({
        businessDate: z.string(), fromCategoryId: z.number().int().positive(), toCategoryId: z.number().int().positive(),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      }).refine((input) => input.fromCategoryId !== input.toCategoryId, { message: "Choose two different categories" })).mutation(async ({ input, ctx }) => {
        const [fromCategory, toCategory] = await Promise.all([getAssetCategory(input.fromCategoryId), getAssetCategory(input.toCategoryId)]);
        if (!fromCategory?.isActive || !toCategory?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose two active asset categories" });
        const rows = await createAssetTransfer({ businessDate: input.businessDate, fromCategoryId: fromCategory.id, fromCategoryName: fromCategory.name, toCategoryId: toCategory.id, toCategoryName: toCategory.name, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "asset_adjustment.transfer", "asset_adjustment", rows[0]?.id, `${fromCategory.code}->${toCategory.code}:${input.amount}`);
        return rows;
      }),
    }),
    expenseAdjustments: router({
      list: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => listExpenseAdjustments(input?.from, input?.to)),
      balances: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => getExpenseCategoryBalances(input?.from, input?.to)),
      adjust: managerProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number().int().positive(), type: z.enum(["add", "deduct"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      })).mutation(async ({ input, ctx }) => {
        const category = await getExpenseCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active expense category" });
        const adjustment = await createExpenseAdjustment({ businessDate: input.businessDate, categoryId: category.id, categoryName: category.name, type: input.type, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "expense_adjustment.create", "expense_adjustment", adjustment.id, `${input.type}:${category.code}:${input.amount}`);
        return adjustment;
      }),
      transfer: managerProcedure.input(z.object({
        businessDate: z.string(), fromCategoryId: z.number().int().positive(), toCategoryId: z.number().int().positive(),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      }).refine((input) => input.fromCategoryId !== input.toCategoryId, { message: "Choose two different categories" })).mutation(async ({ input, ctx }) => {
        const [fromCategory, toCategory] = await Promise.all([getExpenseCategory(input.fromCategoryId), getExpenseCategory(input.toCategoryId)]);
        if (!fromCategory?.isActive || !toCategory?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose two active expense categories" });
        const rows = await createExpenseTransfer({ businessDate: input.businessDate, fromCategoryId: fromCategory.id, fromCategoryName: fromCategory.name, toCategoryId: toCategory.id, toCategoryName: toCategory.name, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "expense_adjustment.transfer", "expense_adjustment", rows[0]?.id, `${fromCategory.code}->${toCategory.code}:${input.amount}`);
        return rows;
      }),
    }),
    revenueAdjustments: router({
      list: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => listRevenueAdjustments(input?.from, input?.to)),
      balances: managerProcedure.input(z.object({ from: z.string().optional(), to: z.string().optional() }).optional())
        .query(({ input }) => getRevenueCategoryBalances(input?.from, input?.to)),
      adjust: managerProcedure.input(z.object({
        businessDate: z.string(), categoryId: z.number().int().positive(), type: z.enum(["add", "deduct"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      })).mutation(async ({ input, ctx }) => {
        const category = await getRevenueCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active revenue category" });
        const adjustment = await createRevenueAdjustment({ businessDate: input.businessDate, categoryId: category.id, categoryName: category.name, type: input.type, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "revenue_adjustment.create", "revenue_adjustment", adjustment.id, `${input.type}:${category.code}:${input.amount}`);
        return adjustment;
      }),
      transfer: managerProcedure.input(z.object({
        businessDate: z.string(), fromCategoryId: z.number().int().positive(), toCategoryId: z.number().int().positive(),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(512).optional(),
      }).refine((input) => input.fromCategoryId !== input.toCategoryId, { message: "Choose two different categories" })).mutation(async ({ input, ctx }) => {
        const [fromCategory, toCategory] = await Promise.all([getRevenueCategory(input.fromCategoryId), getRevenueCategory(input.toCategoryId)]);
        if (!fromCategory?.isActive || !toCategory?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose two active revenue categories" });
        const rows = await createRevenueTransfer({ businessDate: input.businessDate, fromCategoryId: fromCategory.id, fromCategoryName: fromCategory.name, toCategoryId: toCategory.id, toCategoryName: toCategory.name, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "revenue_adjustment.transfer", "revenue_adjustment", rows[0]?.id, `${fromCategory.code}->${toCategory.code}:${input.amount}`);
        return rows;
      }),
    }),
    // PRD Round 18, item 6.1: Staff / Accountant print the Daily / Monthly
    // report too — read-only totals, the same Finance roles as the ledger.
    operationalSummary: financeProcedure.input(z.object({ from: z.string(), to: z.string() }))
      .query(({ input }) => getOperationalFinancialSummary(input.from, input.to)),
    pettyCash: router({
      list: managerProcedure.query(() => listPettyCashRequests()),
      request: protectedProcedure.input(z.object({
        requestDate: z.string(), department: z.enum(["front_office", "housekeeping", "maintenance", "aqua_park", "fnb", "management", "general"]),
        category: z.enum(["petty_cash", "expense", "reimbursement"]), amount: z.string().min(1), payee: z.string().min(1), purpose: z.string().min(1), sourceReference: z.string().optional(),
      })).mutation(async ({ input, ctx }) => {
        const request = await createPettyCashRequest({ ...input, requestDate: input.requestDate as any, requestedBy: ctx.user.id } as any);
        await logActivity(ctx.user.id, "petty_cash.request", "petty_cash_request", request.id, `${input.department}:${input.amount}`);
        return request;
      }),
      review: managerProcedure.input(z.object({ id: z.number(), status: z.enum(["approved", "paid", "rejected"]) })).mutation(async ({ input, ctx }) => {
        await reviewPettyCashRequest(input.id, input.status, ctx.user.id);
        await logActivity(ctx.user.id, "petty_cash.review", "petty_cash_request", input.id, input.status);
      }),
    }),
    // A manager hands a fixed cash float to a dedicated `petty_cash`-role
    // account (created here, not through admin.createUser). That account can
    // only ever see its own fund and log spending against it — it can never
    // change the fixed amount. Each spend also posts a real expense record
    // under the "Petty Cash" expense category, so it reduces the
    // Revenue-vs-Expense Net Result like any other real expense.
    pettyCashFunds: router({
      list: pettyCashViewProcedure.query(() => listPettyCashFundsWithBalances()),
      // PRD Round 6, Section 1: no initial balance at creation — a custodian
      // starts at 0.000 and is funded afterward through "Send a top-up",
      // so every allocation (including the first one) is logged the same
      // way instead of the opening balance silently bypassing that log.
      createCustodian: configAdminProcedure.input(z.object({
        username: z.string().trim().min(3).max(64), name: z.string().trim().min(2).max(128),
        temporaryPassword: z.string().min(12).max(256),
      })).mutation(async ({ input, ctx }) => {
        const username = input.username.toLowerCase();
        if (await getUserByUsername(username)) throw new TRPCError({ code: "CONFLICT", message: "Username already exists" });
        const user = await createLocalUser({ username, name: input.name, role: "petty_cash", passwordHash: await hashPassword(input.temporaryPassword), mustChangePassword: true });
        if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Account could not be created" });
        const fund = await createPettyCashFund({ custodianUserId: user.id, fixedAmount: "0.000", createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "petty_cash_fund.create", "petty_cash_fund", fund.id, username);
        return { fund, custodian: { id: user.id, name: user.name, username: user.username } };
      }),
      // PRD Round 6, Section 2: the "Edit" button no longer edits the fixed
      // amount (that's now only ever changed through logged top-ups) — it
      // edits the custodian's Full Name and Username instead. Keeps
      // openId (local:<username>) in sync so a later account created under
      // the old username doesn't collide with this one's stale openId.
      updateCustodian: configAdminProcedure.input(z.object({
        userId: z.number().int().positive(), name: z.string().trim().min(2).max(128), username: z.string().trim().min(3).max(64),
      })).mutation(async ({ input, ctx }) => {
        const nextUsername = input.username.toLowerCase();
        const existing = await getUserByUsername(nextUsername);
        if (existing && existing.id !== input.userId) throw new TRPCError({ code: "CONFLICT", message: "Username already exists" });
        const user = await updateLocalUser(input.userId, { name: input.name.trim(), username: nextUsername, openId: `local:${nextUsername}` });
        if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "Custodian account was not found" });
        await logActivity(ctx.user.id, "petty_cash_fund.update_custodian", "user", input.userId, nextUsername);
        return { id: user.id, name: user.name, username: user.username };
      }),
      updateAmount: configAdminProcedure.input(z.object({
        id: z.number().int().positive(), fixedAmount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
      })).mutation(async ({ input, ctx }) => {
        const fund = await getPettyCashFund(input.id);
        if (!fund) throw new TRPCError({ code: "NOT_FOUND", message: "Petty cash fund was not found" });
        const updated = await updatePettyCashFundAmount(input.id, input.fixedAmount);
        await logActivity(ctx.user.id, "petty_cash_fund.update_amount", "petty_cash_fund", input.id, input.fixedAmount);
        return updated;
      }),
      // PRD Round 5: a discrete, timestamped log of every top-up the Admin
      // sends to a custodian's fund — alongside updateAmount's raw (unlogged)
      // overwrite, which stays available for correcting a mistake.
      // PRD Round 20, item C2: once the starting balances are in effect the
      // pop-up asks which account pays the top-up, and the amount leaves that
      // account. Before that the account is not asked for and not stored.
      allocate: pettyCashTopUpProcedure.input(z.object({
        id: z.number().int().positive(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"), note: z.string().max(256).optional(),
        sourceAccount: z.enum(["cash", "bank"]).optional(),
      })).mutation(async ({ input, ctx }) => {
        const fund = await getPettyCashFund(input.id);
        if (!fund) throw new TRPCError({ code: "NOT_FOUND", message: "Petty cash fund was not found" });
        const today = businessToday();
        const fundingActive = topUpFundingActive(await getAccountStartingBalances(), today);
        if (fundingActive && !input.sourceAccount) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose the account the top-up is paid from: Cash or Bank" });
        const sourceAccount = fundingActive ? input.sourceAccount! : null;
        const result = await createPettyCashAllocation({ fundId: input.id, amount: input.amount, note: input.note?.trim(), createdBy: ctx.user.id, sourceAccount, businessDate: sourceAccount ? today : null });
        await logActivity(ctx.user.id, "petty_cash_fund.allocate", "petty_cash_fund", input.id, sourceAccount ? `${input.amount} from ${sourceAccount}` : input.amount);
        return result;
      }),
      allocationsFor: pettyCashViewProcedure.input(z.object({ fundId: z.number().int().positive() })).query(({ input }) => listPettyCashAllocations(input.fundId)),
      mineAllocations: protectedProcedure.query(async ({ ctx }) => {
        if (ctx.user.role !== "petty_cash") return [];
        const fund = await getPettyCashFundByCustodian(ctx.user.id);
        if (!fund) return [];
        return listPettyCashAllocations(fund.id);
      }),
      spendsFor: pettyCashViewProcedure.input(z.object({ fundId: z.number().int().positive() })).query(({ input }) => listPettyCashSpends(input.fundId)),
      mine: protectedProcedure.query(async ({ ctx }) => {
        if (ctx.user.role !== "petty_cash") return null;
        const fund = await getPettyCashFundByCustodian(ctx.user.id);
        if (!fund) return null;
        const balance = await getPettyCashFundBalance(fund.id);
        return { fund, balance };
      }),
      mineSpends: protectedProcedure.query(async ({ ctx }) => {
        if (ctx.user.role !== "petty_cash") return [];
        const fund = await getPettyCashFundByCustodian(ctx.user.id);
        if (!fund) return [];
        return listPettyCashSpends(fund.id);
      }),
      spend: protectedProcedure.input(z.object({
        businessDate: z.string(), amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        description: z.string().min(1).max(256),
        // PRD Round 16, item 11: the custodian picks the expense category,
        // since every spend posts straight to the general ledger. Omitted =
        // the "Petty Cash" category, exactly as before this round.
        categoryId: z.number().int().positive().optional(),
        attachment: z.object({ dataBase64: z.string(), mimeType: z.string(), fileName: z.string().max(256) }).optional(),
      })).mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "petty_cash") throw new TRPCError({ code: "FORBIDDEN", message: "Only a petty cash custodian can log spending" });
        const fund = await getPettyCashFundByCustodian(ctx.user.id);
        if (!fund || !fund.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "No active petty cash fund for this account" });
        const balance = await getPettyCashFundBalance(fund.id);
        if (Number(input.amount) > balance) throw new TRPCError({ code: "BAD_REQUEST", message: "This would exceed the remaining petty cash balance" });
        if (input.attachment && !isAllowedAttachmentMimeType(input.attachment.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Attachment must be a JPEG, PNG, WEBP image, or a PDF" });
        const category = input.categoryId ? await getExpenseCategory(input.categoryId) : await getExpenseCategoryByCode("PETTY_CASH");
        if (!category) throw new TRPCError({ code: input.categoryId ? "BAD_REQUEST" : "INTERNAL_SERVER_ERROR", message: input.categoryId ? "Choose an active expense category" : "Petty Cash expense category is missing" });
        if (input.categoryId && !category.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active expense category" });
        const saved = input.attachment ? await saveExpenseAttachment(input.attachment) : null;
        const spend = await createPettyCashSpendWithExpense({
          fundId: fund.id, businessDate: input.businessDate, amount: input.amount, description: input.description,
          categoryId: category.id, categoryName: category.name, payee: ctx.user.name || ctx.user.username || "Petty cash custodian", createdBy: ctx.user.id,
          attachmentPath: saved?.attachmentPath ?? null, attachmentOriginalName: saved?.attachmentOriginalName ?? null,
        });
        await logActivity(ctx.user.id, "petty_cash_spend.create", "petty_cash_spend", spend.id, input.amount);
        return spend;
      }),
      // PRD Round 16, item 11: a custodian edits their own spends (a manager
      // can correct anyone's). The new amount may never push the fund below
      // zero — the spend's own old amount is added back before checking.
      updateSpend: protectedProcedure.input(z.object({
        id: z.number().int().positive(), businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals"),
        description: z.string().min(1).max(256), categoryId: z.number().int().positive(),
      })).mutation(async ({ input, ctx }) => {
        const spend = await getPettyCashSpend(input.id);
        if (!spend) throw new TRPCError({ code: "NOT_FOUND", message: "Petty cash spend was not found" });
        const isManagerRole = ["manager", "admin", "super_admin"].includes(ctx.user.role);
        if (!isManagerRole) {
          const ownFund = ctx.user.role === "petty_cash" ? await getPettyCashFundByCustodian(ctx.user.id) : undefined;
          if (!ownFund || ownFund.id !== spend.fundId) throw new TRPCError({ code: "FORBIDDEN", message: "You can only edit your own petty cash transactions" });
        }
        const category = await getExpenseCategory(input.categoryId);
        if (!category?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active expense category" });
        const available = (await getPettyCashFundBalance(spend.fundId)) + Number(spend.amount);
        if (Number(input.amount) - available > 0.0005) throw new TRPCError({ code: "BAD_REQUEST", message: "This would exceed the remaining petty cash balance" });
        const updated = await updatePettyCashSpendWithExpense(input.id, { businessDate: input.businessDate, amount: input.amount, description: input.description.trim(), categoryId: category.id, categoryName: category.name });
        await logActivity(ctx.user.id, "petty_cash_spend.update", "petty_cash_spend", input.id, `${spend.amount}->${input.amount}`);
        return updated;
      }),
      // PRD Round 16, item 14: normalize (zero out) or adjust a custodian's
      // balance — logged as a signed entry in the fund's top-up history.
      adjustBalance: configAdminProcedure.input(z.object({
        id: z.number().int().positive(), mode: z.enum(["zero", "add", "deduct"]),
        amount: z.string().refine(isPositiveMoney, "Enter a positive amount with up to three decimals").optional(),
        note: z.string().max(256).optional(),
      })).mutation(async ({ input, ctx }) => {
        const fund = await getPettyCashFund(input.id);
        if (!fund) throw new TRPCError({ code: "NOT_FOUND", message: "Petty cash fund was not found" });
        const balanceMinor = Math.round((await getPettyCashFundBalance(fund.id)) * 1000);
        let deltaMinor: number;
        if (input.mode === "zero") deltaMinor = -balanceMinor;
        else {
          if (!input.amount) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter an amount" });
          const amountMinor = moneyToMinor(input.amount);
          if (input.mode === "deduct" && amountMinor > balanceMinor) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot deduct more than the custodian's current balance" });
          deltaMinor = input.mode === "add" ? amountMinor : -amountMinor;
        }
        if (deltaMinor === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "The balance is already zero" });
        const note = input.note?.trim() || (input.mode === "zero" ? "Balance zeroed out" : input.mode === "add" ? "Balance adjusted (added)" : "Balance adjusted (deducted)");
        const updated = await adjustPettyCashFundBalance({ fundId: fund.id, deltaMinor, note, createdBy: ctx.user.id });
        await logActivity(ctx.user.id, "petty_cash_fund.adjust_balance", "petty_cash_fund", fund.id, `${input.mode}:${(deltaMinor / 1000).toFixed(3)}`);
        return updated;
      }),
      deleteSpend: managerProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const spend = await deletePettyCashSpendWithExpense(input.id);
        if (!spend) throw new TRPCError({ code: "NOT_FOUND", message: "Petty cash spend was not found" });
        await logActivity(ctx.user.id, "petty_cash_spend.delete", "petty_cash_spend", input.id);
      }),
    }),
  }),

  admin: router({
    listUsers: configAdminProcedure.query(async () => (await listUsers()).map(({ passwordHash: _passwordHash, ...user }) => user)),
    createUser: configAdminProcedure.input(z.object({
      username: z.string().trim().min(3).max(64), name: z.string().trim().min(2).max(128), email: z.string().email().nullable().optional(),
      role: z.enum(["staff", "manager", "admin", "guard", "super_admin", "petty_cash", "cashier"]), temporaryPassword: z.string().min(12).max(256),
    })).mutation(async ({ input, ctx }) => {
      assertCanManageAccount(ctx.user, undefined, input.role);
      const username = input.username.toLowerCase();
      if (await getUserByUsername(username)) throw new TRPCError({ code: "CONFLICT", message: "Username already exists" });
      const user = await createLocalUser({ username, name: input.name, email: input.email, role: input.role, passwordHash: await hashPassword(input.temporaryPassword), mustChangePassword: true });
      await logActivity(ctx.user.id, "admin.user.create", "user", user?.id, `${username}:${input.role}`);
      if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Account could not be created" });
      if (user.role === "petty_cash") await ensurePettyCashFundForCustodian(user.id, ctx.user.id);
      const { passwordHash: _passwordHash, ...safeUser } = user;
      return safeUser;
    }),
    updateUser: configAdminProcedure.input(z.object({
      id: z.number(), name: z.string().trim().min(2).max(128).optional(), email: z.string().email().nullable().optional(),
      role: z.enum(["staff", "manager", "admin", "guard", "super_admin", "petty_cash", "cashier"]).optional(), isActive: z.boolean().optional(),
    })).mutation(async ({ input, ctx }) => {
      if (input.id === ctx.user.id && (input.isActive === false || (input.role && input.role !== ctx.user.role))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot deactivate or change the role of your own account" });
      }
      assertCanManageAccount(ctx.user, await getUserById(input.id), input.role);
      const { id, ...data } = input;
      const user = await updateLocalUser(id, data);
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User account was not found" });
      if (data.isActive === false) await revokeAllUserSessions(id);
      if (user.role === "petty_cash") await ensurePettyCashFundForCustodian(user.id, ctx.user.id);
      await logActivity(ctx.user.id, "admin.user.update", "user", id, JSON.stringify(data));
      const { passwordHash: _passwordHash, ...safeUser } = user;
      return safeUser;
    }),
    resetUserPassword: configAdminProcedure.input(z.object({ id: z.number(), temporaryPassword: z.string().min(12).max(256) }))
      .mutation(async ({ input, ctx }) => {
        assertCanManageAccount(ctx.user, await getUserById(input.id));
        await updateLocalUser(input.id, { passwordHash: await hashPassword(input.temporaryPassword), mustChangePassword: true });
        await revokeAllUserSessions(input.id);
        await logActivity(ctx.user.id, "admin.user.password_reset", "user", input.id);
        return { success: true } as const;
      }),
    updateUserRole: configAdminProcedure.input(z.object({
      id: z.number(), role: z.enum(["staff", "manager", "admin", "guard", "super_admin", "petty_cash", "cashier"]),
    })).mutation(async ({ input, ctx }) => {
      if (input.id === ctx.user.id && input.role !== ctx.user.role) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot change the role of your own account" });
      assertCanManageAccount(ctx.user, await getUserById(input.id), input.role);
      await updateUserRole(input.id, input.role);
      if (input.role === "petty_cash") await ensurePettyCashFundForCustodian(input.id, ctx.user.id);
      await logActivity(ctx.user.id, "admin.role.update", "user", input.id, input.role);
    }),
    // PRD Round 16, item 13: users could only be disabled; now they can be
    // permanently deleted. Guarded so nobody can delete themselves or the
    // last active Super Admin, and a petty cash custodian whose fund still
    // holds money must be zeroed out first (Round 16, item 14) so no cash
    // goes unaccounted for.
    deleteUser: configAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      if (input.id === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot delete your own account" });
      const target = await getUserById(input.id);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "User account was not found" });
      assertCanManageAccount(ctx.user, target);
      if (target.role === "super_admin") {
        const remaining = (await listUsers()).filter((user) => user.role === "super_admin" && user.isActive && user.id !== target.id);
        if (!remaining.length) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot delete the last active Super Admin" });
      }
      const fund = await getPettyCashFundByCustodian(target.id);
      if (fund) {
        const balance = await getPettyCashFundBalance(fund.id);
        if (Math.abs(balance) >= 0.0005) throw new TRPCError({ code: "BAD_REQUEST", message: "This custodian's petty cash balance must be zeroed out before the account can be deleted" });
        await setPettyCashFundActive(fund.id, false);
      }
      await deleteLocalUser(target.id);
      await logActivity(ctx.user.id, "admin.user.delete", "user", target.id, `${target.username || target.name}:${target.role}`);
      return { success: true } as const;
    }),
    linkStaff: configAdminProcedure.input(z.object({ staffId: z.number(), userId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await linkStaffToUser(input.staffId, input.userId);
        await logActivity(ctx.user.id, "admin.staff.link", "staff_profile", input.staffId);
      }),
    activityLog: superAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(500).default(50), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), userId: z.number().int().positive().optional() }))
      .query(({ input }) => getActivityLog(input.limit, { from: input.from, to: input.to, userId: input.userId })),
    populateQa: superAdminProcedure.mutation(async ({ ctx }) => {
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

      const existingUnits = await listUnits();
      const room = existingUnits.find((unit: any) => unit.code === "QA-101") ?? await createUnit({
        code: "QA-101", name: "QA Garden Room", type: "room", capacity: 2,
        ratePerNight: "425", status: "available", notes: "QA-only accommodation record",
      } as any);
      const chalet = existingUnits.find((unit: any) => unit.code === "QA-C01") ?? await createUnit({
        code: "QA-C01", name: "QA Lagoon Chalet", type: "chalet", capacity: 6,
        ratePerNight: "800", status: "available", notes: "QA-only accommodation record",
      } as any);

      const existingGuests = await listGuests();
      const guest = existingGuests.find((entry: any) => entry.fullName === "QA Guest Alpha") ?? await createGuest({
        fullName: "QA Guest Alpha", phone: "QA-GUEST-001", notes: "QA-only guest profile",
      } as any);

      const existingStaff = await listStaff();
      const housekeeper = existingStaff.find((entry: any) => entry.fullName === "QA Housekeeping Lead") ?? await createStaffProfile({
        fullName: "QA Housekeeping Lead", position: "Housekeeping Supervisor", department: "housekeeping", phone: "QA-HK-001",
      } as any);
      const technician = existingStaff.find((entry: any) => entry.fullName === "QA Maintenance Technician") ?? await createStaffProfile({
        fullName: "QA Maintenance Technician", position: "Facilities Technician", department: "maintenance", phone: "QA-MNT-001",
      } as any);

      const existingReservations = await listReservations();
      const hasReservation = existingReservations.some((entry: any) => {
        const reservation = recordFromJoin<any>(entry);
        return reservation.guestId === (guest as any).id
          && reservation.unitId === (room as any).id
          && isQaReservationRecord(reservation);
      });
      if (!hasReservation) {
        const reservation = await createReservation({
          guestId: (guest as any).id, unitId: (room as any).id, checkIn: today, checkOut: tomorrow,
          adults: 2, children: 0, ratePerNight: "425", totalAmount: "425",
          status: "confirmed", source: "QA seed", notes: "QA-only reservation", createdBy: ctx.user.id,
        } as any);
        await createFinanceEntry({ date: today, stream: "rooms", type: "revenue", amount: "425", description: "QA room reservation", referenceId: reservation.id, referenceType: "reservation", createdBy: ctx.user.id } as any);
      }

      const housekeepingTasks = await listHousekeepingTasks();
      if (!housekeepingTasks.some((entry: any) => recordFromJoin<any>(entry).notes === "QA-only turnover task")) {
        await createHousekeepingTask({ unitId: (room as any).id, assignedTo: (housekeeper as any).id, taskType: "turnover", roomStatus: "dirty", status: "pending", notes: "QA-only turnover task", scheduledFor: today, createdBy: ctx.user.id } as any);
      }

      const maintenanceRequests = await listMaintenanceRequests();
      if (!maintenanceRequests.some((entry: any) => recordFromJoin<any>(entry).title === "QA pool-deck lighting inspection")) {
        await createMaintenanceRequest({ title: "QA pool-deck lighting inspection", description: "QA-only maintenance inspection", location: "QA Lagoon Chalet", unitId: (chalet as any).id, priority: "medium", status: "assigned", assignedTo: (technician as any).id, reportedBy: ctx.user.id } as any);
      }

      const inventory = await listInventory();
      const inventorySeeds = [
        { sku: "QA-FNB-001", name: "QA Beverage Cups", category: "fnb", quantityOnHand: "8", lowStockThreshold: "15", unit: "sleeves" },
        { sku: "QA-HK-001", name: "QA Linen Set", category: "housekeeping", quantityOnHand: "4", lowStockThreshold: "10", unit: "sets" },
        { sku: "QA-AQUA-001", name: "QA Wristbands", category: "aqua_park", quantityOnHand: "12", lowStockThreshold: "25", unit: "rolls" },
      ];
      for (const item of inventorySeeds) {
        if (!inventory.some((entry: any) => entry.sku === item.sku)) await createInventoryItem(item as any);
      }

      await setAquaCapacity(today, 150, ctx.user.id);
      const tickets = await listAquaTickets(today);
      if (!tickets.some((entry: any) => entry.guestName === "QA Day Pass Group")) {
        const ticket = await createAquaTicket({ date: today, guestName: "QA Day Pass Group", quantity: 6, pricePerTicket: "18", totalAmount: "108", ticketType: "group", issuedBy: ctx.user.id } as any);
        await createFinanceEntry({ date: today, stream: "aqua_park", type: "revenue", amount: "108", description: "QA aqua park day pass", referenceId: ticket.id, referenceType: "aqua_ticket", createdBy: ctx.user.id } as any);
        await recordEntry(ticket.id);
      }

      const tasks = await listDailyTasks();
      if (!tasks.some((entry: any) => recordFromJoin<any>(entry).title === "QA opening readiness walk")) {
        await createDailyTask({ title: "QA opening readiness walk", description: "QA-only task", assignedTo: housekeeper.id, department: "housekeeping", priority: "high", dueDate: today, createdBy: ctx.user.id } as any);
      }
      const shifts = await listShifts();
      if (!shifts.some((entry: any) => recordFromJoin<any>(entry).staffId === housekeeper.id)) {
        const start = new Date(`${today}T08:00:00Z`); const end = new Date(`${today}T16:00:00Z`);
        await createShift({ staffId: housekeeper.id, department: "housekeeping", startTime: start, endTime: end, notes: "QA-only shift" } as any);
      }

      const financeEntries = await listFinanceEntries();
      const financeSeeds = [
        { stream: "fnb", type: "revenue", amount: "62", description: "QA F&B counter revenue" },
        { stream: "extras", type: "revenue", amount: "85", description: "QA cabana extra revenue" },
        { stream: "fnb", type: "expense", amount: "24", description: "QA F&B supply expense" },
      ];
      for (const entry of financeSeeds) {
        if (!financeEntries.some((existing: any) => existing.description === entry.description)) {
          await createFinanceEntry({ ...entry, date: today, createdBy: ctx.user.id } as any);
        }
      }

      await logActivity(ctx.user.id, "admin.qa.populate", "qa_seed", undefined, "QA-only operating records populated");
      return { roomId: (room as any).id, chaletId: (chalet as any).id, guestId: (guest as any).id, staffCount: 2, date: today };
    }),
  }),
});

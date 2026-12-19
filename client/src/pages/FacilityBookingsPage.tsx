import { useEffect, useState } from "react";
import { Ban, KeyRound, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { CountryField, DateField, EmptyState, Field, LoadingState, PageHeader, PrimaryButton, SearchField, SecondaryButton, SelectField, StatusPill, Surface, TableFrame, TableHeader, TableRow, TextField, toIsoDateLocal, toIsoDateString, cx } from "@/components/MarasiUI";
import { BookingInfoList, HourlyAvailabilityTimeline, useDailyAvailability, type FacilityAvailabilityBooking } from "@/components/FacilityAvailability";
import { FacilityReceipt, type FacilityReceiptData } from "@/components/FacilityReceipt";
import { printDepositReceiptViaAgent, printFacilityReceiptViaAgent } from "@/lib/printAgent";
import { bilingualDuration } from "@/components/receiptFields";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyCountryDialCode, COUNTRY_DIAL_CODES, DEFAULT_COUNTRY } from "@/lib/countries";
import { useT, type TranslationKey } from "@/lib/i18n";
import { blankMixedPaymentValues, isMixedPaymentValid, MixedPaymentFields, type MixedPaymentValues } from "@/components/MixedPaymentFields";
import { omanToday } from "@/lib/omanDate";
import { useAuth } from "@/_core/hooks/useAuth";
import { DepositReceipt, depositReceiptNumber, type DepositReceiptData } from "@/components/DepositReceipt";

const today = omanToday();
const money = (value: unknown) => `OMR ${Number(value || 0).toLocaleString("en-OM", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
const dateLabel = (value: unknown) => value ? new Date(value as string).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const facilityMethodLabelKey: Record<string, TranslationKey> = { hourly: "facility.perHour", daily: "facility.perDay", fixed: "facility.flatRate" };
const addonMethodLabelKey: Record<string, TranslationKey> = { per_person: "facility.perPerson", fixed: "facility.flatRate", hourly: "facility.perHour" };
const addonQuantityLabelKey: Record<string, TranslationKey> = { per_person: "facility.people", hourly: "facility.hours", fixed: "facility.quantity" };

type AddonLine = { id: number; addonServiceId: string; quantity: string };
const blankAddonLine = (id: number): AddonLine => ({ id, addonServiceId: "", quantity: "1" });

// PRD Round 3, Section 5.1: Daily/Hourly facilities are billed automatically
// from a date or time range — staff never types a raw quantity or touches
// the rate, only the two endpoints of the period they're booking.
function daysBetween(fromDate: string, toDate: string) {
  if (!fromDate || !toDate) return 0;
  const from = new Date(fromDate); const to = new Date(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1);
}
function addHoursToTime(time: string, hours: number) {
  const [hour, minute] = time.split(":").map(Number);
  if ([hour, minute].some((value) => Number.isNaN(value)) || !(hours > 0)) return "";
  const total = (hour * 60 + minute + Math.round(hours * 60)) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
function hoursBetween(fromTime: string, toTime: string) {
  if (!fromTime || !toTime) return 0;
  const [fromHour, fromMinute] = fromTime.split(":").map(Number);
  const [toHour, toMinute] = toTime.split(":").map(Number);
  if ([fromHour, fromMinute, toHour, toMinute].some((value) => Number.isNaN(value))) return 0;
  const diff = (toHour * 60 + toMinute - (fromHour * 60 + fromMinute)) / 60;
  return diff > 0 ? diff : 0;
}

// PRD Round 20, item B1: the booked period printed on the receipt — the
// last day of a daily booking, or the From and To time of an hourly one.
function receiptPeriod(pricingMethod: string | undefined, bookingDate: unknown, startTime: unknown, quantity: number) {
  const date = toIsoDateString(bookingDate as string | Date | null).slice(0, 10);
  if (pricingMethod === "daily" && quantity > 1 && date) return { endDate: addDaysIso(date, Math.round(quantity) - 1) };
  if (pricingMethod === "hourly" && startTime) {
    const start = String(startTime).slice(0, 5);
    return { startTime: start, endTime: addHoursToTime(start, quantity) || null };
  }
  return {};
}

function addDaysIso(date: string, days: number) {
  const base = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return date;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export default function FacilityBookingsPage() {
  const t = useT();
  const utils = trpc.useUtils();
  const { data: catalog } = trpc.platform.facilityBookings.catalog.useQuery();
  const facilityTypes = (catalog?.facilityTypes || []) as any[];
  const addonServices = (catalog?.addonServices || []) as any[];
  const partnerEntities = (catalog?.partnerEntities || []) as any[];
  const [partnerEntityId, setPartnerEntityId] = useState("");
  const [bookingListQuery, setBookingListQuery] = useState("");
  const { data: allBookingRows = [], isLoading: bookingsLoading } = trpc.platform.facilityBookings.list.useQuery({ query: bookingListQuery.trim() || undefined });
  // PRD Round 18, item 7.1: security deposits, shown on each booking; the
  // filter lists only bookings whose deposit is still held.
  const { user } = useAuth();
  const canDeductDeposit = ["manager", "admin", "super_admin", "staff"].includes(user?.role ?? "");
  const { data: deposits = [] } = trpc.platform.facilityBookings.deposits.list.useQuery();
  const depositByBooking = new Map<number, any>();
  for (const deposit of deposits as any[]) if (!depositByBooking.has(deposit.bookingId) || deposit.status === "held") depositByBooking.set(deposit.bookingId, deposit);
  const [heldDepositsOnly, setHeldDepositsOnly] = useState(false);
  const bookingRows = heldDepositsOnly ? (allBookingRows as any[]).filter((row: any) => depositByBooking.get(row.booking.id)?.status === "held") : allBookingRows;
  const heldDepositCount = (deposits as any[]).filter((deposit) => deposit.status === "held").length;
  const [depositBooking, setDepositBooking] = useState<any>(null);
  const [depositForm, setDepositForm] = useState({ amount: "", paymentMethod: "card" as "cash" | "card", businessDate: today });
  const [settlingDeposit, setSettlingDeposit] = useState<{ deposit: any; booking: any } | null>(null);
  const [settleForm, setSettleForm] = useState({ outcome: "returned" as "returned" | "returned_partial" | "forfeited", deductionAmount: "", deductionReason: "", refundMethod: "card" as "cash" | "card", businessDate: today });
  const [depositPrint, setDepositPrint] = useState<DepositReceiptData | null>(null);
  useEffect(() => { const clear = () => setDepositPrint(null); window.addEventListener("afterprint", clear); return () => window.removeEventListener("afterprint", clear); }, []);
  // PRD Round 20, item B2: the phone comes from the booking's customer
  // record (the same row the bookings list shows).
  const customerPhoneForBooking = (bookingId: number) => String((allBookingRows as any[]).find((row) => row.booking.id === bookingId)?.customer?.phone || "") || null;
  const depositReceiptData = (deposit: any, booking: any, kind: "received" | "settled"): DepositReceiptData => ({
    kind, bookingId: booking.id, facilityName: booking.facilityTypeName, customerName: booking.customerName ?? null,
    customerPhone: customerPhoneForBooking(booking.id), receiptNumber: deposit.id ? depositReceiptNumber(Number(deposit.id)) : null, date: kind === "received" ? deposit.businessDate : (deposit.settledDate ?? today),
    // PRD Round 21, item 2: when it was received (or settled), in Oman time.
    at: kind === "received" ? deposit.createdAt ?? null : deposit.settledAt ?? null,
    amount: String(deposit.amount), paymentMethod: deposit.paymentMethod, status: deposit.status, refundAmount: deposit.refundAmount, refundMethod: deposit.refundMethod, deductionAmount: deposit.deductionAmount, deductionReason: deposit.deductionReason,
  });
  // PRD Round 21, item 2: through the print agent first, like the ticket
  // (which also sends the paper-cut command); the browser print dialog only
  // when the agent is not running on this PC.
  const printDeposit = async (data: DepositReceiptData) => {
    if (await printDepositReceiptViaAgent(data)) { toast.success(t("tickets.sentToPrinter")); return; }
    setDepositPrint(data); requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  };
  const recordDeposit = trpc.platform.facilityBookings.deposits.record.useMutation({
    onSuccess: (deposit) => { utils.platform.facilityBookings.deposits.invalidate(); utils.platform.finance.invalidate(); toast.success(t("deposit.recorded")); const booking = depositBooking; setDepositBooking(null); if (booking) printDeposit(depositReceiptData({ ...deposit, businessDate: depositForm.businessDate }, booking, "received")); },
    onError: (error) => toast.error(error.message),
  });
  const settleDeposit = trpc.platform.facilityBookings.deposits.settle.useMutation({
    onSuccess: (deposit) => { utils.platform.facilityBookings.deposits.invalidate(); utils.platform.finance.invalidate(); toast.success(t("deposit.settled")); const current = settlingDeposit; setSettlingDeposit(null); if (current) printDeposit(depositReceiptData({ ...current.deposit, ...deposit, settledDate: settleForm.businessDate }, current.booking, "settled")); },
    onError: (error) => toast.error(error.message),
  });
  const [expandedBookingId, setExpandedBookingId] = useState<number | null>(null);
  const [rowAddonServiceId, setRowAddonServiceId] = useState("");
  const [rowAddonQuantity, setRowAddonQuantity] = useState("1");
  const [rowAddonDate, setRowAddonDate] = useState(today);
  const rowAddon = addonServices.find((entry) => String(entry.id) === rowAddonServiceId);
  const addAddonToRow = trpc.platform.facilityBookings.addAddon.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.addonsLogged")); setRowAddonServiceId(""); setRowAddonQuantity("1"); },
    onError: (error) => toast.error(error.message),
  });
  const submitRowAddon = (bookingId: number) => {
    if (!rowAddonServiceId || !(Number(rowAddonQuantity) > 0)) return toast.error(t("facility.addAtLeastOneAddon"));
    addAddonToRow.mutate({ bookingId, businessDate: rowAddonDate, addons: [{ addonServiceId: Number(rowAddonServiceId), quantity: Number(rowAddonQuantity) }] });
  };

  const [bookingMode, setBookingMode] = useState<"new" | "addonsOnly">("new");
  const [facilityTypeId, setFacilityTypeId] = useState("");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [fromTime, setFromTime] = useState("09:00");
  const [toTime, setToTime] = useState("17:00");
  const [bookingDate, setBookingDate] = useState(today);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState(`${COUNTRY_DIAL_CODES[DEFAULT_COUNTRY]} `);
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerCountry, setCustomerCountry] = useState(DEFAULT_COUNTRY);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "bank" | "mixed">("card");
  const [notes, setNotes] = useState("");
  const [addonLines, setAddonLines] = useState<AddonLine[]>([]);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [existingBookingQuery, setExistingBookingQuery] = useState("");
  const [existingBookingId, setExistingBookingId] = useState("");
  const [created, setCreated] = useState<FacilityReceiptData | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<"80" | "58">("80");
  const [reprintingId, setReprintingId] = useState<number | null>(null);
  const [reprintedBookingId, setReprintedBookingId] = useState<number | null>(null);
  const [editingBookingId, setEditingBookingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState(today);
  const [editQuantity, setEditQuantity] = useState("1");
  const [editCustomerName, setEditCustomerName] = useState("");
  // PRD Round 18, item 4.5: an unpaid booking's partner, start time and notes
  // are editable too (a partner discount added before payment now applies).
  const [editPartnerEntityId, setEditPartnerEntityId] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editCustomerPhone, setEditCustomerPhone] = useState("");
  const [editCustomerHasPhone, setEditCustomerHasPhone] = useState(false);
  const [editNotes, setEditNotes] = useState("");
  const [editingBooking, setEditingBooking] = useState<any>(null);
  const [cancelingBooking, setCancelingBooking] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [payingBooking, setPayingBooking] = useState<any>(null);
  const [paymentMethodForPayment, setPaymentMethodForPayment] = useState<"cash" | "card" | "bank" | "mixed">("card");
  const [mixedPaymentForPayment, setMixedPaymentForPayment] = useState<MixedPaymentValues>(blankMixedPaymentValues);
  const [paymentAttempted, setPaymentAttempted] = useState(false);

  // PRD Round 4, Section 9.3: same phone-first lookup as Ticket Desk — a
  // booking can still be created with no customer attached (leave the phone
  // field blank), but once staff start typing a number it's checked against
  // the Customer Directory to prevent a duplicate record.
  const phoneEntered = !customerId && customerPhone.trim().length > (COUNTRY_DIAL_CODES[customerCountry] || "").trim().length;
  const phoneLookupEnabled = phoneEntered && customerPhone.trim().length >= 7;
  const { data: phoneMatch, isFetching: phoneChecking } = trpc.platform.customers.findByPhone.useQuery({ phone: customerPhone.trim() }, { enabled: phoneLookupEnabled });
  const phoneResolved = phoneLookupEnabled && !phoneChecking;
  const isNewCustomerFlow = phoneResolved && !phoneMatch;
  // PRD Round 14, Section 1: same gap as Ticket Desk — a matched phone was
  // never actually required to be confirmed via "Use this customer" before
  // submitting, which reached the server with no customerId and no name
  // (the name field only renders for isNewCustomerFlow, which a match never
  // is) and surfaced the server's raw zod validation error.
  const matchedCustomerUnconfirmed = phoneEntered && !isNewCustomerFlow && Boolean(phoneMatch);
  // PRD Round 20, item A2: a facility booking now always needs a customer
  // name and phone number (an existing customer, or a new one).
  const customerInvalid = !customerId && (!phoneEntered || !phoneResolved || (isNewCustomerFlow && !customerName.trim()) || matchedCustomerUnconfirmed);
  const useMatchedCustomer = () => { if (phoneMatch) setCustomerId(String(phoneMatch.id)); };
  const changeCustomer = () => { setCustomerId(""); setCustomerName(""); setCustomerPhone(`${COUNTRY_DIAL_CODES[customerCountry] || COUNTRY_DIAL_CODES[DEFAULT_COUNTRY]} `); setCustomerEmail(""); setCustomerCountry(DEFAULT_COUNTRY); };

  const selectedFacility = facilityTypes.find((facility) => String(facility.id) === facilityTypeId);
  const quantity = selectedFacility?.pricingMethod === "daily" ? daysBetween(fromDate, toDate) : selectedFacility?.pricingMethod === "hourly" ? hoursBetween(fromTime, toTime) : 1;
  const validAddonLines = addonLines.filter((line) => line.addonServiceId && Number(line.quantity) > 0);

  const { data: existingBookingResults = [] } = trpc.platform.facilityBookings.list.useQuery({ query: existingBookingQuery }, { enabled: bookingMode === "addonsOnly" && existingBookingQuery.trim().length > 0 });
  const selectedExistingBooking = (bookingRows as any[]).find((row) => String(row.booking.id) === existingBookingId) || (existingBookingResults as any[]).find((row) => String(row.booking.id) === existingBookingId);

  const previewEnabled = bookingMode === "new" && Boolean(selectedFacility && (selectedFacility.pricingMethod === "fixed" || quantity > 0));
  const { data: pricing } = trpc.platform.facilityBookings.preview.useQuery({
    facilityTypeId: Number(facilityTypeId) || 0,
    quantity: selectedFacility?.pricingMethod === "fixed" ? 1 : quantity,
    addons: validAddonLines.map((line) => ({ addonServiceId: Number(line.addonServiceId), quantity: Number(line.quantity) })),
    partnerEntityId: partnerEntityId ? Number(partnerEntityId) : undefined,
  }, { enabled: previewEnabled });
  // Add-ons Only has no facility line to price server-side, so the addon
  // total is computed client-side from the same catalog rates shown in the
  // dropdown — a display-only preview; addAddon still recomputes it
  // authoritatively from the Admin-set rate on submit.
  const addonsOnlyTotal = validAddonLines.reduce((sum, line) => {
    const addon = addonServices.find((entry) => String(entry.id) === line.addonServiceId);
    if (!addon) return sum;
    const lineQuantity = addon.pricingMethod === "fixed" ? 1 : Number(line.quantity);
    return sum + Number(addon.rate) * lineQuantity;
  }, 0);

  const addAddonLine = () => setAddonLines((current) => [...current, blankAddonLine(Math.max(0, ...current.map((line) => line.id)) + 1)]);
  const updateAddonLine = (id: number, patch: Partial<AddonLine>) => setAddonLines((current) => current.map((line) => line.id === id ? { ...line, ...patch } : line));
  const removeAddonLine = (id: number) => setAddonLines((current) => current.filter((line) => line.id !== id));
  const resetForm = () => {
    setFacilityTypeId(""); setFromDate(today); setToDate(today); setFromTime("09:00"); setToTime("17:00");
    setCustomerId(""); setCustomerName(""); setCustomerPhone(`${COUNTRY_DIAL_CODES[DEFAULT_COUNTRY]} `); setCustomerEmail(""); setCustomerCountry(DEFAULT_COUNTRY); setPaymentMethod("card");
    setNotes(""); setAddonLines([]); setAttemptedSubmit(false); setExistingBookingId(""); setExistingBookingQuery(""); setPartnerEntityId(""); setDayInfo(null);
  };

  const create = trpc.platform.facilityBookings.create.useMutation({
    onSuccess: (data) => {
      utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.bookingConfirmed"));
      if (pricing && selectedFacility) {
        setCreated({
          facilityName: selectedFacility.name, customerName: (data.customer as any)?.fullName || customerName.trim(), bookingDate: (data.booking as any).bookingDate,
          customerPhone: (data.customer as any)?.phone || (phoneEntered ? customerPhone.trim() : null),
          ...receiptPeriod(selectedFacility.pricingMethod, (data.booking as any).bookingDate, (data.booking as any).startTime, quantity),
          bookingNumber: (data.booking as any).id ?? null,
          durationLabel: selectedFacility.pricingMethod === "daily" ? bilingualDuration("day", quantity) : selectedFacility.pricingMethod === "hourly" ? bilingualDuration("hour", quantity) : null,
          facilityAmount: pricing.facilityAmount, addons: (pricing.addons as any[]).map((addon) => ({ name: addon.addonServiceName, quantity: addon.quantity, amount: addon.amount })),
          notes: notes.trim() || null, totalAmount: pricing.totalAmount,
          partnerEntityName: (pricing as any).partnerEntity?.name || null, discountPercentage: (pricing as any).discountPercentage || null, discountAmount: (pricing as any).discountAmount,
          vatAmount: (pricing as any).vatAmount, vatPercentage: (pricing as any).vatPercent, feeAmount: (pricing as any).feeAmount,
          paymentStatus: "booking", paymentMethod,
        });
      }
      resetForm();
    },
    onError: (error) => toast.error(error.message),
  });
  const addAddon = trpc.platform.facilityBookings.addAddon.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.addonsLogged")); resetForm(); },
    onError: (error) => toast.error(error.message),
  });
  const updateBooking = trpc.platform.facilityBookings.update.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.bookingUpdated")); setEditingBookingId(null); },
    onError: (error) => toast.error(error.message),
  });
  const cancelBooking = trpc.platform.facilityBookings.cancel.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.bookingCancelled")); },
    onError: (error) => toast.error(error.message),
  });
  // PRD Round 14 (Client feedback, 25/9/2026): a permanent, reusable Delete
  // action offered only once a booking is already cancelled — replaces the
  // Cancel button in place, protected by a plain confirm() dialog (same
  // convention already used for the Customer Directory's Remove action).
  const deleteBooking = trpc.platform.facilityBookings.delete.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); toast.success(t("facility.bookingDeleted")); },
    onError: (error) => toast.error(error.message),
  });
  const confirmDeleteBooking = (booking: any) => {
    if (!window.confirm(t("facility.confirmDeleteBooking"))) return;
    deleteBooking.mutate({ id: booking.id });
  };
  const addPayment = trpc.platform.facilityBookings.addPayment.useMutation({
    onSuccess: () => { utils.platform.facilityBookings.list.invalidate(); utils.platform.finance.invalidate(); toast.success(t("facility.paymentRecorded")); setPayingBooking(null); },
    onError: (error) => toast.error(error.message),
  });
  const confirmAddPayment = () => {
    if (!payingBooking) return;
    setPaymentAttempted(true);
    if (paymentMethodForPayment === "mixed" && !isMixedPaymentValid(mixedPaymentForPayment, payingBooking.totalAmount)) return toast.error(t("tickets.mixedMismatch"));
    addPayment.mutate({
      bookingId: payingBooking.id, paymentMethod: paymentMethodForPayment, businessDate: today,
      cashAmount: paymentMethodForPayment === "mixed" ? (mixedPaymentForPayment.cash || "0") : undefined,
      cardAmount: paymentMethodForPayment === "mixed" ? (mixedPaymentForPayment.card || "0") : undefined,
      bankAmount: paymentMethodForPayment === "mixed" ? (mixedPaymentForPayment.bank || "0") : undefined,
    });
  };
  // PRD Round 14, Section 5 (fixed per client follow-up): must compare the
  // actual reservation period, not the standalone "Date" field — for a
  // daily facility that's the From/To range, not a single day.
  const conflictFromDate = selectedFacility?.pricingMethod === "daily" ? fromDate : bookingDate;
  const conflictToDate = selectedFacility?.pricingMethod === "daily" ? toDate : bookingDate;
  const hourlyNew = selectedFacility?.pricingMethod === "hourly";
  // PRD Round 20, item A1: the blocking booking's period — times for an
  // hourly slot, or the whole day(s) for a daily or fixed-price booking.
  const overlapText = (overlap: { from: string; to: string; wholeDay?: boolean }) => overlap.wholeDay
    ? t("facility.alreadyReservedDay", { date: overlap.from })
    : t("facility.alreadyReserved", { from: overlap.from, to: overlap.to });
  const { data: bookingConflict } = trpc.platform.facilityBookings.checkConflict.useQuery(
    { facilityTypeId: Number(facilityTypeId) || 0, fromDate: conflictFromDate, toDate: conflictToDate, ...(hourlyNew && quantity > 0 ? { startTime: fromTime, hours: quantity } : {}) },
    { enabled: bookingMode === "new" && Boolean(facilityTypeId && conflictFromDate && conflictToDate) },
  );
  // PRD Round 18, item 4.5: the same conflict warning while editing, with
  // the booking's own current slot excluded.
  const editFacility = editingBooking ? facilityTypes.find((entry) => entry.id === editingBooking.facilityTypeId) : null;
  const editToDate = editFacility?.pricingMethod === "daily" && Number(editQuantity) > 0 ? addDaysIso(editDate, Number(editQuantity) - 1) : editDate;
  // PRD Round 20, item B3: an hourly booking is edited by its start and end
  // time (the duration follows), with the same overlap check as A1.
  const editHourly = editFacility?.pricingMethod === "hourly";
  const editHours = editHourly ? hoursBetween(editStartTime, editEndTime) : 0;
  const { data: editConflict } = trpc.platform.facilityBookings.checkConflict.useQuery(
    { facilityTypeId: editingBooking?.facilityTypeId || 0, fromDate: editDate, toDate: editToDate, excludeBookingId: editingBooking?.id, ...(editHourly && editStartTime && editHours > 0 ? { startTime: editStartTime, hours: editHours } : {}) },
    { enabled: Boolean(editingBookingId && editingBooking && editDate && editToDate) },
  );
  // PRD Round 14 follow-up, item 2: visual availability calendar/timeline —
  // fetched as soon as a facility is picked, before any date is chosen, so
  // the From/To calendar can highlight already-booked days immediately.
  const { data: facilityAvailabilityRaw = [] } = trpc.platform.facilityBookings.listForFacility.useQuery(
    { facilityTypeId: Number(facilityTypeId) || 0 },
    { enabled: bookingMode === "new" && Boolean(facilityTypeId) },
  );
  const facilityAvailability = facilityAvailabilityRaw as FacilityAvailabilityBooking[];
  const dailyAvailability = useDailyAvailability(facilityAvailability);
  const [dayInfo, setDayInfo] = useState<FacilityAvailabilityBooking[] | null>(null);
  const showDayInfo = (date: Date) => setDayInfo(dailyAvailability.byDate.get(toIsoDateLocal(date)) || null);
  const dayHasBooking = (date: Date) => dailyAvailability.byDate.has(toIsoDateLocal(date));
  const dayInfoFooter = dayInfo && <div className="border-t border-divider"><BookingInfoList bookings={dayInfo}/></div>;
  const startEdit = (row: any) => {
    const booking = row.booking;
    setEditingBookingId(booking.id); setEditingBooking(booking); setEditDate(toIsoDateString(booking.bookingDate)); setEditQuantity(String(booking.quantity));
    setEditCustomerName(booking.customerName || row.customer?.fullName || ""); setEditPartnerEntityId(booking.partnerEntityId ? String(booking.partnerEntityId) : "");
    setEditStartTime(booking.startTime || ""); setEditEndTime(booking.startTime ? addHoursToTime(booking.startTime, Number(booking.quantity)) : ""); setEditNotes(booking.notes || "");
    const existingPhone = String(row.customer?.phone || "");
    setEditCustomerHasPhone(existingPhone.replace(/\D/g, "").length >= 7); setEditCustomerPhone(existingPhone.replace(/\D/g, "").length >= 7 ? existingPhone : `${COUNTRY_DIAL_CODES[DEFAULT_COUNTRY]} `);
  };
  // PRD Round 6, item 3: reprint a past facility booking's receipt — data
  // (booking + addons) is already returned by facilityBookings.list, so this
  // mirrors TicketDeskPage's reprintPurchase without needing an extra fetch.
  const reprintBooking = async (row: any) => {
    setReprintingId(row.booking.id);
    const facility = facilityTypes.find((entry) => entry.id === row.booking.facilityTypeId);
    const quantity = Number(row.booking.quantity);
    // PRD Round 10: the facility booking's VAT rate isn't itself snapshotted
    // (only the resulting vatAmount is), so it's derived here from the
    // stored amounts — vatAmount was computed on the already-discounted
    // facilityAmount directly, with no separate discount to subtract first.
    // PRD Round 13: vatAmount is now the facility line's VAT plus every
    // add-on's own VAT combined. Reconstructing one flat rate by dividing
    // that combined total by the combined base drifts a clean 5% into
    // "5.01%" purely from independently baisa-rounded amounts being summed
    // first — so each component's own rate is reconstructed separately
    // (each still a single division, not a sum-of-roundings) and only
    // blended into one derived number when they genuinely differ.
    const facilityAmountNumber = Number(row.booking.facilityAmount || 0);
    const addonsAmountNumber = Number(row.booking.addonsAmount || 0);
    const addonVatAmountTotal = (row.addons as any[]).reduce((sum, addon) => sum + Number(addon.vatAmount || 0), 0);
    const facilityVatAmountNumber = Number(row.booking.vatAmount || 0) - addonVatAmountTotal;
    const componentRates = [
      facilityAmountNumber > 0 ? ((facilityVatAmountNumber / facilityAmountNumber) * 100).toFixed(2) : null,
      ...(row.addons as any[]).map((addon: any) => Number(addon.amount) > 0 ? ((Number(addon.vatAmount || 0) / Number(addon.amount)) * 100).toFixed(2) : null),
    ].filter((rate): rate is string => rate !== null);
    const distinctComponentRates = new Set(componentRates);
    const taxableBase = facilityAmountNumber + addonsAmountNumber;
    const vatPercentage = distinctComponentRates.size === 1
      ? distinctComponentRates.values().next().value!
      : (taxableBase > 0 ? ((Number(row.booking.vatAmount || 0) / taxableBase) * 100).toFixed(2) : "0.00");
    // facility_bookings only stores discountPercentage, not the raw discount
    // amount, so a reprint has to reconstruct it: facilityAmountNumber is
    // already post-discount, so the pre-discount base is recovered by
    // dividing back out the percentage.
    const discountPct = Number(row.booking.discountPercentage || 0);
    const discountAmount = discountPct > 0 ? (facilityAmountNumber / (1 - discountPct / 100)) - facilityAmountNumber : 0;
    const data: FacilityReceiptData = {
      facilityName: row.booking.facilityTypeName, customerName: row.customer?.fullName || row.booking.customerName || t("facility.noCustomerName"),
      bookingDate: row.booking.bookingDate,
      customerPhone: row.customer?.phone || null,
      ...receiptPeriod(facility?.pricingMethod, row.booking.bookingDate, row.booking.startTime, quantity),
      bookingNumber: row.booking.id,
      durationLabel: facility?.pricingMethod === "daily" ? bilingualDuration("day", quantity) : facility?.pricingMethod === "hourly" ? bilingualDuration("hour", quantity) : null,
      facilityAmount: row.booking.facilityAmount, addons: (row.addons as any[]).map((addon: any) => ({ name: addon.addonServiceName, quantity: addon.quantity, amount: addon.amount })),
      notes: row.booking.notes || null, totalAmount: row.booking.totalAmount,
      partnerEntityName: row.booking.partnerEntityName || null, discountPercentage: row.booking.discountPercentage || null, discountAmount: discountAmount.toFixed(3),
      vatAmount: row.booking.vatAmount, vatPercentage, feeAmount: row.booking.feeAmount,
      paymentStatus: row.booking.status === "booking" ? "booking" : "confirmed",
      paymentMethod: row.booking.paymentMethod, cashAmount: row.booking.cashAmount, cardAmount: row.booking.cardAmount, bankAmount: row.booking.bankAmount,
    };
    setCreated(data);
    setReprintedBookingId(row.booking.id);
    if (await printFacilityReceiptViaAgent(data)) toast.success(t("tickets.sentToPrinter"));
    else toast.success(t("tickets.readyToReprint"));
    setReprintingId(null);
  };
  const saveEdit = (booking: any) => {
    const facility = facilityTypes.find((entry) => entry.id === booking.facilityTypeId);
    const hourly = facility?.pricingMethod === "hourly";
    const quantityForEdit = hourly ? editHours : Number(editQuantity);
    if (facility?.pricingMethod !== "fixed" && !(quantityForEdit > 0)) return toast.error(t(hourly ? "facility.endAfterStart" : "facility.enterQuantity"));
    if (!editCustomerName.trim() || (!editCustomerHasPhone && editCustomerPhone.replace(/\D/g, "").length < 7)) return toast.error(t("facility.nameAndPhoneRequired"));
    if (editConflict?.timeOverlap) return toast.error(overlapText(editConflict.timeOverlap));
    updateBooking.mutate({
      id: booking.id, bookingDate: editDate, quantity: facility?.pricingMethod === "fixed" ? undefined : quantityForEdit, customerName: editCustomerName.trim(),
      notes: editNotes,
      ...(!editCustomerHasPhone ? { customerPhone: editCustomerPhone.trim() } : {}),
      ...(hourly && editStartTime ? { startTime: editStartTime } : {}),
      ...(booking.status === "booking" ? { partnerEntityId: editPartnerEntityId ? Number(editPartnerEntityId) : null } : {}),
    });
  };
  const confirmCancelBooking = () => {
    if (!cancelingBooking) return;
    cancelBooking.mutate({ id: cancelingBooking.id, reason: cancelReason.trim() || undefined });
    setCancelingBooking(null);
  };

  const facilityInvalid = bookingMode === "new" && !facilityTypeId;
  const quantityInvalid = bookingMode === "new" && selectedFacility?.pricingMethod !== "fixed" && !(quantity > 0);
  const existingBookingInvalid = bookingMode === "addonsOnly" && !existingBookingId;
  const addonsRequiredInvalid = bookingMode === "addonsOnly" && validAddonLines.length === 0;

  const submit = () => {
    setAttemptedSubmit(true);
    if (bookingMode === "new") {
      if (facilityInvalid) return toast.error(t("facility.chooseFacility"));
      if (quantityInvalid) return toast.error(t("facility.enterQuantity"));
      if (matchedCustomerUnconfirmed && !customerId) return toast.error(t("tickets.confirmMatchedCustomer"));
      if (customerInvalid) return toast.error(t("facility.nameAndPhoneRequired"));
      if (bookingConflict?.timeOverlap) return toast.error(overlapText(bookingConflict.timeOverlap));
      create.mutate({
        // Client feedback (Round 14 follow-up): a daily facility's actual
        // reservation start is fromDate — the standalone "Date" field below
        // was a second, disconnected date that defaulted to today and was
        // never kept in sync, so a multi-day booking's stored bookingDate
        // (and thus every downstream conflict check) had no real relation
        // to the period actually being reserved.
        facilityTypeId: Number(facilityTypeId), bookingDate: selectedFacility?.pricingMethod === "daily" ? fromDate : bookingDate,
        startTime: selectedFacility?.pricingMethod === "hourly" ? fromTime : undefined,
        quantity: selectedFacility?.pricingMethod === "fixed" ? 1 : quantity,
        addons: validAddonLines.map((line) => ({ addonServiceId: Number(line.addonServiceId), quantity: Number(line.quantity) })),
        customerId: customerId ? Number(customerId) : undefined,
        customerName: customerName.trim() || undefined, customerPhone: phoneEntered ? customerPhone.trim() : undefined,
        customerEmail: customerEmail.trim() || undefined, customerCountry: customerCountry || undefined,
        paymentMethod, notes: notes.trim() || undefined,
        partnerEntityId: partnerEntityId ? Number(partnerEntityId) : undefined,
      });
    } else {
      if (existingBookingInvalid) return toast.error(t("facility.chooseExistingBooking"));
      if (addonsRequiredInvalid) return toast.error(t("facility.addAtLeastOneAddon"));
      addAddon.mutate({
        bookingId: Number(existingBookingId), businessDate: bookingDate,
        addons: validAddonLines.map((line) => ({ addonServiceId: Number(line.addonServiceId), quantity: Number(line.quantity) })),
      });
    }
  };

  const printReceipt = async (width: "80" | "58") => {
    if (created && (await printFacilityReceiptViaAgent(created))) { toast.success(t("tickets.sentToPrinter")); return; }
    setReceiptWidth(width);
    // PRD Round 14, Section 4: see the matching comment in
    // TicketDeskPage.tsx's printReceipt — a bare setTimeout(fn, 0) can
    // print before the width-class change has actually painted.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    if (created) toast.message(t("tickets.printAgentNotFound"));
  };

  return <>
    <PageHeader eyebrow={t("facility.eyebrow")} title={t("facility.title")} description={t("facility.description")}/>
    <div className="grid gap-6 xl:grid-cols-[.88fr_1.12fr]">
      <div className="space-y-6">
        <Surface>
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-serif text-2xl tracking-[-.04em]">{t("facility.newBooking")}</h2><p className="mt-1.5 text-xs leading-5 text-muted">{bookingMode === "new" ? t("facility.newBookingHint") : t("facility.addonsOnlyHint")}</p></div></div>
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-well p-1">
            <button onClick={() => { setBookingMode("new"); setAttemptedSubmit(false); }} className={cx("rounded-xl py-2 text-xs font-semibold transition", bookingMode === "new" ? "bg-white shadow-sm text-ink" : "text-muted hover:text-ink")}>{t("facility.modeNewBooking")}</button>
            <button onClick={() => { setBookingMode("addonsOnly"); setAttemptedSubmit(false); }} className={cx("rounded-xl py-2 text-xs font-semibold transition", bookingMode === "addonsOnly" ? "bg-white shadow-sm text-ink" : "text-muted hover:text-ink")}>{t("facility.modeAddonsOnly")}</button>
          </div>
          <div className="mt-5 grid gap-4">
            {bookingMode === "new" ? <>
              <Field label={t("facility.facility")} error={attemptedSubmit && facilityInvalid ? t("common.required") : undefined}>
                <SelectField value={facilityTypeId} onChange={(event) => { setFacilityTypeId(event.target.value); setDayInfo(null); }} className={attemptedSubmit && facilityInvalid ? "border-danger ring-1 ring-danger/30" : undefined}>
                  <option value="">{t("facility.chooseFacility")}</option>
                  {facilityTypes.map((facility) => <option key={facility.id} value={facility.id}>{facility.name} — {money(facility.rate)} {t(facilityMethodLabelKey[facility.pricingMethod])}</option>)}
                </SelectField>
              </Field>
              {selectedFacility?.pricingMethod === "daily" && <div className="grid grid-cols-2 gap-3">
                <Field label={t("facility.fromDate")} error={attemptedSubmit && quantityInvalid ? t("common.required") : undefined}>
                  <DateField
                    value={fromDate} onChange={setFromDate}
                    modifiers={{ booked: dailyAvailability.bookedDates }} modifiersClassNames={{ booked: "bg-danger-bg text-danger" }}
                    onDayClick={showDayInfo} keepOpenWhen={dayHasBooking} footer={dayInfoFooter}
                  />
                </Field>
                <Field label={t("facility.toDate")}>
                  <DateField
                    value={toDate} min={fromDate} onChange={setToDate}
                    modifiers={{ booked: dailyAvailability.bookedDates }} modifiersClassNames={{ booked: "bg-danger-bg text-danger" }}
                    onDayClick={showDayInfo} keepOpenWhen={dayHasBooking} footer={dayInfoFooter}
                  />
                </Field>
              </div>}
              {selectedFacility?.pricingMethod === "hourly" && <div className="grid grid-cols-2 gap-3">
                <Field label={t("facility.fromTime")} error={attemptedSubmit && quantityInvalid ? t("common.required") : undefined}><TextField type="time" value={fromTime} onChange={(event) => setFromTime(event.target.value)}/></Field>
                <Field label={t("facility.toTime")}><TextField type="time" value={toTime} onChange={(event) => setToTime(event.target.value)}/></Field>
              </div>}
              {selectedFacility && selectedFacility.pricingMethod !== "fixed" && <p className="-mt-2 text-[11px] text-subtle">{selectedFacility.pricingMethod === "daily" ? `${quantity} ${quantity === 1 ? t("facility.day") : t("facility.daysWord")}` : `${quantity.toFixed(2)} ${t("facility.hoursWord")}`} · {t("facility.rateNotEditable")}</p>}
              {selectedFacility?.pricingMethod !== "daily" && <Field label={t("common.date")}><DateField value={bookingDate} onChange={setBookingDate}/></Field>}
              {selectedFacility?.pricingMethod === "hourly" && bookingDate && <HourlyAvailabilityTimeline bookings={facilityAvailability} date={bookingDate}/>}
              {hourlyNew && bookingConflict?.timeOverlap && <div className="rounded-2xl bg-danger-bg px-4 py-3 text-xs font-semibold text-danger">
                {overlapText(bookingConflict.timeOverlap)} — #{bookingConflict.timeOverlap.referenceNumber} {bookingConflict.timeOverlap.customerName || ""}
              </div>}
              {bookingConflict && !hourlyNew && <div className="rounded-2xl bg-danger-bg px-4 py-3 text-xs text-danger">
                <b className="block font-semibold">{bookingConflict.timeOverlap ? overlapText(bookingConflict.timeOverlap) : t("facility.conflictWarning")}</b>
                <span className="mt-1 block">
                  {t("facility.conflictReference")} #{bookingConflict.referenceNumber} — {bookingConflict.customerName || t("facility.noCustomerName")}
                  {bookingConflict.status && <> — {bookingConflict.status === "booking" ? t("facility.statusBookingPill") : t("facility.statusConfirmedPill")}</>}
                  {bookingConflict.status === "booking" && bookingConflict.hoursRemaining !== null && ` (${t("facility.hoursRemaining", { hours: Math.round(bookingConflict.hoursRemaining) })})`}
                </span>
              </div>}
              <div className="rounded-2xl border border-divider bg-well p-4">
                {customerId ? <div className="flex items-center justify-between gap-3"><div><span className="block text-xs font-semibold text-success">{t("tickets.savedSelected")}</span><span className="mt-1 block text-xs text-muted">{t("tickets.idPrefix")} {customerId}</span></div><SecondaryButton onClick={changeCustomer}>{t("tickets.change")}</SecondaryButton></div> : <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("common.country")}><CountryField value={customerCountry} onChange={(country) => { setCustomerPhone((current) => applyCountryDialCode(current, customerCountry, country)); setCustomerCountry(country); }}/></Field>
                    <Field label={t("customers.phoneNumber")} error={attemptedSubmit && customerInvalid && !phoneResolved ? t("common.required") : undefined}>
                      <TextField value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} inputMode="tel" dir="ltr" placeholder="+968 …" className={attemptedSubmit && customerInvalid && !phoneResolved ? "border-danger ring-1 ring-danger/30" : undefined}/>
                    </Field>
                  </div>
                  <p className="mt-2 text-[11px] text-subtle">{t("facility.customerRequiredHint")}</p>
                  {phoneLookupEnabled && phoneChecking && <p className="mt-2 text-xs text-muted">{t("tickets.checkingPhone")}</p>}
                  {phoneResolved && phoneMatch && <div className={cx("mt-3 flex items-center justify-between gap-3 rounded-2xl px-4 py-3", attemptedSubmit && matchedCustomerUnconfirmed ? "bg-danger-bg ring-1 ring-danger/30" : "bg-success-bg")}><div className="min-w-0"><span className={cx("block text-xs font-semibold", attemptedSubmit && matchedCustomerUnconfirmed ? "text-danger" : "text-success")}>{attemptedSubmit && matchedCustomerUnconfirmed ? t("tickets.confirmMatchedCustomer") : t("tickets.existingCustomerFound")}</span><span className="mt-1 block truncate text-xs text-muted">{phoneMatch.fullName}{phoneMatch.email ? ` · ${phoneMatch.email}` : ""}</span></div><SecondaryButton onClick={useMatchedCustomer}>{t("tickets.useThisCustomer")}</SecondaryButton></div>}
                  {isNewCustomerFlow && <div className="mt-3 grid gap-3">
                    <Field label={t("tickets.fullName")} error={attemptedSubmit && customerInvalid && !customerName.trim() ? t("common.required") : undefined}><TextField value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Customer full name" autoComplete="off" className={attemptedSubmit && customerInvalid && !customerName.trim() ? "border-danger ring-1 ring-danger/30" : undefined}/></Field>
                    <Field label={t("tickets.email")}><TextField type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} placeholder="name@example.com"/></Field>
                  </div>}
                </>}
              </div>
              <Field label={t("common.description")}><TextField value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t("common.optional")}/></Field>
              <Field label={t("tickets.paymentMethod")}><SelectField value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)}><option value="cash">{t("tickets.cash")}</option><option value="card">{t("tickets.card")}</option><option value="bank">{t("tickets.bank")}</option><option value="mixed">{t("tickets.mixed")}</option></SelectField></Field>
              {partnerEntities.length > 0 && <Field label={t("tickets.partnerEntity")} hint={t("facility.partnerEntityHint")}><SelectField value={partnerEntityId} onChange={(event) => setPartnerEntityId(event.target.value)}><option value="">{t("tickets.noPartnerEntity")}</option>{partnerEntities.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}</SelectField></Field>}
            </> : <>
              <Field label={t("facility.findBooking")} error={attemptedSubmit && existingBookingInvalid ? t("common.required") : undefined}>
                <SearchField value={existingBookingQuery} onChange={(value) => { setExistingBookingQuery(value); setExistingBookingId(""); }} placeholder={t("facility.findBookingPlaceholder")}/>
              </Field>
              {existingBookingQuery.trim() && !existingBookingId && <div className="max-h-44 overflow-y-auto rounded-2xl border border-divider bg-well">{(existingBookingResults as any[]).filter((row: any) => row.booking.status !== "cancelled").length ? (existingBookingResults as any[]).filter((row: any) => row.booking.status !== "cancelled").slice(0, 6).map((row: any) => <button key={row.booking.id} onClick={() => { setExistingBookingId(String(row.booking.id)); setExistingBookingQuery(`${row.booking.facilityTypeName} — ${row.booking.customerName || t("facility.noCustomerName")}`); }} className="flex w-full items-center justify-between gap-3 border-b border-divider px-4 py-3 text-left last:border-0 hover:bg-[#eaf6f8]"><span><b className="block text-sm">{row.booking.facilityTypeName}</b><span className="mt-1 block text-xs text-muted">{row.booking.customerName || t("facility.noCustomerName")} · {dateLabel(row.booking.bookingDate)}</span></span><span className="text-xs font-semibold text-accent">{t("tickets.select")}</span></button>) : <div className="p-4 text-xs text-muted">{t("facility.noBookingsMatch")}</div>}</div>}
              {selectedExistingBooking && <div className="rounded-2xl bg-success-bg px-4 py-3 text-xs text-success">{t("facility.addingTo")}: <b>{selectedExistingBooking.booking.facilityTypeName}</b> — {dateLabel(selectedExistingBooking.booking.bookingDate)} ({money(selectedExistingBooking.booking.totalAmount)} {t("facility.soFar")})</div>}
              <Field label={t("facility.addonDate")}><DateField value={bookingDate} onChange={setBookingDate}/></Field>
            </>}
          </div>
        </Surface>
        <Surface>
          <div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="font-serif text-2xl tracking-[-.04em]">{t("facility.bookingsList")}</h2><p className="mt-1.5 text-xs leading-5 text-muted">{t("facility.bookingsListHint")}</p></div><StatusPill>{bookingRows.length}</StatusPill></div>
          <SearchField value={bookingListQuery} onChange={setBookingListQuery} placeholder={t("facility.findBookingPlaceholder")}/>
          <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={heldDepositsOnly} onChange={(event) => setHeldDepositsOnly(event.target.checked)}/>{t("deposit.filterHeld")}{heldDepositCount > 0 && <StatusPill tone="info">{heldDepositCount}</StatusPill>}</label>
          <div className="mt-4">{bookingsLoading ? <LoadingState/> : bookingRows.length ? <div className="divide-y divide-divider">{(bookingRows as any[]).slice(0, 30).map((row: any) => { const expanded = expandedBookingId === row.booking.id; const cancelled = row.booking.status === "cancelled"; const awaitingPayment = row.booking.status === "booking"; const editing = editingBookingId === row.booking.id; const rowFacility = facilityTypes.find((entry) => entry.id === row.booking.facilityTypeId); return <div key={row.booking.id} className="py-3">
            <button onClick={() => { setExpandedBookingId(expanded ? null : row.booking.id); setRowAddonServiceId(""); setRowAddonQuantity("1"); setEditingBookingId(null); }} className="grid w-full grid-cols-[1fr_.7fr_.6fr] items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-fill">
              <div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{row.booking.facilityTypeName}</span>{cancelled && <StatusPill tone="danger">{t("facility.statusCancelledPill")}</StatusPill>}{awaitingPayment && <StatusPill tone="warning">{t("facility.statusBookingPill")}</StatusPill>}{depositByBooking.get(row.booking.id)?.status === "held" && <StatusPill tone="info">{t("deposit.heldPill")}</StatusPill>}</div><div className="mt-1 truncate text-xs text-muted">{row.customer?.fullName || row.booking.customerName || t("facility.noCustomerName")}</div></div>
              <span className="text-xs text-muted">{dateLabel(row.booking.bookingDate)}</span>
              <b className={cx("text-right text-sm", cancelled && "text-muted line-through")}>{money(row.booking.totalAmount)}</b>
            </button>
            {expanded && <div className="mt-3 rounded-2xl bg-well p-4">
              <div className="grid gap-1.5 text-xs">
                {(row.customer?.phone || row.customer?.email) && <div className="mb-1 text-muted">{[row.customer?.phone, row.customer?.email].filter(Boolean).join(" · ")}</div>}
                <div className="flex justify-between"><span className="text-muted">{row.booking.facilityTypeName}</span><span>{money(row.booking.facilityAmount)}</span></div>
                {(row.addons as any[]).map((addon: any) => <div key={addon.id} className="flex justify-between"><span className="text-muted">{addon.addonServiceName} ×{addon.quantity}</span><span>{money(addon.amount)}</span></div>)}
                {row.booking.notes && <div className="mt-1 text-muted">{row.booking.notes}</div>}
                <div className="mt-1.5 flex justify-between border-t border-divider pt-1.5 font-semibold"><span>{awaitingPayment ? t("facility.amountDue") : t("common.total")}</span><span>{money(row.booking.totalAmount)}</span></div>
                <div className="flex justify-between text-muted"><span>{t("tickets.paymentMethod")}</span><span className="capitalize">{t(`tickets.${row.booking.paymentMethod || "cash"}` as TranslationKey)}</span></div>
                {awaitingPayment && <div className="mt-1 font-semibold text-warning">{t("facility.statusBookingHint")}</div>}
                {cancelled && <div className="mt-1 text-danger">{row.booking.cancelKind === "auto" ? t("facility.cancelledAutoNote") : t("facility.cancelledManualNote", { name: row.cancelledByName || t("facility.staffFallback") })}</div>}
                {cancelled && row.booking.cancelKind !== "auto" && row.booking.cancelReason && <div className="mt-1 text-danger">{t("facility.cancelReasonNote")}: {row.booking.cancelReason}</div>}
              </div>
              {(() => { const deposit = depositByBooking.get(row.booking.id); if (!deposit && cancelled) return null; return <div className="mt-3 rounded-xl border border-divider bg-white px-3 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 font-semibold"><KeyRound size={13} className="text-accent"/>{t("deposit.title")}</span>{deposit ? <StatusPill tone={deposit.status === "held" ? "info" : deposit.status === "returned" ? "success" : "warning"}>{t(`deposit.status_${deposit.status}` as TranslationKey)}</StatusPill> : <span className="text-muted">{t("deposit.none")}</span>}</div>
                {deposit && <div className="mt-1.5 text-muted"><span className="font-mono">{depositReceiptNumber(Number(deposit.id))}</span> · {money(deposit.amount)} · {deposit.paymentMethod === "card" ? t("tickets.card") : t("tickets.cash")} · {dateLabel(deposit.businessDate)}{deposit.status !== "held" && <> · {t("deposit.refunded")} {money(deposit.refundAmount)}{Number(deposit.deductionAmount) > 0 ? ` · ${t("deposit.deducted")} ${money(deposit.deductionAmount)}${deposit.deductionReason ? ` (${deposit.deductionReason})` : ""}` : ""}</>}</div>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {!deposit && !cancelled && <SecondaryButton onClick={() => { setDepositForm({ amount: "", paymentMethod: "card", businessDate: today }); setDepositBooking(row.booking); }}>{t("deposit.add")}</SecondaryButton>}
                  {deposit?.status === "held" && <PrimaryButton onClick={() => { setSettleForm({ outcome: "returned", deductionAmount: "", deductionReason: "", refundMethod: deposit.paymentMethod, businessDate: today }); setSettlingDeposit({ deposit, booking: row.booking }); }}>{t("deposit.settle")}</PrimaryButton>}
                  {deposit && <SecondaryButton onClick={() => printDeposit(depositReceiptData(deposit, row.booking, deposit.status === "held" ? "received" : "settled"))}><Printer size={14} className="mr-1.5"/>{deposit.status === "held" ? t("deposit.printReceipt") : t("deposit.printSettlement")}</SecondaryButton>}
                  {deposit && deposit.status !== "held" && !cancelled && <SecondaryButton onClick={() => { setDepositForm({ amount: "", paymentMethod: "card", businessDate: today }); setDepositBooking(row.booking); }}>{t("deposit.addAnother")}</SecondaryButton>}
                </div>
              </div>; })()}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-divider pt-4">
                <SecondaryButton onClick={() => reprintBooking(row)} disabled={reprintingId === row.booking.id}><Printer size={14} className="mr-1.5"/>{t("facility.reprintReceipt")}</SecondaryButton>
                {awaitingPayment && <PrimaryButton onClick={() => { setPaymentMethodForPayment(row.booking.paymentMethod || "card"); setMixedPaymentForPayment(blankMixedPaymentValues); setPaymentAttempted(false); setPayingBooking(row.booking); }}>{t("facility.addPayment")}</PrimaryButton>}
                {!cancelled && <SecondaryButton onClick={() => (editing ? setEditingBookingId(null) : startEdit(row))}><Pencil size={14} className="mr-1.5"/>{t("facility.editBooking")}</SecondaryButton>}
                {!cancelled && <SecondaryButton onClick={() => { setCancelReason(""); setCancelingBooking(row.booking); }} className="text-danger hover:bg-danger-bg"><Ban size={14} className="mr-1.5"/>{t("facility.cancelBooking")}</SecondaryButton>}
                {cancelled && <SecondaryButton onClick={() => confirmDeleteBooking(row.booking)} disabled={deleteBooking.isPending} className="text-danger hover:bg-danger-bg"><Trash2 size={14} className="mr-1.5"/>{t("facility.deleteBooking")}</SecondaryButton>}
              </div>
              {reprintedBookingId === row.booking.id && <div className="mt-3 flex flex-wrap gap-2">
                <SecondaryButton onClick={() => printReceipt("80")}><Printer size={14} className="mr-2"/>{t("tickets.print80")}</SecondaryButton>
                <SecondaryButton onClick={() => printReceipt("58")}><Printer size={14} className="mr-2"/>{t("tickets.print58")}</SecondaryButton>
              </div>}
              {editing && <div className="mt-4 border-t border-divider pt-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-[.14em] text-subtle">{t("facility.editBooking")}</div>
                <div className="mb-2 grid gap-2 sm:grid-cols-2">
                  <Field label={t("tickets.fullName")}><TextField value={editCustomerName} onChange={(event) => setEditCustomerName(event.target.value)} placeholder={t("facility.purchaserNamePlaceholder")}/></Field>
                  <Field label={t("customers.phoneNumber")} hint={editCustomerHasPhone ? t("facility.phoneFromCustomer") : undefined}><TextField value={editCustomerPhone} onChange={(event) => setEditCustomerPhone(event.target.value)} disabled={editCustomerHasPhone} inputMode="tel" dir="ltr" placeholder="+968 …"/></Field>
                </div>
                <div className="mb-2 grid gap-2 sm:grid-cols-2">
                  {awaitingPayment && partnerEntities.length > 0 && <Field label={t("tickets.partnerEntity")} hint={t("facility.editPartnerHint")}><SelectField value={editPartnerEntityId} onChange={(event) => setEditPartnerEntityId(event.target.value)}><option value="">{t("facility.noPartner")}</option>{partnerEntities.map((entity: any) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}</SelectField></Field>}
                  {rowFacility?.pricingMethod === "hourly" && <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                    <Field label={t("facility.fromTime")}><TextField type="time" value={editStartTime} onChange={(event) => setEditStartTime(event.target.value)}/></Field>
                    <Field label={t("facility.toTime")}><TextField type="time" value={editEndTime} onChange={(event) => setEditEndTime(event.target.value)}/></Field>
                  </div>}
                </div>
                <div className="mb-2"><TextField value={editNotes} onChange={(event) => setEditNotes(event.target.value)} placeholder={t("facility.notesPlaceholder")}/></div>
                {editConflict?.timeOverlap ? <div className="mb-2 rounded-xl bg-danger-bg px-3 py-2 text-xs font-semibold text-danger">{overlapText(editConflict.timeOverlap)} (#{editConflict.timeOverlap.referenceNumber})</div>
                  : editConflict && rowFacility?.pricingMethod !== "hourly" && <div className="mb-2 rounded-xl bg-warning-bg px-3 py-2 text-xs text-warning">{t("facility.editConflict", { ref: editConflict.referenceNumber, name: editConflict.customerName || "—" })}</div>}
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <DateField value={editDate} onChange={setEditDate}/>
                  {rowFacility && rowFacility.pricingMethod === "hourly" && <div className="flex items-center text-xs text-muted">{editHours > 0 ? `${editHours.toFixed(2)} ${t("facility.hoursWord")}` : t("facility.endAfterStart")}</div>}
                  {rowFacility && rowFacility.pricingMethod === "daily" && <TextField type="number" min={0.5} step={rowFacility.pricingMethod === "hourly" ? "0.5" : "1"} value={editQuantity} onChange={(event) => setEditQuantity(event.target.value)} placeholder={rowFacility.pricingMethod === "daily" ? t("facility.newDurationDays") : t("facility.newDurationHours")}/>}
                  <PrimaryButton onClick={() => saveEdit(row.booking)} pending={updateBooking.isPending}>{t("facility.saveChanges")}</PrimaryButton>
                </div>
              </div>}
              {!cancelled && <div className="mt-4 border-t border-divider pt-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-[.14em] text-subtle">{t("facility.addAddonLine")}</div>
                <div className="grid gap-2 sm:grid-cols-[1.3fr_.6fr_.6fr_auto]">
                  <SelectField value={rowAddonServiceId} onChange={(event) => setRowAddonServiceId(event.target.value)}><option value="">{t("facility.chooseAddon")}</option>{addonServices.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} — {money(entry.rate)}</option>)}</SelectField>
                  {rowAddon && rowAddon.pricingMethod !== "fixed" && <TextField type="number" min={1} value={rowAddonQuantity} onChange={(event) => setRowAddonQuantity(event.target.value)} placeholder={t(addonQuantityLabelKey[rowAddon.pricingMethod])}/>}
                  <DateField value={rowAddonDate} onChange={setRowAddonDate}/>
                  <SecondaryButton onClick={() => submitRowAddon(row.booking.id)}><Plus size={14} className="mr-1"/>{t("common.add")}</SecondaryButton>
                </div>
              </div>}
            </div>}
          </div>; })}</div> : <EmptyState title={t("facility.noBookingsYet")} description={t("facility.noBookingsHint")}/>}</div>
        </Surface>
      </div>
      <Surface className="h-fit">
        <div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="font-serif text-2xl tracking-[-.04em]">{t("facility.addonsTitle")}</h2><p className="mt-1.5 text-xs leading-5 text-muted">{t("facility.addonsHint")}</p></div></div>
        <div className="grid gap-3">
          {addonLines.map((line) => {
            const addon = addonServices.find((entry) => String(entry.id) === line.addonServiceId);
            return <div key={line.id} className="rounded-2xl border border-divider bg-well p-4">
              <div className="mb-3 flex items-center justify-between"><b className="text-sm">{t("facility.addonLine")}</b><button onClick={() => removeAddonLine(line.id)} aria-label="Remove add-on line" className="rounded-full p-2 text-muted hover:bg-danger-bg hover:text-danger"><Trash2 size={14}/></button></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("facility.addonService")}><SelectField value={line.addonServiceId} onChange={(event) => updateAddonLine(line.id, { addonServiceId: event.target.value })}><option value="">{t("facility.chooseAddon")}</option>{addonServices.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} — {money(entry.rate)} {t(addonMethodLabelKey[entry.pricingMethod])}</option>)}</SelectField></Field>
                {addon && addon.pricingMethod !== "fixed" && <Field label={t(addonQuantityLabelKey[addon.pricingMethod])}><TextField type="number" min={1} value={line.quantity} onChange={(event) => updateAddonLine(line.id, { quantity: event.target.value })}/></Field>}
              </div>
            </div>;
          })}
        </div>
        <SecondaryButton onClick={addAddonLine} className="mt-3"><Plus size={15} className="mr-2"/>{t("facility.addAddonLine")}</SecondaryButton>
        <div className="mt-5 rounded-[22px] bg-navy p-5 text-white">
          <div className="flex items-start justify-between gap-3"><div><div className="text-[10px] font-semibold uppercase tracking-[.16em] text-teal-tint">{t("facility.pricePreview")}</div><div className="mt-2 font-serif text-4xl tracking-[-.05em]">{money(bookingMode === "new" ? pricing?.totalAmount || 0 : addonsOnlyTotal)}</div></div><StatusPill tone={(bookingMode === "new" ? pricing : validAddonLines.length) ? "success" : "neutral"}>{(bookingMode === "new" ? pricing : validAddonLines.length) ? t("tickets.readyPill") : t("tickets.completeLines")}</StatusPill></div>
          {bookingMode === "new" && pricing && <div className="mt-4 border-t border-white/15 pt-3 text-xs text-[#d6d6da]">
            <div className="flex justify-between py-1"><span>{selectedFacility?.name}</span><span>{money(Number(pricing.facilityAmount) + Number((pricing as any).discountAmount || 0))}</span></div>
            {Number((pricing as any).discountAmount) > 0 && <div className="flex justify-between py-1"><span>{(pricing as any).partnerEntity?.name} ({Number((pricing as any).discountPercentage).toFixed(0)}%)</span><span>−{money((pricing as any).discountAmount)}</span></div>}
            {(pricing.addons as any[]).map((addon: any, index: number) => <div key={`${addon.addonServiceId}-${index}`} className="flex justify-between py-1"><span>{addon.addonServiceName}</span><span>{money(addon.amount)}</span></div>)}
            {(pricing as any).fees?.map((fee: any) => <div key={fee.feeId} className="flex justify-between py-1"><span>{fee.label}</span><span>{money(fee.amount)}</span></div>)}
            {Number((pricing as any).vatAmount) > 0 && <div className="flex justify-between py-1"><span>{t("tickets.vatAfterDiscount", { rate: (pricing as any).vatPercent ?? "0.00" })}</span><span>{money((pricing as any).vatAmount)}</span></div>}
          </div>}
          {bookingMode === "addonsOnly" && validAddonLines.length > 0 && <div className="mt-4 border-t border-white/15 pt-3 text-xs text-[#d6d6da]">{validAddonLines.map((line) => { const addon = addonServices.find((entry) => String(entry.id) === line.addonServiceId); return addon ? <div key={line.id} className="flex justify-between py-1"><span>{addon.name}</span><span>{money(Number(addon.rate) * (addon.pricingMethod === "fixed" ? 1 : Number(line.quantity)))}</span></div> : null; })}</div>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-divider pt-5"><PrimaryButton onClick={submit} pending={create.isPending || addAddon.isPending}>{bookingMode === "new" ? t("facility.confirmBooking") : t("facility.logAddons")}</PrimaryButton>{created && <><SecondaryButton onClick={() => printReceipt("80")}><Printer size={14} className="mr-2"/>{t("tickets.print80")}</SecondaryButton><SecondaryButton onClick={() => printReceipt("58")}><Printer size={14} className="mr-2"/>{t("tickets.print58")}</SecondaryButton></>}</div>
        {created && <div className="mt-5 rounded-2xl border border-[#cbead5] bg-[#effaf2] p-4"><StatusPill tone="success">{t("facility.bookingConfirmed")}</StatusPill><div className="mt-2 font-mono text-lg font-semibold text-ink">{created.facilityName}</div><p className="mt-1 text-xs leading-5 text-muted">{t("facility.receiptReadyHint")}</p></div>}
      </Surface>
    </div>
    {depositPrint ? <DepositReceipt data={depositPrint} width={receiptWidth}/> : created && <FacilityReceipt data={created} width={receiptWidth}/>}
    <Dialog open={Boolean(cancelingBooking)} onOpenChange={(open) => { if (!open) setCancelingBooking(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("facility.confirmCancelBooking")}</DialogTitle></DialogHeader>
        <Field label={t("tickets.cancelReasonLabel")}><Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder={t("tickets.cancelReasonPlaceholder")} className="min-h-[86px] rounded-xl border-line bg-well"/></Field>
        <DialogFooter><SecondaryButton onClick={() => setCancelingBooking(null)}>{t("common.close")}</SecondaryButton><PrimaryButton onClick={confirmCancelBooking} pending={cancelBooking.isPending}>{t("facility.confirmCancelBookingAction")}</PrimaryButton></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(depositBooking)} onOpenChange={(open) => { if (!open) setDepositBooking(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("deposit.addTitle")}</DialogTitle></DialogHeader>
        {depositBooking && <div className="grid gap-3 text-sm">
          <div className="rounded-xl bg-well p-3 text-xs">{depositBooking.facilityTypeName} #{depositBooking.id}{depositBooking.customerName ? ` — ${depositBooking.customerName}` : ""}</div>
          <p className="text-xs leading-5 text-muted">{t("deposit.addHint")}</p>
          <Field label={t("common.amount")}><TextField inputMode="decimal" value={depositForm.amount} onChange={(event) => setDepositForm({ ...depositForm, amount: event.target.value })} placeholder="0.000"/></Field>
          <Field label={t("tickets.paymentMethod")}><SelectField value={depositForm.paymentMethod} onChange={(event) => setDepositForm({ ...depositForm, paymentMethod: event.target.value as "cash" | "card" })}><option value="card">{t("tickets.card")}</option><option value="cash">{t("tickets.cash")}</option></SelectField></Field>
          <Field label={t("common.date")}><DateField value={depositForm.businessDate} onChange={(value) => setDepositForm({ ...depositForm, businessDate: value })}/></Field>
        </div>}
        <DialogFooter><SecondaryButton onClick={() => setDepositBooking(null)}>{t("finance.cancel")}</SecondaryButton><PrimaryButton pending={recordDeposit.isPending} onClick={() => {
          if (!/^\d+(\.\d{1,3})?$/.test(depositForm.amount.trim()) || !(Number(depositForm.amount) > 0)) return toast.error(t("finance.enterValidAmount"));
          recordDeposit.mutate({ bookingId: depositBooking.id, amount: Number(depositForm.amount).toFixed(3), paymentMethod: depositForm.paymentMethod, businessDate: depositForm.businessDate });
        }}>{t("deposit.record")}</PrimaryButton></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(settlingDeposit)} onOpenChange={(open) => { if (!open) setSettlingDeposit(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("deposit.settleTitle")}</DialogTitle></DialogHeader>
        {settlingDeposit && <div className="grid gap-3 text-sm">
          <div className="rounded-xl bg-well p-3 text-xs">{settlingDeposit.booking.facilityTypeName} #{settlingDeposit.booking.id} · {t("deposit.title")} <b>{money(settlingDeposit.deposit.amount)}</b> ({settlingDeposit.deposit.paymentMethod === "card" ? t("tickets.card") : t("tickets.cash")})</div>
          <Field label={t("deposit.outcome")}><SelectField value={settleForm.outcome} onChange={(event) => setSettleForm({ ...settleForm, outcome: event.target.value as typeof settleForm.outcome })}>
            <option value="returned">{t("deposit.status_returned")}</option>
            {canDeductDeposit && <option value="returned_partial">{t("deposit.status_returned_partial")}</option>}
            {canDeductDeposit && <option value="forfeited">{t("deposit.status_forfeited")}</option>}
          </SelectField></Field>
          {!canDeductDeposit && <p className="-mt-1 text-[11px] leading-4 text-subtle">{t("deposit.deductionRoles")}</p>}
          {settleForm.outcome === "returned_partial" && <Field label={t("deposit.deductionAmount")}><TextField inputMode="decimal" value={settleForm.deductionAmount} onChange={(event) => setSettleForm({ ...settleForm, deductionAmount: event.target.value })} placeholder="0.000"/></Field>}
          {settleForm.outcome !== "returned" && <Field label={t("deposit.deductionReason")}><TextField value={settleForm.deductionReason} onChange={(event) => setSettleForm({ ...settleForm, deductionReason: event.target.value })} placeholder={t("deposit.deductionReasonPlaceholder")}/></Field>}
          {settleForm.outcome !== "forfeited" && <Field label={t("deposit.refundMethod")}><SelectField value={settleForm.refundMethod} onChange={(event) => setSettleForm({ ...settleForm, refundMethod: event.target.value as "cash" | "card" })}><option value="card">{t("tickets.card")}</option><option value="cash">{t("tickets.cash")}</option></SelectField></Field>}
          <Field label={t("common.date")}><DateField value={settleForm.businessDate} onChange={(value) => setSettleForm({ ...settleForm, businessDate: value })}/></Field>
          <div className="rounded-xl border border-line px-3 py-2 text-xs">{t("deposit.refundPreview", { amount: money(settleForm.outcome === "forfeited" ? 0 : Math.max(0, Number(settlingDeposit.deposit.amount) - (settleForm.outcome === "returned_partial" ? Number(settleForm.deductionAmount || 0) : 0))) })}</div>
          {settleForm.outcome !== "returned" && <p className="text-[11px] leading-4 text-muted">{t("deposit.deductionIncomeHint")}</p>}
        </div>}
        <DialogFooter><SecondaryButton onClick={() => setSettlingDeposit(null)}>{t("finance.cancel")}</SecondaryButton><PrimaryButton pending={settleDeposit.isPending} onClick={() => {
          if (!settlingDeposit) return;
          if (settleForm.outcome === "returned_partial" && (!/^\d+(\.\d{1,3})?$/.test(settleForm.deductionAmount.trim()) || !(Number(settleForm.deductionAmount) > 0) || Number(settleForm.deductionAmount) >= Number(settlingDeposit.deposit.amount))) return toast.error(t("deposit.invalidDeduction"));
          if (settleForm.outcome !== "returned" && settleForm.deductionReason.trim().length < 3) return toast.error(t("deposit.reasonRequired"));
          settleDeposit.mutate({ depositId: settlingDeposit.deposit.id, outcome: settleForm.outcome, deductionAmount: settleForm.outcome === "returned_partial" ? Number(settleForm.deductionAmount).toFixed(3) : undefined, deductionReason: settleForm.outcome === "returned" ? undefined : settleForm.deductionReason.trim(), refundMethod: settleForm.outcome === "forfeited" ? undefined : settleForm.refundMethod, businessDate: settleForm.businessDate });
        }}>{t("deposit.confirmSettle")}</PrimaryButton></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(payingBooking)} onOpenChange={(open) => { if (!open) setPayingBooking(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("facility.addPayment")}</DialogTitle></DialogHeader>
        {payingBooking && <div className="rounded-2xl bg-well p-4 text-sm"><span className="text-muted">{t("facility.amountDue")}</span><b className="ml-2">{money(payingBooking.totalAmount)}</b></div>}
        <Field label={t("tickets.paymentMethod")}><SelectField value={paymentMethodForPayment} onChange={(event) => setPaymentMethodForPayment(event.target.value as typeof paymentMethodForPayment)}><option value="cash">{t("tickets.cash")}</option><option value="card">{t("tickets.card")}</option><option value="bank">{t("tickets.bank")}</option><option value="mixed">{t("tickets.mixed")}</option></SelectField></Field>
        {paymentMethodForPayment === "mixed" && payingBooking && <MixedPaymentFields values={mixedPaymentForPayment} onChange={setMixedPaymentForPayment} total={payingBooking.totalAmount} attempted={paymentAttempted}/>}
        <DialogFooter><SecondaryButton onClick={() => setPayingBooking(null)}>{t("common.close")}</SecondaryButton><PrimaryButton onClick={confirmAddPayment} pending={addPayment.isPending}>{t("facility.confirmPayment")}</PrimaryButton></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

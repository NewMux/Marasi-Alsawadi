import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateField, Field, formatDateDmy, PrimaryButton, SecondaryButton, SelectField } from "@/components/MarasiUI";
import { toast } from "sonner";
import { printReport, ReportDocument, ReportSection, ReportStat, ReportStatGrid, ReportTable } from "@/components/PrintableReport";
import { useT } from "@/lib/i18n";
import { omanToday } from "@/lib/omanDate";

const today = omanToday();
const money = (value: unknown) => `OMR ${Number(value || 0).toLocaleString("en-OM", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
const isoDate = (value: unknown) => { const date = new Date(value as string); return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10); };

type Split = { cash: number; card: number; bank: number };

// A single-method payment is all in that method; a mixed one uses its
// recorded Cash/Card/Bank breakdown (PRD Round 14, Section 6).
function paymentSplit(row: { paymentMethod?: string; totalAmount?: unknown; cashAmount?: unknown; cardAmount?: unknown; bankAmount?: unknown }): Split {
  const total = Number(row.totalAmount || 0);
  if (row.paymentMethod === "mixed") return { cash: Number(row.cashAmount || 0), card: Number(row.cardAmount || 0), bank: Number(row.bankAmount || 0) };
  if (row.paymentMethod === "card") return { cash: 0, card: total, bank: 0 };
  if (row.paymentMethod === "bank") return { cash: 0, card: 0, bank: total };
  return { cash: total, card: 0, bank: 0 };
}

// A group purchase can carry dozens of tickets — print their range, like
// the Ticket Desk's "#17843–#17867 (×25)", rather than every number.
function ticketRange(numbers: string[]) {
  if (numbers.length <= 3) return numbers.join(", ");
  const sorted = [...numbers].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return `${sorted[0]}–${sorted[sorted.length - 1]} (×${numbers.length})`;
}

// PRD Round 17, item 3.6: a Cashier reaches the Command Centre but had no
// way to print anything from it — the comprehensive report is manager-only
// because it covers the whole resort. This prints the cashier's own
// activity only: ticket purchases they issued and facility bookings they
// created, which the server already restricts to their own records for the
// cashier role (purchaseList / facilityBookings.list), plus a basic finance
// summary of what they collected by payment method.
//
// PRD Round 20, item B9: with forAdmin, the admin chooses a cashier (any
// user who can record sales) and a date, and prints the same report for
// that cashier — the server narrows the lists to that user's records.
const SALES_ROLES = ["cashier", "staff", "manager", "admin", "super_admin"];
export function CashierOwnReport({ forAdmin = false, onPrintingChange }: { forAdmin?: boolean; onPrintingChange?: (printing: boolean) => void } = {}) {
  const t = useT();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  // The admin's copy sits on a page that has its own printable report, so
  // it is only put on the page while it is the one being printed.
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const done = () => { setPrinting(false); onPrintingChange?.(false); };
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, [printing, onPrintingChange]);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [cashierId, setCashierId] = useState("");
  const cashiers = useReportCashiers(forAdmin && open);
  const selectedCashier = cashiers.find((entry) => String(entry.id) === cashierId);
  const reportFor = forAdmin ? (selectedCashier ? selectedCashier.name || selectedCashier.username : "—") : (user?.name || "—");
  return <>
    <SecondaryButton onClick={() => setOpen(true)}><Printer size={14} className="mr-2"/>{forAdmin ? t("cashierReport.adminButton") : t("cashierReport.button")}</SecondaryButton>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>{forAdmin ? t("cashierReport.adminTitle") : t("cashierReport.title")}</DialogTitle></DialogHeader>
        <p className="text-xs text-muted">{forAdmin ? t("cashierReport.adminHint") : t("cashierReport.hint")}</p>
        {forAdmin && <Field label={t("cashierReport.cashierLabel")}><CashierSelect value={cashierId} onChange={setCashierId} cashiers={cashiers} placeholder={t("cashierReport.chooseCashier")}/></Field>}
        <div className="mt-1 grid grid-cols-2 gap-3">
          <Field label={t("common.from")}><DateField value={from} onChange={setFrom}/></Field>
          <Field label={t("common.to")}><DateField value={to} min={from} onChange={setTo}/></Field>
        </div>
        <DialogFooter><PrimaryButton onClick={() => {
          if (!forAdmin) { setOpen(false); requestAnimationFrame(printReport); return; }
          if (!cashierId) { toast.error(t("cashierReport.chooseCashier")); return; }
          setOpen(false); setPrinting(true); onPrintingChange?.(true);
          requestAnimationFrame(() => requestAnimationFrame(printReport));
        }}><Printer size={14} className="mr-2"/>{t("cc.generateReport")}</PrimaryButton></DialogFooter>
      </DialogContent>
    </Dialog>
    {(!forAdmin || printing) && <CashierReportDocument cashierId={forAdmin ? Number(cashierId) || undefined : undefined} reportFor={reportFor} from={from} to={to} title={forAdmin ? t("cashierReport.adminTitle") : t("cashierReport.title")}/>}
  </>;
}

// PRD Round 21, item 4: the active users an Admin can pick a cashier
// report for — cashiers first, then anyone else who can record a sale.
export function useReportCashiers(enabled: boolean) {
  const { data: users = [] } = trpc.platform.admin.listUsers.useQuery(undefined, { enabled });
  return (users as any[]).filter((entry) => SALES_ROLES.includes(String(entry.role)) && entry.isActive !== false && !entry.deletedAt)
    .sort((a, b) => Number(b.role === "cashier") - Number(a.role === "cashier") || String(a.name || a.username).localeCompare(String(b.name || b.username)));
}

export function CashierSelect({ value, onChange, cashiers, placeholder, className }: { value: string; onChange: (value: string) => void; cashiers: any[]; placeholder: string; className?: string }) {
  const t = useT();
  const label = (entry: any) => `${entry.name || entry.username}${entry.username ? ` (${entry.username})` : ""}`;
  const own = cashiers.filter((entry) => entry.role === "cashier");
  const others = cashiers.filter((entry) => entry.role !== "cashier");
  return <SelectField value={value} onChange={(event) => onChange(event.target.value)} className={className}>
    <option value="">{placeholder}</option>
    {own.length > 0 && <optgroup label={t("cashierReport.cashiersGroup")}>{own.map((entry) => <option key={entry.id} value={entry.id}>{label(entry)}</option>)}</optgroup>}
    {others.length > 0 && <optgroup label={t("cashierReport.otherSalesUsers")}>{others.map((entry) => <option key={entry.id} value={entry.id}>{label(entry)}</option>)}</optgroup>}
  </SelectField>;
}

// The figures behind the report: the cashier's own records (cashierId
// omitted: the server already limits a cashier to their own), or the
// chosen user's records for an Admin.
export function useCashierReportData({ cashierId, from, to, enabled = true }: { cashierId?: number; from: string; to: string; enabled?: boolean }) {
  const t = useT();
  const { data: purchaseRows = [] } = trpc.platform.tickets.purchaseList.useQuery({ from, to, ...(cashierId ? { issuedBy: cashierId } : {}) }, { enabled });
  const { data: bookingRows = [] } = trpc.platform.facilityBookings.list.useQuery({ from, to, ...(cashierId ? { createdBy: cashierId } : {}) }, { enabled });

  const purchases = useMemo(() => {
    const map = new Map<number, any>();
    for (const row of purchaseRows as any[]) {
      const current = map.get(row.purchase.id) || { ...row.purchase, customer: row.customer, lines: [] as any[] };
      if (row.line) current.lines.push(row.line);
      map.set(row.purchase.id, current);
    }
    return Array.from(map.values());
  }, [purchaseRows]);
  const bookings = (bookingRows as any[]).map((row) => row.booking);

  const issued = purchases.filter((purchase) => purchase.status !== "refunded");
  const returned = purchases.filter((purchase) => purchase.status === "refunded");
  const paidBookings = bookings.filter((booking) => booking.status === "confirmed");
  const ticketTotal = issued.reduce((sum, purchase) => sum + Number(purchase.totalAmount || 0), 0);
  const facilityTotal = paidBookings.reduce((sum, booking) => sum + Number(booking.totalAmount || 0), 0);
  const split = [...issued, ...paidBookings].map(paymentSplit).reduce((sum, entry) => ({ cash: sum.cash + entry.cash, card: sum.card + entry.card, bank: sum.bank + entry.bank }), { cash: 0, card: 0, bank: 0 });
  const methodLabel = (method: string) => method === "card" ? t("cashierReport.card") : method === "bank" ? t("cashierReport.bank") : method === "mixed" ? t("cashierReport.mixed") : t("cashierReport.cash");

  const transactionRows = [
    ...purchases.map((purchase) => ({
      date: isoDate(purchase.visitDate), type: t("cashierReport.ticketPurchase"),
      reference: ticketRange(purchase.lines.map((line: any) => String(line.ticketNumber || "")).filter(Boolean)) || `#${purchase.id}`,
      customer: purchase.customer?.fullName || "—", method: methodLabel(purchase.paymentMethod),
      status: purchase.status === "refunded" ? t("cashierReport.returned") : t("cashierReport.issued"), amount: Number(purchase.totalAmount || 0),
    })),
    ...bookings.map((booking) => ({
      date: isoDate(booking.bookingDate), type: t("cashierReport.facilityBooking"), reference: `${booking.facilityTypeName} #${booking.id}`,
      customer: booking.customerName || "—", method: methodLabel(booking.paymentMethod),
      status: booking.status === "cancelled" ? t("cashierReport.cancelled") : booking.status === "booking" ? t("cashierReport.awaitingPayment") : t("cashierReport.paid"), amount: Number(booking.totalAmount || 0),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return { issued, returned, paidBookings, ticketTotal, facilityTotal, split, transactionRows };
}

export function CashierReportDocument({ cashierId, reportFor, from, to, title }: { cashierId?: number; reportFor: string; from: string; to: string; title: string }) {
  const t = useT();
  const { user } = useAuth();
  const { issued, returned, paidBookings, ticketTotal, facilityTotal, split, transactionRows } = useCashierReportData({ cashierId, from, to });
  return <ReportDocument title={title} generatedLabel={t("cc.reportGenerated")} generatedByLabel={t("cc.reportGeneratedBy")} generatedBy={user?.name || "—"}>
      <p className="report-sub">{t("cashierReport.cashierLabel")}: {reportFor}</p>

      <p className="report-sub">{t("cc.reportPeriodLabel")}: {formatDateDmy(from)} – {formatDateDmy(to)}</p>
      <ReportSection title={t("cashierReport.financeSummary")}>
        <ReportStatGrid>
          <ReportStat label={t("cashierReport.ticketsCollected", { count: issued.length })} value={money(ticketTotal)}/>
          <ReportStat label={t("cashierReport.facilitiesCollected", { count: paidBookings.length })} value={money(facilityTotal)}/>
          <ReportStat label={t("cashierReport.totalCollected")} value={money(ticketTotal + facilityTotal)}/>
        </ReportStatGrid>
        <ReportTable headers={[{ label: t("cashierReport.paymentMethod") }, { label: t("cc.reportAmountCol"), num: true }]} rows={[
          [t("cashierReport.cash"), money(split.cash)], [t("cashierReport.card"), money(split.card)], [t("cashierReport.bank"), money(split.bank)],
        ]}/>
        {returned.length > 0 && <p className="report-sub">{t("cashierReport.returnedNote", { count: returned.length, amount: money(returned.reduce((sum, purchase) => sum + Number(purchase.totalAmount || 0), 0)) })}</p>}
      </ReportSection>
      <ReportSection title={cashierId ? t("cashierReport.transactionsOfCashier") : t("cashierReport.transactions")}>
        {transactionRows.length ? <ReportTable
          headers={[{ label: t("common.date") }, { label: t("cashierReport.typeCol") }, { label: t("cashierReport.referenceCol") }, { label: t("cashierReport.customerCol") }, { label: t("cashierReport.paymentMethod") }, { label: t("cashierReport.statusCol") }, { label: t("cc.reportAmountCol"), num: true }]}
          rows={transactionRows.map((row) => [formatDateDmy(row.date), row.type, row.reference, row.customer, row.method, row.status, money(row.amount)])}/>
          : <p className="report-sub">{t("cashierReport.noTransactions")}</p>}
      </ReportSection>
      <div className="report-footer">{t("cc.reportFooter")}</div>
    </ReportDocument>;
}

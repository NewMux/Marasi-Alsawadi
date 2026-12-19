import { createPortal } from "react-dom";
import { cx } from "@/components/MarasiUI";
import { marasiLogoIconDataUri } from "@/assets/marasiLogoIconDataUri";
import { ReceiptField, omanDateTime, omanIsoDate } from "@/components/receiptFields";

// PRD Round 18, item 7.1: the security-deposit receipts — one when the
// deposit is taken, one when it is settled (returned, returned with a
// deduction, or forfeited). Same thermal layout and #print-ticket classes as
// the facility booking receipt.

export type DepositReceiptData = {
  kind: "received" | "settled";
  bookingId: number;
  facilityName: string;
  customerName: string | null;
  // PRD Round 20, item B2: the customer's phone and a receipt number.
  // The number is built from the deposit's own id (see depositReceiptNumber),
  // so it never changes between a print and a reprint and needs no new
  // database column.
  customerPhone?: string | null;
  receiptNumber?: string | null;
  date: string;
  // PRD Round 21, item 2: the moment the deposit was received (or settled,
  // on a settlement receipt), printed as Oman date and time.
  at?: string | Date | null;
  amount: string;
  paymentMethod: "cash" | "card";
  status: "held" | "returned" | "returned_partial" | "forfeited";
  refundAmount?: string | null;
  refundMethod?: "cash" | "card" | null;
  deductionAmount?: string | null;
  deductionReason?: string | null;
};

export const depositReceiptNumber = (depositId: number) => `DEP-${String(depositId).padStart(6, "0")}`;

const omr = (value: unknown) => `${Number(value || 0).toFixed(3)} OMR`;
const method = (value: unknown) => value === "card" ? "بطاقة / Card" : "نقدًا / Cash";
// The business date may arrive as "YYYY-MM-DD", a full ISO timestamp or a
// Date (superjson); only its calendar date is used.
const isoDateOf = (value: unknown) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value || "").slice(0, 10);
const dayMonthYear = (value: unknown) => { const [y, m, d] = isoDateOf(value).split("-"); return d && m && y ? `${d}/${m}/${y}` : String(value || ""); };
const STATUS: Record<DepositReceiptData["status"], string> = {
  held: "محتجز / Held",
  returned: "مُرجع بالكامل / Returned in full",
  returned_partial: "مُرجع مع خصم / Returned with deduction",
  forfeited: "مصادر / Forfeited",
};

export function DepositReceiptTicket({ data }: { data: DepositReceiptData }) {
  // The time comes from the moment the deposit was recorded. When that
  // moment falls on the deposit's own business date, date and time print as
  // one line; a back-dated deposit prints its business date and, separately,
  // when it was recorded.
  const recorded = omanDateTime(data.at);
  const sameDay = recorded && omanIsoDate(data.at) === isoDateOf(data.date);
  return <div className="ticket receipt-doc" dir="rtl">
    <div className="center logo"><img src={marasiLogoIconDataUri} alt="" width="46" height="46"/></div>
    <div className="center brand-ar">مراسي السوادي</div>
    <div className="center brand-en">MARASI ALSAWADI</div>
    <div className="center sub">RESORT &amp; WATER PARK</div>
    <div className="divider"/>
    <div className="center title-ar">{data.kind === "received" ? "إيصال تأمين" : "إيصال تسوية التأمين"}</div>
    <div className="center title-en">{data.kind === "received" ? "SECURITY DEPOSIT RECEIPT" : "DEPOSIT SETTLEMENT RECEIPT"}</div>
    <div className="divider"/>
    {data.receiptNumber && <ReceiptField ar="رقم الإيصال" en="Receipt No" value={data.receiptNumber} ltr/>}
    <ReceiptField ar="الاسم" en="Name" value={data.customerName}/>
    {data.customerPhone && <ReceiptField ar="الهاتف" en="Phone" value={data.customerPhone} ltr/>}
    {sameDay
      ? <ReceiptField ar="التاريخ والوقت" en="Date & time" value={recorded} ltr/>
      : <>
        <ReceiptField ar="التاريخ" en="Date" value={dayMonthYear(data.date)} ltr/>
        {recorded && <ReceiptField ar="وقت التسجيل" en="Recorded at" value={recorded} ltr/>}
      </>}
    <ReceiptField ar="رقم الحجز" en="Booking No" value={`#${data.bookingId}`} ltr/>
    <ReceiptField ar="المرفق" en="Facility" value={data.facilityName}/>
    <div className="divider"/>
    <table><tbody>
      <tr><td className="label">مبلغ التأمين / Deposit</td><td className="value">{omr(data.amount)}</td></tr>
      {data.kind === "settled" && Number(data.deductionAmount || 0) > 0 && <tr><td className="label">الخصم / Deduction</td><td className="value">−{omr(data.deductionAmount)}</td></tr>}
    </tbody></table>
    <ReceiptField ar="طريقة الدفع" en="Paid by" value={method(data.paymentMethod)}/>
    {data.kind === "settled" && data.deductionReason && <ReceiptField ar="السبب" en="Reason" value={data.deductionReason}/>}
    {data.kind === "settled" && Number(data.refundAmount || 0) > 0 && <ReceiptField ar="طريقة الإرجاع" en="Refunded by" value={method(data.refundMethod)}/>}
    <ReceiptField ar="الحالة" en="Status" value={STATUS[data.status]}/>
    <div className="center price" style={{ marginTop: 6 }}>{omr(data.kind === "received" ? data.amount : data.refundAmount)}</div>
    <div className="center price-note">{data.kind === "received" ? "تأمين مستلم (مسترد) / Deposit received (refundable)" : "المبلغ المُرجع / Amount refunded"}</div>
    <div className="divider"/>
    <div className="center terms">
      {data.kind === "received" ? <>يُرد التأمين عند إعادة المفتاح في الوقت المحدد ودون أضرار — التأمين ليس رسوماً<br/>Refundable when the key is returned on time and nothing is damaged — a deposit is not a charge</> : <>تمت تسوية التأمين<br/>The deposit has been settled</>}
    </div>
    <div className="divider"/>
    <div className="center contact" dir="ltr">
      Tel: +968-98044556<br/>
      info@marasiresort.com<br/>
      Alsawadi, Oman<br/>
      Instagram: @marasiwaterpark
    </div>
  </div>;
}

export function DepositReceipt({ data, width }: { data: DepositReceiptData; width: "80" | "58" }) {
  const printRoot = document.getElementById("print-root");
  const node = <div id="print-ticket" className={cx("print-ticket hidden", width === "58" ? "receipt-58" : "receipt-80")}>
    <DepositReceiptTicket data={data}/>
  </div>;
  return printRoot ? createPortal(node, printRoot) : node;
}

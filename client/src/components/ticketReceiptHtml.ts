import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { TicketReceiptTicket, type TicketReceiptData } from "./TicketReceipt";

// A standalone, always-visible copy of the print CSS in index.css's
// `@media print` block — that version is gated behind #print-ticket
// visibility tricks meant for the browser's print dialog, which don't apply
// here. Sizes are in px (not mm/pt) because the print agent renders this at
// a fixed pixel width (~8px/mm, ~2.8px/pt at 203dpi) rather than through an
// actual printer driver. Keep this visually in sync with index.css by eye
// if that design changes.
export const STANDALONE_RECEIPT_STYLES = `
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; }
  .ticket { width: 100%; padding: 28px 32px; font-family: "Courier New", Courier, monospace; line-height: 1.35; color: #111; background: #fff; }
  .center { text-align: center; }
  .logo { margin-bottom: 8px; }
  .brand-ar { font-weight: 700; font-size: 30px; line-height: 1.5; }
  .brand-en { font-weight: 700; font-size: 24px; letter-spacing: .05em; }
  .sub { font-size: 18px; color: #000; margin-top: 4px; letter-spacing: .1em; }
  .divider { border-top: 2px dashed #000; margin: 18px 0; }
  .title-ar { font-weight: 700; font-size: 24px; }
  .title-en { font-weight: 700; font-size: 19px; letter-spacing: .04em; margin-top: 4px; }
  table { width: 100%; font-size: 20px; border-collapse: collapse; }
  td { padding: 6px 0; vertical-align: top; }
  td.label { color: #000; text-align: right; }
  td.value { text-align: left; font-weight: 700; direction: ltr; white-space: nowrap; }
  .price { font-size: 32px; font-weight: 700; }
  .price-note { font-size: 17px; color: #000; margin-top: 4px; }
  .terms { font-size: 18px; color: #000; font-weight: 600; line-height: 1.55; }
  .contact { font-size: 22px; color: #000; font-weight: 700; line-height: 1.6; overflow-wrap: anywhere; }
  /* PRD Round 21, items 1-2: booking and deposit receipts only (see index.css). */
  .receipt-doc, .receipt-doc * { color: #000; }
  .receipt-doc .rfield { padding: 7px 0; }
  .receipt-doc table { table-layout: fixed; }
  .receipt-doc table.rlabel { font-size: 18px; }
  .receipt-doc table.rlabel td { padding: 0; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
  .receipt-doc table.rlabel td.ar { text-align: right; }
  .receipt-doc table.rlabel td.en { text-align: left; }
  .receipt-doc table.rheading { font-size: 20px; margin-bottom: 8px; }
  .receipt-doc .rfield-value { margin-top: 2px; font-size: 23px; font-weight: 700; line-height: 1.3; white-space: normal; overflow-wrap: anywhere; text-align: start; }
  .receipt-doc td.label { font-weight: 700; overflow-wrap: anywhere; }
  .receipt-doc td.value { width: 40%; }
  .receipt-doc .price-note { font-size: 19px; font-weight: 700; }
  .receipt-doc .terms { font-weight: 700; }
`;

/** Renders a full, standalone HTML document containing just the `.ticket` markup — used by the local print agent to screenshot the receipt. */
export function renderTicketReceiptHtml(data: TicketReceiptData): string {
  const markup = renderToStaticMarkup(createElement(TicketReceiptTicket, { data }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STANDALONE_RECEIPT_STYLES}</style></head><body>${markup}</body></html>`;
}

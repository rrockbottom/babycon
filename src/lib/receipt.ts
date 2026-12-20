import type { Order } from "../types";
import { buildOrderReceiptPdf, receiptFileName } from "./receipt-pdf";

export function downloadOrderReceipt(order: Order) {
  const bytes = buildOrderReceiptPdf(order);
  const blob = new Blob([Uint8Array.from(bytes).buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = receiptFileName(order);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

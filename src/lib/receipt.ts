import type { Order } from "../types";

function esc(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function inr(amount: number) {
  return `Rs ${Number(amount || 0).toLocaleString("en-IN")}`;
}

function fmtDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function downloadOrderReceipt(order: Order) {
  const items = order.items ?? [];
  const rows = items.length
    ? items
        .map((item) => {
          const qty = Math.max(1, Number(item.quantity) || 1);
          const price = Number(item.price) || 0;
          const meta = [item.size, item.color].filter(Boolean).join(" · ");
          return `
            <tr>
              <td style="padding:12px 0;border-bottom:1px solid #f0e3ea;">
                <div style="font-weight:700;color:#2f2347;">${esc(item.name)}</div>
                <div style="margin-top:3px;font-size:12px;color:#7b6a86;">${esc(meta || "Standard")}</div>
              </td>
              <td style="padding:12px 0;border-bottom:1px solid #f0e3ea;text-align:center;color:#5a4d66;">${qty}</td>
              <td style="padding:12px 0;border-bottom:1px solid #f0e3ea;text-align:right;color:#5a4d66;">${esc(inr(price))}</td>
              <td style="padding:12px 0;border-bottom:1px solid #f0e3ea;text-align:right;font-weight:700;color:#2f2347;">${esc(inr(price * qty))}</td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="4" style="padding:14px 0;color:#7b6a86;">Order items will appear here for new orders.</td></tr>`;

  const discount = Number(order.discount) || 0;
  const shipping = Number(order.shipping) || 0;
  const subtotal = Number(order.subtotal) || 0;
  const total = Number(order.total) || 0;
  const receiptNo = order.receiptNumber || order.number || order.id;
  const address = order.address || "—";
  const paymentLabel = order.paymentMethod === "RAZORPAY" ? "Paid online (Razorpay)" : "Cash on delivery";
  const paymentStatus = order.paymentStatus || (order.paymentMethod === "COD" ? "PENDING" : "PAID");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Babycon Receipt ${esc(receiptNo)}</title>
</head>
<body style="margin:0;background:#fbf6f8;font-family:Georgia,'Times New Roman',serif;color:#2f2347;">
  <div style="max-width:860px;margin:0 auto;padding:28px 16px 40px;">
    <div style="background:#ffffff;border:1px solid #eadbe3;border-radius:28px;overflow:hidden;box-shadow:0 20px 60px rgba(89,37,58,0.10);">
      <div style="padding:28px 28px 22px;background:linear-gradient(135deg,#fff7fa 0%,#f7eef8 45%,#eef7fb 100%);border-bottom:1px solid #eadbe3;">
        <div style="display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;align-items:flex-start;">
          <div>
            <div style="font-size:12px;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;color:#b05c7a;">Babycon</div>
            <div style="margin-top:8px;font-size:34px;line-height:1.05;font-weight:700;color:#4a2240;">Payment Receipt</div>
            <div style="margin-top:8px;font-size:14px;color:#6f6279;max-width:360px;">Soft little things, packed with care. Thank you for shopping with Babycon.</div>
          </div>
          <div style="min-width:220px;background:rgba(255,255,255,0.8);border:1px solid #ecdde5;border-radius:18px;padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Receipt no.</div>
            <div style="margin-top:4px;font-size:18px;font-weight:700;color:#4a2240;">${esc(receiptNo)}</div>
            <div style="margin-top:10px;font-size:12px;color:#6f6279;">Order: <span style="font-weight:700;color:#2f2347;">${esc(order.number || order.id)}</span></div>
            <div style="margin-top:4px;font-size:12px;color:#6f6279;">Date: ${esc(fmtDate(order.createdAt))}</div>
          </div>
        </div>
      </div>

      <div style="padding:24px 28px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;">
          <div style="background:#fcf8fa;border:1px solid #f0e3ea;border-radius:18px;padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Billed to</div>
            <div style="margin-top:8px;font-size:16px;font-weight:700;color:#2f2347;">${esc(order.customerName || "Customer")}</div>
            <div style="margin-top:6px;font-size:13px;line-height:1.7;color:#6f6279;">${esc(order.email || "")}${order.email && order.phone ? "<br/>" : ""}${esc(order.phone || "")}</div>
          </div>
          <div style="background:#fcf8fa;border:1px solid #f0e3ea;border-radius:18px;padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Delivery address</div>
            <div style="margin-top:8px;font-size:13px;line-height:1.75;color:#5a4d66;">${esc(address)}</div>
          </div>
          <div style="background:#fcf8fa;border:1px solid #f0e3ea;border-radius:18px;padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Payment</div>
            <div style="margin-top:8px;font-size:14px;font-weight:700;color:#2f2347;">${esc(paymentLabel)}</div>
            <div style="margin-top:8px;display:inline-block;padding:6px 10px;border-radius:999px;background:${paymentStatus === "PAID" ? "#e8f7f1" : "#fff1e6"};color:${paymentStatus === "PAID" ? "#157a5a" : "#b35c2e"};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${esc(paymentStatus)}</div>
          </div>
        </div>

        <div style="margin-top:24px;overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;min-width:520px;">
            <thead>
              <tr>
                <th style="padding:10px 0;border-bottom:2px solid #ecdde5;text-align:left;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Item</th>
                <th style="padding:10px 0;border-bottom:2px solid #ecdde5;text-align:center;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Qty</th>
                <th style="padding:10px 0;border-bottom:2px solid #ecdde5;text-align:right;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Price</th>
                <th style="padding:10px 0;border-bottom:2px solid #ecdde5;text-align:right;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#8a7488;">Amount</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <div style="margin-top:22px;display:flex;justify-content:flex-end;">
          <div style="width:min(100%,320px);background:#fcf8fa;border:1px solid #f0e3ea;border-radius:18px;padding:16px 18px;">
            <div style="display:flex;justify-content:space-between;gap:16px;padding:6px 0;font-size:14px;color:#6f6279;"><span>Subtotal</span><span style="font-weight:600;color:#2f2347;">${esc(inr(subtotal))}</span></div>
            <div style="display:flex;justify-content:space-between;gap:16px;padding:6px 0;font-size:14px;color:#6f6279;"><span>Shipping</span><span style="font-weight:600;color:#2f2347;">${shipping === 0 ? "Free" : esc(inr(shipping))}</span></div>
            ${discount > 0 ? `<div style="display:flex;justify-content:space-between;gap:16px;padding:6px 0;font-size:14px;color:#1f8a67;"><span>Discount</span><span style="font-weight:700;">- ${esc(inr(discount))}</span></div>` : ""}
            <div style="display:flex;justify-content:space-between;gap:16px;padding:12px 0 0;margin-top:8px;border-top:1px solid #eadbe3;font-size:18px;font-weight:700;color:#4a2240;"><span>Total paid</span><span>${esc(inr(total))}</span></div>
          </div>
        </div>

        <div style="margin-top:28px;padding:18px 20px;border-radius:18px;background:linear-gradient(135deg,#fff6f8,#f5fbff);border:1px solid #ecdde5;">
          <div style="font-size:14px;font-weight:700;color:#4a2240;">Thank you for choosing Babycon.</div>
          <div style="margin-top:6px;font-size:13px;line-height:1.75;color:#6f6279;">For help with your order, contact us at babycon.clothing@gmail.com or +91 95979 58497.</div>
        </div>
      </div>
    </div>
    <div style="text-align:center;margin-top:14px;font-size:11px;color:#8a7488;">This is a computer-generated receipt from Babycon.</div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `babycon-receipt-${String(receiptNo).replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

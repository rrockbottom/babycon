/**
 * Dependency-free PDF receipt builder shared by the browser download and the
 * Worker's Brevo email attachment. Produces a small, valid PDF 1.4 file with
 * Helvetica text on A4 pages.
 */

export type ReceiptPdfItem = {
  name?: string;
  price?: number;
  quantity?: number;
  size?: string;
  color?: string;
};

export type ReceiptPdfOrder = {
  id?: string;
  number?: string;
  email?: string;
  customerName?: string;
  phone?: string;
  address?: string;
  subtotal?: number;
  shipping?: number;
  discount?: number;
  total?: number;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  receiptNumber?: string;
  items?: ReceiptPdfItem[];
  createdAt?: string;
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TOP = PAGE_HEIGHT - MARGIN;
const BOTTOM = MARGIN + 8;

const COLORS = {
  plum: [0.29, 0.18, 0.27] as [number, number, number],
  navy: [0.18, 0.13, 0.24] as [number, number, number],
  berry: [0.72, 0.36, 0.48] as [number, number, number],
  mauve: [0.42, 0.37, 0.45] as [number, number, number],
  muted: [0.58, 0.53, 0.6] as [number, number, number],
};

function inr(amount: unknown) {
  const value = Number(amount) || 0;
  return `Rs ${value.toLocaleString("en-IN")}`;
}

function sanitize(value: unknown) {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, " - ")
    .replace(/\u20b9/g, "Rs ")
    .replace(/[\u00a0\u2000-\u200b]/g, " ")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function fmtDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  // Fixed IST display so browser and Worker receipts match.
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(ist.getUTCDate())} ${months[ist.getUTCMonth()]} ${ist.getUTCFullYear()}, ${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())} IST`;
}

function approxWidth(text: string, size: number, bold: boolean) {
  return text.length * size * (bold ? 0.56 : 0.5);
}

function wrapText(text: string, size: number, bold: boolean, maxWidth: number) {
  const clean = sanitize(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && approxWidth(candidate, size, bold) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function paymentLabel(order: ReceiptPdfOrder) {
  if (order.paymentMethod === "RAZORPAY") return "Paid online (Razorpay)";
  if (order.paymentMethod === "COD") return "Cash on delivery";
  return sanitize(order.paymentMethod) || "Online payment";
}

function paymentStatusOf(order: ReceiptPdfOrder) {
  const status = sanitize(order.paymentStatus || order.status).toUpperCase();
  if (status === "PAID" || status === "CAPTURED" || status === "CONFIRMED") return "PAID";
  if (status === "REFUNDED") return "REFUNDED";
  if (status === "PENDING") return "PENDING";
  return status || "PAID";
}

export function receiptFileName(order: ReceiptPdfOrder) {
  const base = sanitize(order.receiptNumber || order.number || order.id || "order")
    .replace(/[^a-z0-9-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `babycon-receipt-${base || "order"}.pdf`;
}

export function buildOrderReceiptPdf(order: ReceiptPdfOrder): Uint8Array {
  const pages: string[][] = [[]];
  let y = TOP;

  function raw(command: string) {
    pages[pages.length - 1].push(command);
  }

  function newPage() {
    pages.push([]);
    y = TOP;
  }

  function ensure(space: number) {
    if (y - space < BOTTOM) newPage();
  }

  function colorCss(color: [number, number, number]) {
    return `${color[0]} ${color[1]} ${color[2]} rg`;
  }

  function drawText(
    text: string,
    x: number,
    baseline: number,
    size: number,
    bold: boolean,
    color: [number, number, number],
  ) {
    raw(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${colorCss(color)} 1 0 0 1 ${x.toFixed(1)} ${baseline.toFixed(1)} Tm (${pdfEscape(text)}) Tj ET`,
    );
  }

  function line(
    text: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      gapBefore?: number;
      gapAfter?: number;
      align?: "left" | "right" | "center";
      x?: number;
    } = {},
  ) {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const color = opts.color ?? COLORS.navy;
    const clean = sanitize(text);
    if (opts.gapBefore) y -= opts.gapBefore;
    ensure(size + 6);
    const width = approxWidth(clean, size, bold);
    let x = opts.x ?? MARGIN;
    if (opts.align === "right") x = PAGE_WIDTH - MARGIN - width;
    else if (opts.align === "center") x = (PAGE_WIDTH - width) / 2;
    drawText(clean, x, y, size, bold, color);
    y -= size * 1.35 + (opts.gapAfter ?? 0);
  }

  function row(
    left: string,
    right: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      rightColor?: [number, number, number];
      gapBefore?: number;
      gapAfter?: number;
      leftWidth?: number;
    } = {},
  ) {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const color = opts.color ?? COLORS.navy;
    const rightColor = opts.rightColor ?? color;
    if (opts.gapBefore) y -= opts.gapBefore;
    ensure(size + 6);
    const cleanLeft = sanitize(left);
    const cleanRight = sanitize(right);
    drawText(cleanLeft, MARGIN, y, size, bold, color);
    drawText(cleanRight, PAGE_WIDTH - MARGIN - approxWidth(cleanRight, size, bold), y, size, bold, rightColor);
    y -= size * 1.35 + (opts.gapAfter ?? 0);
  }

  function paragraph(
    text: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      gapBefore?: number;
      gapAfter?: number;
      x?: number;
      width?: number;
    } = {},
  ) {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const color = opts.color ?? COLORS.navy;
    const x = opts.x ?? MARGIN;
    const width = opts.width ?? CONTENT_WIDTH;
    if (opts.gapBefore) y -= opts.gapBefore;
    for (const part of wrapText(text, size, bold, width)) {
      ensure(size + 6);
      drawText(part, x, y, size, bold, color);
      y -= size * 1.4;
    }
    if (opts.gapAfter) y -= opts.gapAfter;
  }

  function rule(gapBefore = 6, gapAfter = 10) {
    y -= gapBefore;
    ensure(4);
    raw(
      `0.86 0.81 0.86 RG 0.8 w ${MARGIN} ${y.toFixed(1)} m ${PAGE_WIDTH - MARGIN} ${y.toFixed(1)} l S`,
    );
    y -= gapAfter;
  }

  function sectionTitle(label: string, gapBefore = 12) {
    line(label.toUpperCase(), {
      size: 8,
      bold: true,
      color: COLORS.muted,
      gapBefore,
      gapAfter: 2,
    });
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const receiptNo = sanitize(order.receiptNumber || order.number || order.id || "-");
  const orderNo = sanitize(order.number || order.id || "-");
  const subtotal = Number(order.subtotal) || 0;
  const shipping = Number(order.shipping) || 0;
  const discount = Number(order.discount) || 0;
  const total = Number(order.total) || 0;
  const status = paymentStatusOf(order);
  const customerName = sanitize(order.customerName) || "Customer";
  const email = sanitize(order.email);
  const phone = sanitize(order.phone);
  const address = sanitize(order.address) || "-";

  // Header
  line("BABYCON", { size: 10, bold: true, color: COLORS.berry });
  line("Payment Receipt", { size: 24, bold: true, color: COLORS.plum, gapBefore: 2 });
  line("Soft little things, packed with care. Thank you for shopping with Babycon.", {
    size: 9.5,
    color: COLORS.mauve,
    gapBefore: 2,
  });

  row(`Receipt No: ${receiptNo}`, `Date: ${fmtDate(order.createdAt)}`, {
    size: 9.5,
    bold: true,
    color: COLORS.navy,
    gapBefore: 14,
  });
  line(`Order number: ${orderNo}`, { size: 9.5, color: COLORS.mauve });
  rule(8, 4);

  // Billed to
  sectionTitle("Billed to", 8);
  line(customerName, { size: 11, bold: true, color: COLORS.navy });
  line([email, phone].filter(Boolean).join("  |  ") || "-", { size: 9.5, color: COLORS.mauve });

  sectionTitle("Delivery address", 10);
  paragraph(address, { size: 9.5, color: COLORS.mauve });

  sectionTitle("Payment", 10);
  line(`${paymentLabel(order)}  |  Status: ${status}`, {
    size: 10,
    bold: true,
    color: status === "PAID" ? [0.08, 0.48, 0.35] : COLORS.navy,
  });

  rule(12, 6);

  // Items
  sectionTitle("Order items", 4);
  row("ITEM", "AMOUNT", { size: 8, bold: true, color: COLORS.muted, gapAfter: 2 });
  if (!items.length) {
    line("Order items are listed in your online order summary.", { size: 9.5, color: COLORS.mauve });
  } else {
    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Number(item.price) || 0;
      const name = sanitize(item.name) || "Item";
      const amount = inr(price * qty);
      const meta = [sanitize(item.size), sanitize(item.color), `Qty ${qty} x ${inr(price)}`]
        .filter(Boolean)
        .join("  |  ");
      const wrapped = wrapText(name, 10, true, CONTENT_WIDTH - 100);
      wrapped.forEach((part, index) => {
        if (index === 0) {
          row(part, amount, { size: 10, bold: true, color: COLORS.navy, gapBefore: 6 });
        } else {
          line(part, { size: 10, bold: true, color: COLORS.navy });
        }
      });
      line(meta, { size: 8.5, color: COLORS.mauve, gapAfter: 2 });
    }
  }

  // Totals
  rule(8, 4);
  row("Subtotal", inr(subtotal), { size: 10, color: COLORS.mauve, rightColor: COLORS.navy, gapAfter: 2 });
  row("Shipping", shipping === 0 ? "Free" : inr(shipping), {
    size: 10,
    color: COLORS.mauve,
    rightColor: COLORS.navy,
    gapAfter: 2,
  });
  if (discount > 0) {
    row("Discount", `- ${inr(discount)}`, {
      size: 10,
      color: [0.12, 0.54, 0.4],
      rightColor: [0.12, 0.54, 0.4],
      gapAfter: 2,
    });
  }
  rule(4, 6);
  row("TOTAL PAID", inr(total), { size: 14, bold: true, color: COLORS.plum, gapAfter: 4 });

  // Footer
  rule(14, 8);
  line("Thank you for choosing Babycon.", { size: 10.5, bold: true, color: COLORS.plum });
  paragraph(
    "For help with your order, contact us at babycon.clothing@gmail.com or +91 95979 58497.",
    { size: 9, color: COLORS.mauve, gapBefore: 2 },
  );
  line("This is a computer-generated receipt from Babycon.", {
    size: 8,
    color: COLORS.muted,
    gapBefore: 10,
    align: "center",
  });

  // Build PDF objects
  const pageContents = pages.map((commands) => commands.join("\n"));
  const objects: string[] = [];
  const addObject = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  // Reserve catalog (1) and pages (2), fonts (3, 4)
  addObject(""); // placeholder 1
  addObject(""); // placeholder 2
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pageIds: number[] = [];
  for (const content of pageContents) {
    const contentId = addObject(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
    const pageId = addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}

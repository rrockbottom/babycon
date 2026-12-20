/**
 * Dependency-free PDF receipt builder shared by the browser download, the admin
 * panel and the Worker's Brevo email attachment. Produces a small, valid PDF
 * 1.4 file with Helvetica text and a colourful, precisely aligned layout on A4.
 *
 * Everything here runs both in the browser and in the Cloudflare Worker, so it
 * must stay free of DOM, Node and npm dependencies.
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
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_RIGHT = PAGE_WIDTH - MARGIN;
const BOTTOM = 68;

type Rgb = [number, number, number];

const COLORS: Record<string, Rgb> = {
  plum: [0.29, 0.133, 0.251],
  plumSoft: [0.353, 0.176, 0.31],
  navy: [0.184, 0.137, 0.278],
  berry: [0.722, 0.361, 0.478],
  rose: [0.957, 0.78, 0.843],
  blush: [0.988, 0.945, 0.965],
  blushDeep: [0.969, 0.898, 0.925],
  ink: [0.235, 0.2, 0.251],
  mauve: [0.541, 0.455, 0.533],
  muted: [0.647, 0.576, 0.62],
  line: [0.929, 0.859, 0.894],
  white: [1, 1, 1],
  mint: [0.082, 0.478, 0.353],
  mintSoft: [0.906, 0.965, 0.941],
  gold: [0.965, 0.718, 0.235],
  goldSoft: [0.996, 0.945, 0.82],
  goldInk: [0.678, 0.478, 0.043],
};

const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function charWidth(char: string, size: number, bold: boolean) {
  const code = char.charCodeAt(0);
  const table = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  const units = code >= 32 && code <= 126 ? table[code - 32] : 556;
  return (units / 1000) * size;
}

function textWidth(text: string, size: number, bold: boolean) {
  let width = 0;
  for (const char of text) width += charWidth(char, size, bold);
  return width;
}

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

function fmtShortDate(value?: string) {
  const full = fmtDate(value);
  return full.split(",")[0] || full;
}

function wrapText(text: string, size: number, bold: boolean, maxWidth: number) {
  const clean = sanitize(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && textWidth(candidate, size, bold) > maxWidth) {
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
  const method = sanitize(order.paymentMethod).toUpperCase();
  if (method === "RAZORPAY") return "Razorpay  |  paid online";
  if (method === "COD") return "Cash on delivery";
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

  // Cursor: baseline of the next line of content, walking down the page.
  let y = PAGE_HEIGHT;

  function raw(command: string) {
    pages[pages.length - 1].push(command);
  }

  function rgb(color: Rgb) {
    return `${color[0]} ${color[1]} ${color[2]}`;
  }

  function fillRect(x: number, top: number, width: number, height: number, color: Rgb) {
    raw(`${rgb(color)} rg ${x.toFixed(2)} ${(top - height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`);
  }

  function strokeRect(x: number, top: number, width: number, height: number, color: Rgb, lineWidth = 0.8) {
    raw(
      `${rgb(color)} RG ${lineWidth} w ${x.toFixed(2)} ${(top - height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`,
    );
  }

  function roundRect(x: number, top: number, width: number, height: number, radius: number, color: Rgb) {
    const r = Math.min(radius, height / 2, width / 2);
    const k = 0.5523;
    const bottom = top - height;
    raw(`${rgb(color)} rg`);
    raw(
      [
        `${(x + r).toFixed(2)} ${top.toFixed(2)} m`,
        `${(x + width - r).toFixed(2)} ${top.toFixed(2)} l`,
        `${(x + width - r + r * k).toFixed(2)} ${top.toFixed(2)} ${(x + width).toFixed(2)} ${(top - r + r * k).toFixed(2)} ${(x + width).toFixed(2)} ${(top - r).toFixed(2)} c`,
        `${(x + width).toFixed(2)} ${(bottom + r - r * k).toFixed(2)} ${(x + width - r + r * k).toFixed(2)} ${bottom.toFixed(2)} ${(x + width - r).toFixed(2)} ${bottom.toFixed(2)} c`,
        `${(x + r).toFixed(2)} ${bottom.toFixed(2)} l`,
        `${(x + r - r * k).toFixed(2)} ${bottom.toFixed(2)} ${x.toFixed(2)} ${(bottom + r - r * k).toFixed(2)} ${x.toFixed(2)} ${(bottom + r).toFixed(2)} c`,
        `${x.toFixed(2)} ${(top - r + r * k).toFixed(2)} ${(x + r - r * k).toFixed(2)} ${top.toFixed(2)} ${(x + r).toFixed(2)} ${top.toFixed(2)} c`,
        "f",
      ].join(" "),
    );
  }

  function circle(cx: number, cy: number, radius: number, color: Rgb) {
    const k = 0.5523 * radius;
    raw(
      [
        `${rgb(color)} rg`,
        `${cx.toFixed(2)} ${(cy + radius).toFixed(2)} m`,
        `${(cx + k).toFixed(2)} ${(cy + radius).toFixed(2)} ${(cx + radius).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + radius).toFixed(2)} ${cy.toFixed(2)} c`,
        `${(cx + radius).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy - radius).toFixed(2)} ${cx.toFixed(2)} ${(cy - radius).toFixed(2)} c`,
        `${(cx - k).toFixed(2)} ${(cy - radius).toFixed(2)} ${(cx - radius).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - radius).toFixed(2)} ${cy.toFixed(2)} c`,
        `${(cx - radius).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy + radius).toFixed(2)} ${cx.toFixed(2)} ${(cy + radius).toFixed(2)} c`,
        "f",
      ].join(" "),
    );
  }

  function drawText(
    text: string,
    x: number,
    baseline: number,
    size: number,
    bold: boolean,
    color: Rgb,
    letterSpacing = 0,
  ) {
    text = sanitize(text);
    if (!text) return;
    if (!letterSpacing) {
      raw(
        `BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg 1 0 0 1 ${x.toFixed(2)} ${baseline.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`,
      );
      return;
    }
    raw(`BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg`);
    let cursor = x;
    for (const char of text) {
      raw(`1 0 0 1 ${cursor.toFixed(2)} ${baseline.toFixed(2)} Tm (${pdfEscape(char)}) Tj`);
      cursor += charWidth(char, size, bold) + letterSpacing;
    }
    raw("ET");
  }

  function textRight(
    text: string,
    right: number,
    baseline: number,
    size: number,
    bold: boolean,
    color: Rgb,
  ) {
    const clean = sanitize(text);
    drawText(clean, right - textWidth(clean, size, bold), baseline, size, bold, color);
  }

  function line(x1: number, y1: number, x2: number, y2: number, color: Rgb, lineWidth = 0.8) {
    raw(
      `${rgb(color)} RG ${lineWidth} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  function newPage(continuation = true) {
    pages.push([]);
    y = PAGE_HEIGHT;
    if (continuation) drawContinuationHeader();
  }

  function ensure(space: number) {
    if (y - space < BOTTOM) newPage();
  }

  function drawContinuationHeader() {
    fillRect(0, PAGE_HEIGHT, PAGE_WIDTH, 40, COLORS.plum);
    drawText("BABYCON", MARGIN, PAGE_HEIGHT - 24, 8, true, COLORS.white, 2.2);
    textRight(
      `Payment receipt  |  ${sanitize(receiptNo)}`,
      CONTENT_RIGHT,
      PAGE_HEIGHT - 24,
      8,
      false,
      COLORS.rose,
    );
    y = PAGE_HEIGHT - 64;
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
  const addressLines = wrapText(order.address || "-", 8.5, false, 214);
  const contact = [email, phone].filter(Boolean).join("   |   ") || "-";

  // ---------------------------------------------------------------- header
  fillRect(0, PAGE_HEIGHT, PAGE_WIDTH, 128, COLORS.plum);
  fillRect(0, PAGE_HEIGHT - 128, PAGE_WIDTH, 5, COLORS.berry);
  circle(PAGE_WIDTH - 44, PAGE_HEIGHT - 34, 74, COLORS.plumSoft);
  circle(PAGE_WIDTH + 6, PAGE_HEIGHT + 4, 46, COLORS.berry);

  drawText("BABYCON", MARGIN, PAGE_HEIGHT - 38, 10, true, COLORS.white, 3.4);
  drawText("Payment receipt", MARGIN, PAGE_HEIGHT - 76, 26, true, COLORS.white);
  drawText("Soft little things, packed with care.", MARGIN, PAGE_HEIGHT - 96, 9, false, COLORS.rose);
  drawText("Thank you for shopping with Babycon.", MARGIN, PAGE_HEIGHT - 110, 9, false, COLORS.rose);

  textRight("RECEIPT", CONTENT_RIGHT, PAGE_HEIGHT - 72, 7, true, COLORS.rose);
  drawText(receiptNo, CONTENT_RIGHT - textWidth(receiptNo, 10, true), PAGE_HEIGHT - 88, 10, true, COLORS.white);

  y = PAGE_HEIGHT - 128 - 24;

  // ------------------------------------------------------------- meta cards
  const metaGap = 10;
  const metaWidth = (CONTENT_WIDTH - metaGap * 2) / 3;
  const metaCards: Array<[string, string]> = [
    ["RECEIPT NO", receiptNo],
    ["ORDER NO", orderNo],
    ["ISSUED", fmtDate(order.createdAt)],
  ];
  metaCards.forEach(([label, value], index) => {
    const x = MARGIN + index * (metaWidth + metaGap);
    fillRect(x, y, metaWidth, 52, COLORS.blush);
    strokeRect(x, y, metaWidth, 52, COLORS.line);
    fillRect(x, y, metaWidth, 3, index === 1 ? COLORS.gold : COLORS.berry);
    drawText(label, x + 11, y - 17, 6.5, true, COLORS.mauve, 0.9);
    const size = textWidth(value, 9, true) > metaWidth - 22 ? 7.6 : 9;
    drawText(value, x + 11, y - 37, size, true, COLORS.ink);
  });
  y -= 52 + 22;

  // ------------------------------------------------------- billed to / ship
  const infoGap = 14;
  const infoWidth = (CONTENT_WIDTH - infoGap) / 2;
  const addressHeight = 58 + addressLines.length * 11 + 10;
  const infoHeight = Math.max(92, addressHeight);
  const leftX = MARGIN;
  const rightX = MARGIN + infoWidth + infoGap;

  fillRect(leftX, y, infoWidth, infoHeight, COLORS.white);
  strokeRect(leftX, y, infoWidth, infoHeight, COLORS.line);
  fillRect(leftX, y, 3, infoHeight, COLORS.berry);
  drawText("BILLED TO", leftX + 14, y - 18, 7, true, COLORS.berry, 1.1);
  drawText(customerName, leftX + 14, y - 36, 10.5, true, COLORS.ink);
  const contactLine = wrapText(contact, 8.5, false, infoWidth - 28)[0];
  drawText(contactLine, leftX + 14, y - 50, 8.5, false, COLORS.mauve);

  fillRect(rightX, y, infoWidth, infoHeight, COLORS.blush);
  strokeRect(rightX, y, infoWidth, infoHeight, COLORS.line);
  fillRect(rightX, y, 3, infoHeight, COLORS.gold);
  drawText("DELIVER TO", rightX + 14, y - 18, 7, true, COLORS.goldInk, 1.1);
  addressLines.forEach((part, index) => {
    drawText(part, rightX + 14, y - 36 - index * 11, 8.5, index === 0, COLORS.ink);
  });

  y -= infoHeight + 16;

  // ------------------------------------------------------------ payment bar
  const paid = status === "PAID";
  const pillColor = paid ? COLORS.mint : status === "PENDING" ? COLORS.goldInk : COLORS.mauve;
  const pillBg = paid ? COLORS.mintSoft : status === "PENDING" ? COLORS.goldSoft : COLORS.blushDeep;
  const pillWidth = Math.max(46, textWidth(status, 7.5, true) + 20);
  fillRect(MARGIN, y, CONTENT_WIDTH, 34, COLORS.blush);
  roundRect(MARGIN + 12, y - 8, pillWidth, 18, 9, pillBg);
  drawText(status, MARGIN + 12 + 10, y - 20, 7.5, true, pillColor, 0.6);
  drawText(paymentLabel(order), MARGIN + 12 + pillWidth + 10, y - 20, 8.5, false, COLORS.mauve);
  textRight(`Total ${inr(total)}`, CONTENT_RIGHT - 12, y - 20, 9.5, true, COLORS.plum);

  y -= 34 + 24;

  // ------------------------------------------------------------ items table
  drawText("ORDER ITEMS", MARGIN, y, 8.5, true, COLORS.plum, 1.4);
  textRight(
    `${items.length} item${items.length === 1 ? "" : "s"}`,
    CONTENT_RIGHT,
    y,
    8.5,
    false,
    COLORS.mauve,
  );
  y -= 12;

  const columns = { item: MARGIN + 12, qty: 392, price: 466, amount: CONTENT_RIGHT - 12 };

  function drawTableHeader() {
    fillRect(MARGIN, y, CONTENT_WIDTH, 22, COLORS.plum);
    drawText("ITEM", columns.item, y - 15, 7, true, COLORS.white, 1.2);
    textRight("QTY", columns.qty, y - 15, 7, true, COLORS.white);
    textRight("PRICE", columns.price, y - 15, 7, true, COLORS.white);
    textRight("AMOUNT", columns.amount, y - 15, 7, true, COLORS.white);
    y -= 22;
  }

  drawTableHeader();

  if (!items.length) {
    fillRect(MARGIN, y, CONTENT_WIDTH, 40, COLORS.blush);
    drawText("Order items are listed in your online order summary.", columns.item, y - 24, 9, false, COLORS.mauve);
    y -= 40;
  } else {
    items.forEach((item, index) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Number(item.price) || 0;
      const name = sanitize(item.name) || "Item";
      const meta = [sanitize(item.size), sanitize(item.color)].filter(Boolean).join("   |   ");
      const nameLines = wrapText(name, 9.5, true, 300);
      const rowHeight = 10 + nameLines.length * 12 + (meta ? 11 : 0) + 9;

      if (y - rowHeight < BOTTOM) {
        newPage();
        drawTableHeader();
      }

      if (index % 2 === 1) fillRect(MARGIN, y, CONTENT_WIDTH, rowHeight, COLORS.blush);

      nameLines.forEach((part, lineIndex) => {
        drawText(part, columns.item, y - 17 - lineIndex * 12, 9.5, true, COLORS.ink);
      });
      if (meta) {
        drawText(meta, columns.item, y - 17 - (nameLines.length - 1) * 12 - 11, 7.8, false, COLORS.mauve);
      }
      const baseline = y - 17;
      textRight(String(qty), columns.qty, baseline, 9, false, COLORS.mauve);
      textRight(inr(price), columns.price, baseline, 9, false, COLORS.mauve);
      textRight(inr(price * qty), columns.amount, baseline, 9.5, true, COLORS.plum);
      line(MARGIN, y - rowHeight, CONTENT_RIGHT, y - rowHeight, COLORS.line, 0.6);
      y -= rowHeight;
    });
  }

  // ---------------------------------------------------------------- totals
  const totalRows: Array<[string, string, Rgb, Rgb]> = [
    ["Subtotal", inr(subtotal), COLORS.mauve, COLORS.ink],
    ["Shipping", shipping === 0 ? "Free" : inr(shipping), COLORS.mauve, COLORS.ink],
  ];
  if (discount > 0) {
    totalRows.push(["Discount", `- ${inr(discount)}`, COLORS.mint, COLORS.mint]);
  }

  const panelWidth = 250;
  const panelX = CONTENT_RIGHT - panelWidth;
  const rowHeight = 17;
  const panelHeight = 12 + totalRows.length * rowHeight + 10 + 32;

  y -= 20;
  ensure(panelHeight + 12);

  // Left-hand note sits beside the totals panel.
  const noteX = MARGIN;
  const noteWidth = panelX - MARGIN - 18;
  const noteLines = wrapText(
    paid
      ? "Payment received in full. Keep this receipt for your records."
      : "This receipt shows the amount due for your order.",
    8.5,
    false,
    noteWidth,
  );
  drawText(paid ? "PAYMENT RECEIVED" : "PAYMENT DUE", noteX, y - 16, 7, true, paid ? COLORS.mint : COLORS.goldInk, 1);
  noteLines.forEach((part, index) => {
    drawText(part, noteX, y - 32 - index * 11, 8.5, false, COLORS.mauve);
  });

  fillRect(panelX, y, panelWidth, panelHeight, COLORS.blush);
  strokeRect(panelX, y, panelWidth, panelHeight, COLORS.line);

  let rowTop = y - 12;
  totalRows.forEach(([label, value, labelColor, valueColor]) => {
    drawText(label, panelX + 14, rowTop - 2, 8.5, false, labelColor);
    textRight(value, panelX + panelWidth - 14, rowTop - 2, 9, true, valueColor);
    rowTop -= rowHeight;
  });

  const totalBandTop = y - 12 - totalRows.length * rowHeight - 6;
  fillRect(panelX, totalBandTop, panelWidth, 32, COLORS.plum);
  drawText("TOTAL PAID", panelX + 14, totalBandTop - 20, 8, true, COLORS.rose, 1.2);
  textRight(inr(total), panelX + panelWidth - 14, totalBandTop - 21, 13, true, COLORS.white);

  y -= panelHeight;

  // ---------------------------------------------------------------- footer
  y -= 26;
  if (y - 92 < BOTTOM) newPage();

  fillRect(MARGIN, y, CONTENT_WIDTH, 82, COLORS.blush);
  fillRect(MARGIN, y, 4, 82, COLORS.berry);
  drawText("Thank you for choosing Babycon.", MARGIN + 18, y - 24, 10.5, true, COLORS.plum);
  drawText(
    "Questions about your order? We are happy to help.",
    MARGIN + 18,
    y - 40,
    8.5,
    false,
    COLORS.mauve,
  );
  drawText(
    "babycon.clothing@gmail.com    |    +91 95979 58497    |    www.babycon.in",
    MARGIN + 18,
    y - 56,
    8.5,
    false,
    COLORS.mauve,
  );
  drawText("Erode, Tamil Nadu, India", MARGIN + 18, y - 70, 8, false, COLORS.muted);

  // ------------------------------------------------------- page furniture
  const pageCount = pages.length;
  pages.forEach((ops, index) => {
    ops.push(`${rgb(COLORS.plum)} rg 0 0 ${PAGE_WIDTH / 4} 6 re f`);
    ops.push(`${rgb(COLORS.berry)} rg ${PAGE_WIDTH / 4} 0 ${PAGE_WIDTH / 4} 6 re f`);
    ops.push(`${rgb(COLORS.rose)} rg ${PAGE_WIDTH / 2} 0 ${PAGE_WIDTH / 4} 6 re f`);
    ops.push(`${rgb(COLORS.gold)} rg ${(PAGE_WIDTH * 3) / 4} 0 ${PAGE_WIDTH / 4} 6 re f`);
    ops.push(
      `BT /F1 7.5 Tf ${rgb(COLORS.muted)} rg 1 0 0 1 ${MARGIN} 24 Tm (${pdfEscape("Babycon  |  babycon.in  |  This is a computer-generated receipt.")}) Tj ET`,
    );
    ops.push(
      `BT /F1 7.5 Tf ${rgb(COLORS.muted)} rg 1 0 0 1 ${(CONTENT_RIGHT - textWidth(`Page ${index + 1} of ${pageCount}`, 7.5, false)).toFixed(2)} 24 Tm (${pdfEscape(`Page ${index + 1} of ${pageCount}`)}) Tj ET`,
    );
  });

  // ------------------------------------------------------------ PDF objects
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
    const contentId = addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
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

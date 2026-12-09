import { useRef, useState } from "react";
import { Image as ImageIcon, Plus, Trash2, Upload } from "lucide-react";
import { assetUrl } from "../../lib/assets";
import type { Order } from "../../types";

export type UploadFn = (file: File) => Promise<string>;
export type DisplayFn = (url: string) => string;

export const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const splitList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatDate = (value: string | null | undefined) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
};

export const NEW_IN_BADGE = "New in";

export function isNewIn(badges: string[] | undefined) {
  return (badges ?? []).some((badge) => badge.trim().toLowerCase() === NEW_IN_BADGE.toLowerCase());
}

export function withNewIn(badges: string[] | undefined, enabled: boolean) {
  const rest = (badges ?? []).filter((badge) => badge.trim().toLowerCase() !== NEW_IN_BADGE.toLowerCase());
  return enabled ? [NEW_IN_BADGE, ...rest] : rest;
}

export function uniqueSlug(existing: string[], desired: string, fallback = "item") {
  const base = slugify(desired) || fallback;
  let candidate = base;
  let index = 2;
  while (existing.includes(candidate)) {
    candidate = `${base}-${index}`;
    index += 1;
  }
  return candidate;
}

export function toEmbedUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/")) {
        const u = new URL(url);
        u.searchParams.set("autoplay", "1"); u.searchParams.set("mute", "1"); u.searchParams.set("playsinline", "1"); u.searchParams.set("loop", "1");
        return u.toString();
      }
      const id = parsed.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${id}&rel=0`;
      const shorts = parsed.pathname.match(/^\/shorts\/([^/?]+)/);
      if (shorts) return `https://www.youtube.com/embed/${shorts[1]}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${shorts[1]}&rel=0`;
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "");
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${id}&rel=0`;
    }
    if (host === "vimeo.com") {
      const id = parsed.pathname.replace(/^\//, "");
      if (id) return `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1&autopause=0&playsinline=1`;
    }
    if (host === "instagram.com") {
      const match = parsed.pathname.match(/\/(reel|p|tv)\/([^/?]+)/);
      if (match) return `https://www.instagram.com/${match[1]}/${match[2]}/embed/captioned/`;
      if (parsed.pathname.includes("/embed")) return url;
    }
  } catch {
    return null;
  }
  return null;
}

const ORDERS_KEY = "babycon.orders";

export function readOrders(): Order[] {
  try {
    const raw = localStorage.getItem(ORDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Order[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOrders(orders: Order[]) {
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  window.dispatchEvent(new Event("babycon:orders"));
}

function buildReceiptHtml(order: Order, autoPrint = false) {
  const items = order.items ?? [];
  const rows = items
    .map(
      (item) => `<tr>
        <td>${escapeHtml(item.name)}${item.size ? ` <span class="muted">(${escapeHtml(item.size)})</span>` : ""}${item.color ? ` <span class="muted">${escapeHtml(item.color)}</span>` : ""}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${money.format(item.price)}</td>
        <td class="num">${money.format(item.price * item.quantity)}</td>
      </tr>`,
    )
    .join("");
  return `<!doctype html>
<html><head><meta charset="utf-8" /><title>Receipt ${escapeHtml(order.receiptNumber ?? order.number)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Arial, sans-serif; color: #171e45; margin: 0; padding: 40px; }
  .sheet { max-width: 640px; margin: 0 auto; border: 1px solid #cbe4da; border-radius: 20px; padding: 32px; }
  h1 { font-size: 24px; margin: 0; letter-spacing: .04em; }
  .brand { color: #ff91af; font-weight: 800; letter-spacing: .24em; font-size: 11px; text-transform: uppercase; }
  .muted { color: #6b7280; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 10px 6px; border-bottom: 1px solid #e5e7eb; text-align: left; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: .12em; color: #6b7280; }
  .num { text-align: right; white-space: nowrap; }
  .total { margin-top: 18px; border-top: 2px solid #171e45; padding-top: 14px; display: flex; justify-content: space-between; font-weight: 700; font-size: 16px; }
  .foot { margin-top: 28px; font-size: 11px; color: #6b7280; text-align: center; }
  @media print { body { padding: 0; } .sheet { border: 0; } }
</style></head>
<body><div class="sheet">
  <div class="brand">Babycon</div>
  <h1>Payment receipt</h1>
  <p class="muted" style="margin:6px 0 0">Receipt ${escapeHtml(order.receiptNumber ?? "-")} &bull; Order ${escapeHtml(order.number)}</p>
  <div class="grid">
    <div><strong>Billed to</strong><br />${escapeHtml(order.customerName ?? "Customer")}<br />${escapeHtml(order.email)}<br />${escapeHtml(order.phone ?? "")}<br /><span class="muted">${escapeHtml(order.address ?? "")}</span></div>
    <div><strong>Details</strong><br />${escapeHtml(formatDate(order.createdAt))}<br />Payment: ${escapeHtml(order.paymentMethod)}<br />Status: ${escapeHtml(order.paymentStatus ?? "PENDING")}<br />Delivery: ${escapeHtml(order.status ?? "PENDING")}</div>
  </div>
  <table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead>
  <tbody>${rows || `<tr><td colspan="4" class="muted">No line items stored for this order.</td></tr>`}</tbody></table>
  <div class="total"><span>${order.paymentStatus === "PAID" ? "Total paid" : "Total"}</span><span>${money.format(Number(order.total) || 0)}</span></div>
  <div style="margin-top:8px;font-size:11px;color:#6b7280;display:flex;justify-content:space-between;gap:12px">
    <span>Subtotal ${money.format(Number(order.subtotal) || 0)}</span>
    <span>Shipping ${Number(order.shipping) === 0 ? "Free" : money.format(Number(order.shipping) || 0)}</span>
    ${Number(order.discount) > 0 ? `<span>Discount −${money.format(Number(order.discount))}</span>` : ""}
  </div>
  <p class="foot">Thank you for shopping with Babycon &bull; babycon.clothing@gmail.com</p>
</div>${autoPrint ? "<script>window.print()</script>" : ""}</body></html>`;
}

export function printReceipt(order: Order) {
  const html = buildReceiptHtml(order, true);
  const receipt = window.open("", "_blank", "width=760,height=900");
  if (!receipt) return;
  receipt.document.open();
  receipt.document.write(html);
  receipt.document.close();
}

export function downloadReceipt(order: Order) {
  const html = buildReceiptHtml(order, false);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `receipt-${(order.receiptNumber ?? order.number).replace(/[^a-z0-9-_]+/gi, "-")}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_18px_50px_-45px_rgba(23,30,69,0.6)]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-plum">{title}</h2>
          {subtitle ? <p className="mt-1 text-xs text-mauve">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function AdminField({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-[11px] font-semibold text-navy/70 ${className}`}>
      <span className="block">{label}</span>
      {hint ? <span className="mt-0.5 block text-[10px] font-normal text-mauve">{hint}</span> : null}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

export function CollectionLinkPicker({
  value,
  collections,
  onChange,
  allowClear = false,
}: {
  value: string;
  collections: { name: string; slug: string }[];
  onChange: (href: string) => void;
  allowClear?: boolean;
}) {
  const options = [{ name: "Shop all", slug: "" }, ...collections];
  return (
    <div className="grid max-h-44 gap-1 overflow-y-auto rounded-xl border border-line bg-white p-2 sm:grid-cols-2">
      {options.map((option) => {
        const href = option.slug ? `/collections/${option.slug}` : "/shop";
        const checked = (value || "/shop") === href;
        return (
          <label
            key={option.slug || "shop-all"}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              checked ? "bg-blush text-plum" : "text-navy/80 hover:bg-sand"
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onChange(checked ? (allowClear ? "" : "/shop") : href)}
              className="size-3.5 shrink-0 accent-berry"
            />
            <span className="truncate">{option.name}</span>
          </label>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-sand px-3 py-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
          checked ? "bg-cerulean" : "bg-line"
        }`}
      >
        <span
          className={`block size-4 rounded-full bg-white shadow-sm transition ${checked ? "translate-x-4" : ""}`}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[12px] font-semibold text-navy">{label}</span>
        {hint ? <span className="block text-[10px] text-mauve">{hint}</span> : null}
      </span>
    </label>
  );
}

export function ImageUploader({
  value,
  onChange,
  upload,
  displayUrl,
  label = "Images",
  multiple = true,
  hint,
  compact = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
  label?: string;
  multiple?: boolean;
  hint?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  async function handleFiles(files: FileList | File[] | null) {
    const list = files ? Array.from(files) : [];
    if (!list.length) return;
    const chosen = multiple ? list : list.slice(0, 1);
    setError("");
    setBusy(chosen.length);
    try {
      const urls = await Promise.all(chosen.map((file) => upload(file)));
      onChange(multiple ? [...value, ...urls] : urls.slice(0, 1));
    } catch {
      setError("Some files could not be uploaded. Try again.");
    } finally {
      setBusy(0);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-sand p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">{label}</p>
          <p className="text-[10px] text-mauve">
            {hint ?? "JPG, PNG, WEBP, GIF, AVIF, HEIC and every image type · multi-select supported"}
          </p>
        </div>
        <span className="text-[10px] font-semibold text-mauve">
          {busy ? `Uploading ${busy}…` : `${value.length} file${value.length === 1 ? "" : "s"}`}
        </span>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFiles(event.dataTransfer.files);
        }}
        className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 text-center transition ${
          compact ? "py-4" : "py-7"
        } ${dragging ? "border-berry bg-blush" : "border-line bg-white hover:border-berry/50"}`}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
        }}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-blush text-berry">
          <Upload className="size-4" />
        </span>
        <p className="mt-2 text-[12px] font-semibold text-navy">
          Drop images here or click to upload {multiple ? "multiple" : "one"}
        </p>
        <p className="text-[10px] text-mauve">Uploads run in parallel for a fast finish.</p>
        {busy ? <p className="mt-1 text-[10px] font-semibold text-cerulean">Uploading {busy} file(s)…</p> : null}
        {error ? <p className="mt-1 text-[10px] font-semibold text-berry">{error}</p> : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple={multiple}
          className="hidden"
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </div>

      {value.length ? (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {value.map((url, index) => (
            <div key={`${url}-${index}`} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-white">
              <img src={displayUrl(url)} alt="" className="size-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
                aria-label="Remove image"
                className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-white/90 text-berry shadow-sm transition hover:bg-berry hover:text-white"
              >
                <Trash2 className="size-3" />
              </button>
              {index === 0 ? (
                <span className="absolute bottom-1 left-1 rounded bg-plum/80 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
                  Cover
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-[10px] text-mauve">
          <ImageIcon className="size-3" /> No images yet.
        </p>
      )}
    </div>
  );
}

export function Thumb({ src, alt }: { src: string | null | undefined; alt: string }) {
  return (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-sand">
      {src ? <img src={assetUrl(src)} alt={alt} className="size-full object-cover" /> : <ImageIcon className="size-4 text-mauve" />}
    </span>
  );
}

export function AddButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn btn-primary h-9 px-4 text-[11px]">
      <Plus className="size-3.5" /> {children}
    </button>
  );
}

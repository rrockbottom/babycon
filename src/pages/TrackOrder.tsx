import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, Download, MapPin, Package, Search, Star, Truck } from "lucide-react";
import { api, money } from "../lib/api";
import { defaultContact, resolveContact } from "../lib/contact";
import { downloadOrderReceipt } from "../lib/receipt";
import { mergeOrders } from "../lib/orders-server";
import { FeedbackModal } from "../components/FeedbackModal";
import { readOrders } from "./admin/shared";
import type { ContactInfo, Order } from "../types";

const steps = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"];

function statusIndex(status: string) {
  const idx = steps.indexOf(status.toUpperCase());
  return idx >= 0 ? idx : 0;
}

async function lookupOrders(query: string): Promise<Order[]> {
  try {
    const response = await fetch("/api/track-order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query }),
    });
    if (!response.ok) return [];
    const data = (await response.json().catch(() => null)) as { orders?: unknown } | null;
    const list = data && Array.isArray(data.orders) ? data.orders : [];
    return list.filter(
      (order): order is Order =>
        Boolean(order) && typeof order === "object" && typeof (order as Order).id === "string",
    );
  } catch {
    return [];
  }
}

function deepLinkQuery(params: URLSearchParams) {
  return (params.get("order") || params.get("ref") || params.get("q") || "").trim();
}

export function TrackOrder() {
  const [searchParams] = useSearchParams();
  const initialQuery = deepLinkQuery(searchParams);
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [orders, setOrders] = useState<Order[]>(() => readOrders());
  const [searching, setSearching] = useState(Boolean(initialQuery));
  const [feedbackOpen, setFeedbackOpen] = useState(searchParams.get("feedback") === "1");
  const [reviewUrl, setReviewUrl] = useState(defaultContact.googleReviewUrl);
  const autoLookedUp = useRef("");

  useEffect(() => {
    api<ContactInfo>("/api/contact")
      .then((info) => setReviewUrl(resolveContact(info).googleReviewUrl))
      .catch(() => setReviewUrl(defaultContact.googleReviewUrl));
  }, []);

  // Emailed Track order links arrive as /track-order?order=BC-XXXX (optionally
  // with &feedback=1). Look the order up automatically — no sign-in required.
  useEffect(() => {
    if (searchParams.get("feedback") === "1") setFeedbackOpen(true);
    const value = deepLinkQuery(searchParams);
    if (!value || autoLookedUp.current === value) return;
    autoLookedUp.current = value;
    setQuery(value);
    setSubmitted(value);
    setSearching(true);
    void lookupOrders(value).then((remote) => {
      setOrders(mergeOrders(readOrders(), remote));
      setSearching(false);
    });
  }, [searchParams]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = query.trim();
    setSubmitted(value);
    if (!value) return;
    setSearching(true);
    const remote = await lookupOrders(value);
    setOrders(mergeOrders(readOrders(), remote));
    setSearching(false);
  }

  const found = useMemo(() => {
    const q = submitted.trim().toLowerCase();
    if (!q) return null;
    return (
      orders.find((o) => o.number.toLowerCase() === q) ||
      orders.find((o) => o.id.toLowerCase() === q) ||
      orders.find((o) => (o.email || "").toLowerCase() === q) ||
      null
    );
  }, [orders, submitted]);

  const matches = useMemo(() => {
    const q = submitted.trim().toLowerCase();
    if (!q) return [];
    return orders.filter(
      (o) =>
        o.number.toLowerCase() === q ||
        o.id.toLowerCase() === q ||
        (o.email || "").toLowerCase() === q ||
        (o.phone || "").replace(/\s+/g, "") === q.replace(/\s+/g, ""),
    );
  }, [orders, submitted]);

  const list = matches.length ? matches : found ? [found] : [];
  const feedbackOrder = list[0];

  return (
    <div className="container-x py-10">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow text-berry">Order tracking</p>
        <h1 className="mt-2 text-[30px] text-plum sm:text-[40px]">Track your order</h1>
        <p className="mt-2 text-sm text-mauve">
          Enter your order number (or the email/phone used at checkout) to see delivery status.
        </p>

        <form className="mt-6 flex gap-2" onSubmit={submit}>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mauve" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Order number, email or phone"
              className="field h-11 w-full pl-10"
            />
          </div>
          <button type="submit" disabled={searching} className="btn btn-primary h-11 px-5 disabled:opacity-60">
            {searching ? "Tracking…" : "Track"}
          </button>
        </form>

        {submitted && !searching && list.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-line bg-white p-6 text-center">
            <Package className="mx-auto size-8 text-mauve" />
            <p className="mt-3 text-sm font-semibold text-navy">No order found</p>
            <p className="mt-1 text-xs text-mauve">
              Check the order number or email and try again. If you just placed the order, it may take a
              moment to appear.
            </p>
          </div>
        ) : null}

        <div className="mt-8 space-y-5">
          {list.map((order) => {
            const idx = statusIndex(order.status || "PENDING");
            const status = (order.status || "").toUpperCase();
            const cancelled = status === "CANCELLED";
            const delivered = status === "DELIVERED";
            return (
              <div key={order.id} className="rounded-2xl border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-mauve">Order</p>
                    <p className="mt-1 text-lg font-bold text-plum">{order.number}</p>
                    <p className="text-xs text-mauve">{new Date(order.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-navy">{money.format(Number(order.total) || 0)}</p>
                    <p
                      className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                        cancelled ? "bg-berry/10 text-berry" : "bg-cerulean/10 text-cerulean"
                      }`}
                    >
                      {order.status || "PENDING"}
                    </p>
                  </div>
                </div>

                {!cancelled ? (
                  <div className="mt-6">
                    <div className="flex items-center justify-between gap-2">
                      {steps.map((s, i) => {
                        const done = i <= idx;
                        const Icon =
                          s === "DELIVERED"
                            ? CheckCircle2
                            : s === "SHIPPED"
                              ? Truck
                              : s === "PACKED"
                                ? Package
                                : s === "CONFIRMED"
                                  ? MapPin
                                  : Clock;
                        return (
                          <div key={s} className="flex flex-1 flex-col items-center text-center">
                            <span
                              className={`flex size-9 items-center justify-center rounded-full ${
                                done ? "bg-cerulean text-white" : "bg-sand text-mauve"
                              }`}
                            >
                              <Icon className="size-4" />
                            </span>
                            <span
                              className={`mt-2 text-[9px] font-bold uppercase tracking-[0.08em] ${
                                done ? "text-navy" : "text-mauve"
                              }`}
                            >
                              {s}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex gap-2 px-4">
                      {steps.slice(0, -1).map((s, i) => (
                        <span
                          key={s}
                          className={`h-1 flex-1 rounded-full ${i < idx ? "bg-cerulean" : "bg-line"}`}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-berry/10 px-4 py-3 text-sm text-berry">
                    This order was cancelled. Contact us if you need help.
                  </p>
                )}

                {order.items?.length ? (
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-mauve">Items</p>
                    <ul className="mt-2 space-y-2">
                      {order.items.map((item, i) => (
                        <li key={i} className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-navy">
                            {item.name} <span className="text-mauve">× {item.quantity}</span>
                          </span>
                          <span className="font-semibold text-plum">
                            {money.format(item.price * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#fbe3b5] bg-[linear-gradient(120deg,#fff8e8,#fff1f6)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-navy">
                      <Star className="size-4 shrink-0 fill-[#f6b73c] text-[#f6b73c]" />
                      {delivered ? "How did we do?" : "Loved your Babycon order?"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-mauve">
                      {delivered
                        ? "Share a quick review — our team reviews it for the website, and you can post it on Google too."
                        : "Leave feedback for your order — our team reviews it for the website, and you can share it on Google too."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedbackOpen(true)}
                    className="btn btn-primary h-9 shrink-0 px-4 text-xs"
                  >
                    <Star className="size-3.5" /> Write a review
                  </button>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadOrderReceipt(order)}
                    className="btn btn-outline h-9 px-4 text-xs"
                  >
                    <Download className="size-3.5" /> Download receipt
                  </button>
                  <Link to="/contact" className="btn btn-outline h-9 px-4 text-xs">
                    Need help
                  </Link>
                  <Link to="/shop" className="btn btn-primary h-9 px-4 text-xs">
                    Continue shopping
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        source="order"
        defaultName={feedbackOrder?.customerName ?? ""}
        defaultEmail={feedbackOrder?.email ?? ""}
        orderNumber={feedbackOrder?.number ?? deepLinkQuery(searchParams)}
        reviewUrl={reviewUrl}
      />
    </div>
  );
}

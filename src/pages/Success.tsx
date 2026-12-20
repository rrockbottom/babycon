import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Check, Download, Package, Truck } from "lucide-react";
import { money } from "../lib/api";
import { downloadOrderReceipt } from "../lib/receipt";
import { readOrders } from "./admin/shared";
import { FeedbackModal } from "../components/FeedbackModal";
import type { Order } from "../types";

type OrderState = {
  id: string;
  number: string;
  subtotal: number;
  shipping: number;
  discount?: number;
  total: number;
  status: string;
  paymentStatus?: Order["paymentStatus"];
  paymentMethod?: string;
  receiptNumber?: string;
  customerName?: string;
  email?: string;
  phone?: string;
  address?: string;
  items?: Order["items"];
  createdAt?: string;
};

export function Success() {
  const location = useLocation();
  const state = location.state as { order?: OrderState; email?: string } | null;
  const order = state?.order;
  const stored = order ? readOrders().find((entry) => entry.id === order.id || entry.number === order.number) : undefined;
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    if (!order) return;
    const timer = window.setTimeout(() => setFeedbackOpen(true), 700);
    return () => window.clearTimeout(timer);
  }, [order]);
  const receiptOrder: Order | null = stored ?? (order
    ? {
        id: order.id,
        number: order.number,
        userId: null,
        email: state?.email ?? order.email ?? "",
        customerName: order.customerName,
        phone: order.phone,
        address: order.address,
        subtotal: Number(order.subtotal) || 0,
        shipping: Number(order.shipping) || 0,
        discount: Number(order.discount) || 0,
        total: Number(order.total) || 0,
        status: order.status,
        paymentMethod: order.paymentMethod ?? "RAZORPAY",
        paymentStatus: order.paymentStatus ?? "PAID",
        receiptNumber: order.receiptNumber ?? `RCPT-${order.number}`,
        items: order.items ?? [],
        createdAt: order.createdAt ?? new Date().toISOString(),
      }
    : null);

  return (
    <div className="container-x py-14">
      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-white p-6 text-center sm:p-10">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-cerulean/10">
          <Check className="size-8 text-cerulean" />
        </span>
        <h1 className="mt-4 text-[30px] text-plum sm:text-[38px]">Thank you for your order</h1>
        <p className="mt-2 text-sm text-mauve">
          {order
            ? `Order ${order.number} is confirmed. A payment receipt has been emailed to ${state?.email ?? order.email ?? "your inbox"}, and you can download it below.`
            : "Your order is confirmed. A confirmation email is on its way."}
        </p>

        {order && (
          <div className="mt-6 rounded-2xl bg-blush/60 p-4 text-left text-sm">
            <div className="flex justify-between py-1">
              <span className="text-mauve">Order number</span>
              <span className="font-bold text-plum">{order.number}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-mauve">Status</span>
              <span className="font-semibold text-cerulean">{order.status}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-mauve">Subtotal</span>
              <span className="font-semibold">{money.format(order.subtotal)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-mauve">Shipping</span>
              <span className="font-semibold">
                {order.shipping === 0 ? "Free" : money.format(order.shipping)}
              </span>
            </div>
            {Number(order.discount) > 0 ? (
              <div className="flex justify-between py-1">
                <span className="text-mauve">Coupon discount</span>
                <span className="font-semibold text-cerulean">−{money.format(Number(order.discount))}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2">
              <span className="font-bold text-plum">Total</span>
              <span className="font-bold text-plum">{money.format(order.total)}</span>
            </div>
          </div>
        )}

        {receiptOrder ? (
          <div className="mt-5 rounded-2xl border border-[#ecdde5] bg-[linear-gradient(135deg,#fff8fb,#f6fbff)] p-4 text-left">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-berry">Receipt ready</p>
            <p className="mt-1 text-sm font-semibold text-plum">Download your Babycon payment receipt</p>
            <p className="mt-1 text-[11px] leading-relaxed text-mauve">A neat receipt with your order details, items, and payment summary.</p>
            <button
              type="button"
              onClick={() => downloadOrderReceipt(receiptOrder)}
              className="btn btn-primary mt-3 h-10 px-5 text-[11px]"
            >
              <Download className="size-4" /> Download receipt
            </button>
          </div>
        ) : null}

        <div className="mt-6 grid gap-2 text-left text-[12px] text-navy/75">
          <p className="flex items-center gap-2">
            <Package className="size-4 text-berry" /> Packed with care in 24–48 hours
          </p>
          <p className="flex items-center gap-2">
            <Truck className="size-4 text-berry" /> Usually delivered in 3–6 working days
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            to={order ? `/track-order?order=${encodeURIComponent(order.number)}` : "/track-order"}
            className="btn btn-primary"
          >
            Track your order
          </Link>
          <Link to="/shop" className="btn btn-outline">
            Keep shopping
          </Link>
        </div>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        source="order"
        defaultName={stored?.customerName ?? ""}
        defaultEmail={stored?.email ?? state?.email ?? ""}
        orderNumber={order?.number}
      />
    </div>
  );
}

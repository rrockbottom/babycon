import { Link, useLocation } from "react-router-dom";
import { Check, Package, Truck } from "lucide-react";
import { money } from "../lib/api";

type Order = {
  id: string;
  number: string;
  subtotal: number;
  shipping: number;
  discount?: number;
  total: number;
  status: string;
};

export function Success() {
  const location = useLocation();
  const state = location.state as { order?: Order; email?: string } | null;
  const order = state?.order;

  return (
    <div className="container-x py-14">
      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-white p-6 text-center sm:p-10">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-cerulean/10">
          <Check className="size-8 text-cerulean" />
        </span>
        <h1 className="mt-4 text-[30px] text-plum sm:text-[38px]">Thank you for your order</h1>
        <p className="mt-2 text-sm text-mauve">
          {order
            ? `Order ${order.number} is confirmed. We'll email ${state?.email ?? "you"} when it ships.`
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

        <div className="mt-6 grid gap-2 text-left text-[12px] text-navy/75">
          <p className="flex items-center gap-2">
            <Package className="size-4 text-berry" /> Packed with care in 24–48 hours
          </p>
          <p className="flex items-center gap-2">
            <Truck className="size-4 text-berry" /> Usually delivered in 3–6 working days
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to="/account" className="btn btn-primary">
            Track your order
          </Link>
          <Link to="/shop" className="btn btn-outline">
            Keep shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

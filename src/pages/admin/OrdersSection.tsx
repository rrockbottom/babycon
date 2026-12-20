import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  Printer,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Trash2,
  User,
} from "lucide-react";
import type { Order } from "../../types";
import { deleteServerOrder, saveServerOrder, type SaveOrderResult } from "../../lib/orders-server";
import { Panel, downloadReceipt, formatDate, money, printReceipt, writeOrders } from "./shared";

const statuses = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED"];
const paymentStatuses: NonNullable<Order["paymentStatus"]>[] = ["PENDING", "PAID", "REFUNDED"];

export function OrdersSection({
  orders,
  setOrders,
  notify,
  trashOrder,
  onRefresh,
  onStatusChange,
}: {
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  notify: (message: string) => void;
  trashOrder: (order: Order) => void;
  onRefresh: () => void | Promise<void>;
  onStatusChange: (order: Order, from: string, to: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const revenue = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const paid = orders.filter((order) => order.paymentStatus === "PAID").length;
  const pending = orders.length - paid;

  function patch(id: string, changes: Partial<Order>) {
    const previous = orders.find((order) => order.id === id);
    const next = orders.map((order) => (order.id === id ? { ...order, ...changes } : order));
    writeOrders(next);
    setOrders(next);
    if (previous && changes.status && changes.status !== previous.status) {
      onStatusChange(previous, previous.status, changes.status);
    }
    notify("Order updated");
    const updated = next.find((order) => order.id === id);
    if (updated) {
      void saveServerOrder(updated).then((result) => {
        if (!result.ok) {
          notify("Order updated here — server sync failed");
          return;
        }
        const messages: string[] = [];
        const emails: [string, SaveOrderResult["reviewEmail"]][] = [
          ["Payment receipt email", result.paymentEmail],
          ["Shipping update email", result.shippingEmail],
          ["Google review request email", result.reviewEmail],
        ];
        for (const [label, email] of emails) {
          if (!email) continue;
          if (email.sent) messages.push(`${label} sent`);
          else if (email.skipped) messages.push(`${label} skipped — ${email.skipped}`);
          else if (email.error) messages.push(`${label} failed — ${email.error}`);
        }
        if (messages.length) notify(messages.join(" · "));
      });
    }
  }

  function deleteOrder(order: Order) {
    if (confirmId !== order.id) {
      setConfirmId(order.id);
      return;
    }
    const next = orders.filter((item) => item.id !== order.id);
    writeOrders(next);
    setOrders(next);
    trashOrder(order);
    setConfirmId(null);
    notify(`Order ${order.number} moved to Recently deleted`);
    void deleteServerOrder(order.id).then((ok) => {
      if (!ok) notify(`Order ${order.number} removed here — server delete failed`);
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total orders", value: orders.length, icon: ShoppingBag, tone: "bg-[#efe8ff] text-[#6449a4]" },
          { label: "Revenue", value: money.format(revenue), icon: CreditCard, tone: "bg-[#e2f6ef] text-[#0b6b58]" },
          { label: "Paid receipts", value: paid, icon: Receipt, tone: "bg-[#fff3da] text-[#a86b00]" },
          { label: "Pending payments", value: pending, icon: Clock, tone: "bg-[#ffe7e9] text-[#e13b52]" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-white p-4">
            <span className={`flex size-9 items-center justify-center rounded-full ${stat.tone}`}>
              <stat.icon className="size-4" />
            </span>
            <p className="mt-3 font-display text-xl font-bold text-plum">{stat.value}</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-mauve">{stat.label}</p>
          </div>
        ))}
      </div>

      <Panel
        title="Orders & payments"
        subtitle="Every checkout creates an order with a payment receipt. Update status, confirm payment, print a receipt or delete an order."
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="btn btn-outline h-9 px-4 text-[11px]"
          >
            <RefreshCw className="size-3.5" /> Refresh
          </button>
        }
      >
        {orders.length ? (
          <div className="space-y-3">
            {orders.map((order) => {
              const open = openId === order.id;
              const paidOrder = order.paymentStatus === "PAID";
              return (
                <div key={order.id} className="rounded-2xl border border-line bg-sand">
                  <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[12px] font-bold text-navy">{order.number}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${paidOrder ? "bg-cerulean/10 text-cerulean" : "bg-[#fff3da] text-[#a86b00]"}`}>
                          {order.paymentStatus ?? "PENDING"}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-mauve">{order.status}</span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-navy/75">
                        {order.customerName || order.email} · {money.format(Number(order.total) || 0)} · {order.paymentMethod}
                      </p>
                      <p className="mt-0.5 text-[10px] text-mauve">{formatDate(order.createdAt)} · {order.items?.length ?? 0} item{order.items?.length === 1 ? "" : "s"} · {order.receiptNumber ?? "No receipt number"}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <select value={order.status} onChange={(event) => patch(order.id, { status: event.target.value })} className="h-8 rounded-lg border border-line bg-white px-2 text-[10px] font-semibold text-navy">
                        {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                      <select value={order.paymentStatus ?? "PENDING"} onChange={(event) => patch(order.id, { paymentStatus: event.target.value as Order["paymentStatus"] })} className="h-8 rounded-lg border border-line bg-white px-2 text-[10px] font-semibold text-navy">
                        {paymentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                      <button type="button" onClick={() => printReceipt(order)} aria-label={`Print receipt for ${order.number}`} className="rounded-lg border border-line bg-white p-1.5 text-cerulean hover:bg-blush">
                        <Printer className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => downloadReceipt(order)} aria-label={`Download receipt for ${order.number}`} className="rounded-lg border border-line bg-white p-1.5 text-plum hover:bg-blush">
                        <Download className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => setOpenId(open ? null : order.id)} aria-label={open ? "Hide order details" : "Show order details"} className="rounded-lg border border-line bg-white p-1.5 text-navy hover:bg-blush">
                        {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteOrder(order)}
                        aria-label={`Delete order ${order.number}`}
                        className={`rounded-lg border p-1.5 ${confirmId === order.id ? "border-berry bg-berry text-white" : "border-berry/30 bg-white text-berry hover:bg-berry/10"}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {confirmId === order.id ? (
                    <div className="mx-3 mb-3 rounded-xl border border-berry/30 bg-berry/5 px-3 py-2 text-[11px] font-semibold text-berry">
                      Click the delete icon again to move this order to Recently deleted.
                    </div>
                  ) : null}

                  {open ? (
                    <div className="border-t border-line px-3 py-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-white p-3 text-[11px] text-navy/80">
                          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-mauve"><User className="size-3" /> Customer</p>
                          <p className="mt-1 font-semibold text-navy">{order.customerName ?? "Guest"}</p>
                          <p>{order.email}</p>
                          <p>{order.phone}</p>
                          <p className="mt-1 text-mauve">{order.address}</p>
                        </div>
                        <div className="rounded-xl bg-white p-3 text-[11px] text-navy/80">
                          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-mauve"><Receipt className="size-3" /> Receipt</p>
                          <p className="mt-1">{order.receiptNumber ?? "—"}</p>
                          <p>Payment: {order.paymentMethod}</p>
                          <p>Status: {order.paymentStatus ?? "PENDING"} · {order.status}</p>
                          <p className="mt-1 text-mauve">{formatDate(order.createdAt)}</p>
                        </div>
                      </div>

                      <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-sand text-[9px] uppercase tracking-wide text-mauve">
                            <tr>
                              <th className="px-3 py-2">Item</th>
                              <th className="px-3 py-2">Size</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(order.items ?? []).map((item, index) => (
                              <tr key={`${order.id}-${item.productId}-${index}`} className="border-t border-line">
                                <td className="px-3 py-2 font-medium text-navy">{item.name}</td>
                                <td className="px-3 py-2 text-mauve">{item.size || "—"}</td>
                                <td className="px-3 py-2 text-right">{item.quantity}</td>
                                <td className="px-3 py-2 text-right font-semibold">{money.format(item.price * item.quantity)}</td>
                              </tr>
                            ))}
                            {!order.items?.length ? (
                              <tr><td colSpan={4} className="px-3 py-3 text-center text-mauve">Line items were not stored for this order.</td></tr>
                            ) : null}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex gap-4 text-mauve">
                          <span>Subtotal <strong className="text-navy">{money.format(order.subtotal)}</strong></span>
                          <span>Shipping <strong className="text-navy">{money.format(order.shipping)}</strong></span>
                          {Number(order.discount) > 0 ? (
                            <span>Discount <strong className="text-cerulean">−{money.format(Number(order.discount))}</strong></span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-mauve">Total</span>
                          <strong className="text-base text-plum">{money.format(Number(order.total) || 0)}</strong>
                          <button type="button" onClick={() => downloadReceipt(order)} className="btn btn-outline h-8 px-3 text-[10px]">
                            <Download className="size-3" /> Download receipt
                          </button>
                          <button type="button" onClick={() => printReceipt(order)} className="btn btn-cerulean h-8 px-3 text-[10px]">
                            <Printer className="size-3" /> Print receipt
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line p-10 text-center">
            <ShoppingBag className="mx-auto size-7 text-mauve" />
            <p className="mt-2 text-sm font-semibold text-navy">No orders yet</p>
            <p className="mt-1 text-xs text-mauve">Place a test order from the storefront checkout and it will appear here with a payment receipt.</p>
          </div>
        )}
      </Panel>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Package, User } from "lucide-react";
import { api, money } from "../lib/api";
import { authClient } from "../lib/auth-client";

type Order = {
  id: string;
  number: string;
  total: string | number;
  status: string;
  paymentMethod: string;
  createdAt: string;
};

export function Account() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!session?.user) return;
    setLoading(true);
    api<Order[]>("/api/orders")
      .then(setOrders)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [session?.user]);

  if (isPending) {
    return <div className="container-x py-20 text-center text-sm text-mauve">Loading your account…</div>;
  }

  if (!session?.user) {
    return (
      <div className="container-x py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-white p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-blush">
            <User className="size-6 text-berry" />
          </span>
          <h1 className="mt-4 text-[26px] text-plum">Sign in to your account</h1>
          <p className="mt-2 text-sm text-mauve">See your orders, saved pieces and delivery updates.</p>
          <Link to="/login" className="btn btn-primary mt-5 w-full">
            Sign in
          </Link>
          <Link to="/shop" className="mt-3 block text-[11px] text-mauve hover:text-berry">
            Continue as guest
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-x py-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-cerulean">My account</p>
          <h1 className="mt-1 text-[30px] text-plum sm:text-[38px]">
            Hello, {session.user.name?.split(" ")[0] ?? "there"}
          </h1>
          <p className="text-xs text-mauve">{session.user.email}</p>
        </div>
        <button
          onClick={async () => {
            await authClient.signOut();
            navigate("/");
          }}
          className="btn btn-outline h-10 text-xs"
        >
          <LogOut className="size-3.5" /> Sign out
        </button>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="h-fit min-w-0 rounded-2xl border border-line bg-white p-3 text-sm">
          <Link to="/account" className="block rounded-lg bg-blush px-3 py-2 font-semibold text-berry">
            Orders
          </Link>
          <Link to="/wishlist" className="block rounded-lg px-3 py-2 text-navy/70 hover:bg-blush/60">
            Wishlist
          </Link>
          <Link to="/shop" className="block rounded-lg px-3 py-2 text-navy/70 hover:bg-blush/60">
            Continue shopping
          </Link>
        </aside>

        <section className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg text-plum">
            <Package className="size-4 text-cerulean" /> Your orders
          </h2>
          {loading ? (
            <div className="mt-3 space-y-2">
              {[0, 1].map((index) => (
                <div key={index} className="h-20 animate-pulse rounded-2xl bg-blush" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-line bg-white p-8 text-center">
              <p className="font-display text-xl text-plum">No orders yet</p>
              <p className="mt-1 text-sm text-mauve">Your little haul will appear here.</p>
              <Link to="/shop" className="btn btn-primary mt-4">
                Start shopping
              </Link>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {orders.map((order) => (
                <li key={order.id} className="rounded-2xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-plum">{order.number}</p>
                      <p className="text-[11px] text-mauve">
                        {new Date(order.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        · {order.paymentMethod}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-plum">{money.format(Number(order.total))}</p>
                      <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-cerulean">
                        {order.status}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

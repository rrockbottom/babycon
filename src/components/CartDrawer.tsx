import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { money } from "../lib/api";
import { shippingFor } from "../lib/commerce";
import { useShippingConfig } from "../lib/catalog-store";
import { useShop } from "../store/shop";

export function CartDrawer() {
  const { cart, drawerOpen, setDrawerOpen, remove, setQty, subtotal, count } = useShop();
  const navigate = useNavigate();
  const shippingConfig = useShippingConfig();
  const shipping = shippingFor(subtotal, shippingConfig);
  const freeAbove = shippingConfig.active ? shippingConfig.freeAbove : 0;

  return (
    <div className={`fixed inset-0 z-50 ${drawerOpen ? "" : "pointer-events-none"}`}>
      <div
        className={`absolute inset-0 bg-plum/40 transition-opacity ${drawerOpen ? "opacity-100" : "opacity-0"}`}
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        className={`absolute right-0 top-0 flex h-full w-[92vw] max-w-[420px] flex-col bg-white shadow-2xl transition-transform duration-300 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
        aria-label="Shopping bag"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-bold text-plum">
            <ShoppingBag className="size-4" /> Your bag ({count})
          </p>
          <button onClick={() => setDrawerOpen(false)} aria-label="Close bag">
            <X className="size-5" />
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-blush">
              <ShoppingBag className="size-7 text-berry" />
            </span>
            <p className="font-display text-2xl text-plum">Your bag is empty</p>
            <p className="text-sm text-mauve">Little soft things are waiting for you.</p>
            <Link to="/shop" onClick={() => setDrawerOpen(false)} className="btn btn-primary mt-2">
              Start shopping
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {cart.map((item) => (
                <div key={item.key} className="flex gap-3">
                  <Link to={`/product/${item.slug}`} onClick={() => setDrawerOpen(false)} className="size-20 shrink-0 overflow-hidden rounded-xl bg-blush">
                    <img src={item.image} alt={item.name} className="size-full object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/product/${item.slug}`} onClick={() => setDrawerOpen(false)} className="line-clamp-2 text-[13px] font-semibold text-navy hover:text-berry">
                        {item.name}
                      </Link>
                      <button onClick={() => remove(item.key)} aria-label="Remove item" className="text-mauve hover:text-berry">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11px] text-mauve">
                      {[item.size, item.color].filter(Boolean).join(" · ")}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center rounded-full border border-line">
                        <button onClick={() => setQty(item.key, item.qty - 1)} className="p-1.5" aria-label="Decrease quantity">
                          <Minus className="size-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold">{item.qty}</span>
                        <button onClick={() => setQty(item.key, item.qty + 1)} className="p-1.5" aria-label="Increase quantity">
                          <Plus className="size-3" />
                        </button>
                      </div>
                      <p className="text-sm font-bold text-plum">{money.format(item.price * item.qty)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-line px-5 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-mauve">Subtotal</span>
                <span className="font-bold text-plum">{money.format(subtotal)}</span>
              </div>
              <p className="mt-1 text-[11px] text-mauve">
                {shipping === 0
                  ? "Free shipping unlocked 🎉"
                  : freeAbove > 0
                    ? `Add ${money.format(Math.max(0, freeAbove - subtotal))} more for free shipping`
                    : "Shipping will be calculated at checkout"}
              </p>
              <div className="mt-3 grid gap-2">
                <button
                  className="btn btn-primary w-full"
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate("/checkout");
                  }}
                >
                  Checkout
                </button>
                <Link to="/cart" onClick={() => setDrawerOpen(false)} className="btn btn-outline w-full">
                  View bag
                </Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

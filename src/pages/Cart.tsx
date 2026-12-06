import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { money } from "../lib/api";
import { shippingFor } from "../lib/commerce";
import { useShippingConfig } from "../lib/catalog-store";
import { useShop } from "../store/shop";

export function Cart() {
  const { cart, subtotal, setQty, remove, count } = useShop();
  const navigate = useNavigate();
  const shippingConfig = useShippingConfig();
  const shipping = shippingFor(subtotal, shippingConfig);
  const freeAbove = shippingConfig.active ? shippingConfig.freeAbove : 0;

  if (cart.length === 0) {
    return (
      <div className="container-x flex flex-col items-center py-20 text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-blush">
          <ShoppingBag className="size-8 text-berry" />
        </span>
        <h1 className="mt-5 text-[30px] text-plum">Your bag is empty</h1>
        <p className="mt-2 max-w-sm text-sm text-mauve">
          Add a few soft things and they'll show up right here.
        </p>
        <Link to="/shop" className="btn btn-primary mt-6">
          Start shopping <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="container-x py-8">
      <div className="flex items-end justify-between">
        <div>
          <p className="eyebrow text-cerulean">Your bag</p>
          <h1 className="mt-1.5 text-[32px] text-plum sm:text-[42px]">{count} little {count === 1 ? "thing" : "things"}</h1>
        </div>
        <Link to="/shop" className="text-[11px] font-bold uppercase tracking-[0.14em] text-plum hover:text-berry">
          Keep shopping
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 divide-y divide-line rounded-2xl border border-line bg-white">
          {cart.map((item) => (
            <div key={item.key} className="flex gap-3 p-4">
              <Link to={`/product/${item.slug}`} className="size-24 shrink-0 overflow-hidden rounded-xl bg-blush">
                <img src={item.image} alt={item.name} className="size-full object-cover" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/product/${item.slug}`} className="text-sm font-semibold text-navy hover:text-berry">
                      {item.name}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-mauve">
                      {[item.size, item.color].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <button onClick={() => remove(item.key)} aria-label="Remove" className="text-mauve hover:text-berry">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center rounded-full border border-line">
                    <button onClick={() => setQty(item.key, item.qty - 1)} className="p-2" aria-label="Decrease">
                      <Minus className="size-3" />
                    </button>
                    <span className="w-7 text-center text-xs font-semibold">{item.qty}</span>
                    <button onClick={() => setQty(item.key, item.qty + 1)} className="p-2" aria-label="Increase">
                      <Plus className="size-3" />
                    </button>
                  </div>
                  <p className="text-sm font-bold text-plum">{money.format(item.price * item.qty)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <aside className="h-fit min-w-0 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-28">
          <h2 className="text-lg text-plum">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-mauve">Subtotal</dt>
              <dd className="font-semibold text-navy">{money.format(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mauve">Shipping</dt>
              <dd className="font-semibold text-navy">{shipping === 0 ? "Free" : money.format(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-base">
              <dt className="font-bold text-plum">Total</dt>
              <dd className="font-bold text-plum">{money.format(subtotal + shipping)}</dd>
            </div>
          </dl>
          {freeAbove > 0 && subtotal < freeAbove && (
            <p className="mt-3 rounded-xl bg-blush px-3 py-2 text-[11px] text-berry">
              Add {money.format(freeAbove - subtotal)} more to unlock free shipping.
            </p>
          )}
          <button onClick={() => navigate("/checkout")} className="btn btn-primary mt-4 w-full">
            Checkout <ArrowRight className="size-4" />
          </button>
          <p className="mt-3 text-center text-[10px] text-mauve">
            Secure payments · UPI, cards & net banking
          </p>
        </aside>
      </div>
    </div>
  );
}

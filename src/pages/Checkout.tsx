import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock, Tag } from "lucide-react";
import { api, money } from "../lib/api";
import { loadRazorpay, payWithRazorpay, type RazorpaySuccess } from "../lib/razorpay";
import { useShop } from "../store/shop";
import { loadCatalog, refreshCatalog, useCatalogVersion, useShippingConfig } from "../lib/catalog-store";
import { shippingFor } from "../lib/commerce";
import { Combobox } from "../components/Combobox";
import { STATE_NAMES, districtsForState, findStateName, matchDistrict } from "../lib/india-locations";
import { lookupPincode } from "../lib/pincode";
import { readOrders, writeOrders } from "./admin/shared";
import type { Order } from "../types";

type OrderResult = {
  id: string;
  number: string;
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  paymentStatus?: Order["paymentStatus"];
  discount?: number;
  mock?: boolean;
};

type PaymentIntent = {
  id: string;
  mock: boolean;
  amount?: number;
  currency?: string;
  keyId?: string | null;
};

const fields = [
  { name: "name", label: "Full name", placeholder: "Ananya Raman", required: true },
  { name: "email", label: "Email", placeholder: "you@example.com", type: "email", required: true },
  { name: "phone", label: "Phone", placeholder: "98765 43210", required: true },
  { name: "address1", label: "Address", placeholder: "House / street", required: true },
  { name: "address2", label: "Apartment, landmark", placeholder: "Optional" },
  { name: "pincode", label: "PIN code", placeholder: "627601", required: true },
] as const;

type FieldName = (typeof fields)[number]["name"] | "city" | "state";

export function Checkout() {
  const { cart, subtotal, clear } = useShop();
  const navigate = useNavigate();
  const [form, setForm] = useState<Record<FieldName, string>>({
    name: "",
    email: "",
    phone: "",
    address1: "",
    address2: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [payment] = useState<"COD" | "RAZORPAY">("RAZORPAY");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState<{ code: string; amount: number; label?: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponConfig, setCouponConfig] = useState<{ code: string; amount: number; active: boolean; label?: string } | null>(null);
  const [onlineReady, setOnlineReady] = useState<boolean | null>(null);
  const [pinStatus, setPinStatus] = useState<"idle" | "loading" | "found" | "notfound" | "error">("idle");
  const [pinMessage, setPinMessage] = useState("");
  const pinRequest = useRef(0);
  const shippingConfig = useShippingConfig();
  const catalogVersion = useCatalogVersion();
  const placed = useRef(false);
  const intentRef = useRef<{ key: string; promise: Promise<PaymentIntent> } | null>(null);

  // Keep the Razorpay checkout script and the server-priced payment intent warm
  // before the customer taps "Place order" so the payment sheet opens at once.
  const checkoutItems = useMemo(
    () =>
      cart.map((item) => ({
        productId: item.productId,
        quantity: item.qty,
        size: item.size,
        color: item.color,
      })),
    [cart],
  );
  const intentKey = useMemo(
    () => JSON.stringify({ items: checkoutItems, couponCode: couponApplied?.code ?? null }),
    [checkoutItems, couponApplied?.code],
  );

  function requestIntent(key: string) {
    if (intentRef.current?.key === key) return intentRef.current.promise;
    const promise = api<PaymentIntent>("/api/checkout/razorpay", {
      method: "POST",
      body: JSON.stringify({
        items: checkoutItems,
        couponCode: couponApplied?.code ?? null,
      }),
    });
    intentRef.current = { key, promise };
    promise.catch(() => {
      if (intentRef.current?.promise === promise) intentRef.current = null;
    });
    return promise;
  }

  useEffect(() => {
    if (!cart.length || onlineReady === false) return;
    void loadRazorpay();
    void requestIntent(intentKey).catch(() => undefined);
  }, [intentKey, onlineReady, cart.length]);

  useEffect(() => {
    loadCatalog().then((c) => {
      if (c.coupon && c.coupon.active && c.coupon.code) setCouponConfig(c.coupon);
    }).catch(() => undefined);
  }, [catalogVersion]);

  useEffect(() => {
    fetch("/api/health", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { razorpay?: { configured?: boolean } } | null) =>
        setOnlineReady(Boolean(payload?.razorpay?.configured)),
      )
      .catch(() => setOnlineReady(null));
  }, []);

  const shipping = shippingFor(subtotal, shippingConfig);
  const discount = couponApplied ? Math.min(couponApplied.amount, subtotal) : 0;
  const total = Math.max(0, subtotal + shipping - discount);

  useEffect(() => {
    if (cart.length === 0 && !placed.current) navigate("/cart", { replace: true });
  }, [cart.length, navigate]);

  const set = (name: FieldName, value: string) => setForm((current) => ({ ...current, [name]: value }));

  function handleStateChange(value: string) {
    setForm((current) => {
      const options = districtsForState(value);
      const keepCity =
        current.city.length > 0 &&
        options.some((district) => district.toLowerCase() === current.city.trim().toLowerCase());
      return { ...current, state: value, city: keepCity ? current.city : "" };
    });
  }

  async function handlePincode(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 6);
    set("pincode", digits);
    const token = ++pinRequest.current;
    if (digits.length !== 6) {
      setPinStatus("idle");
      setPinMessage("");
      return;
    }
    setPinStatus("loading");
    setPinMessage("Looking up PIN code…");
    try {
      const result = await lookupPincode(digits);
      if (pinRequest.current !== token) return;
      if (!result) {
        setPinStatus("notfound");
        setPinMessage("Couldn't find that PIN code — please choose state and district manually.");
        return;
      }
      const stateName = findStateName(result.state);
      setForm((current) => ({
        ...current,
        state: stateName,
        city: matchDistrict(stateName, result.district) || result.district,
      }));
      setPinStatus("found");
      setPinMessage(`Auto-filled: ${stateName} · ${matchDistrict(stateName, result.district) || result.district}`);
    } catch {
      if (pinRequest.current !== token) return;
      setPinStatus("error");
      setPinMessage("Couldn't look up the PIN code right now — please choose state and district manually.");
    }
  }

  const districtOptions = districtsForState(form.state);

  function applyCoupon() {
    const code = couponCode.trim().toUpperCase();
    if (!code) { setCouponMsg("Enter a coupon code."); return; }
    if (!couponConfig || !couponConfig.active) { setCouponMsg("No coupon available right now."); return; }
    if (code !== couponConfig.code.trim().toUpperCase()) { setCouponMsg("Invalid coupon code."); setCouponApplied(null); return; }
    setCouponApplied({ code: couponConfig.code.trim().toUpperCase(), amount: Number(couponConfig.amount) || 0, label: couponConfig.label });
    setCouponMsg(`Coupon applied! You saved ${money.format(Number(couponConfig.amount) || 0)}.`);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (payment === "RAZORPAY" && onlineReady === false) {
      setError("Online payment is being activated. Please check back shortly.");
      setBusy(false);
      return;
    }
    try {
      let paymentProof: RazorpaySuccess | null = null;
      if (payment === "RAZORPAY") {
        const intent = await requestIntent(intentKey);
        if (intent.mock || !intent.keyId) {
          // Offline/demo mode (no Razorpay keys reachable from this device).
          setStep("Demo payment approved...");
        } else {
          setStep("Opening Razorpay...");
          paymentProof = await payWithRazorpay({
            keyId: intent.keyId,
            orderId: intent.id,
            amount: Number(intent.amount) || Math.round(total * 100),
            name: form.name,
            email: form.email,
            phone: form.phone,
            description: `Babycon · ${cart.length} item${cart.length === 1 ? "" : "s"}`,
          });
        }
      }

      setStep("Placing your order...");
      const order = await api<OrderResult>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customer: form,
          paymentMethod: payment,
          payment: paymentProof,
          couponCode: couponApplied?.code ?? null,
          discount,
          items: checkoutItems,
        }),
      });

      // Persist locally so admin + track order can see it
      const localOrder: Order = {
        id: order.id,
        number: order.number,
        userId: null,
        email: form.email,
        customerName: form.name,
        phone: form.phone,
        address: [form.address1, form.address2, form.city, form.state, form.pincode].filter(Boolean).join(", "),
        subtotal: Number(order.subtotal ?? subtotal),
        shipping: Number(order.shipping ?? shipping),
        discount: Number(order.discount ?? discount),
        total: Number(order.total ?? total),
        status: order.status || "PENDING",
        paymentMethod: payment,
        paymentStatus: order.paymentStatus ?? (payment === "COD" ? "PENDING" : "PAID"),
        receiptNumber: `RCPT-${order.number}`,
        items: cart.map((item) => ({
          productId: item.productId,
          name: item.name,
          slug: item.slug,
          price: item.price,
          quantity: item.qty,
          size: item.size,
          color: item.color,
          image: item.image,
        })),
        createdAt: new Date().toISOString(),
      };
      try {
        const existing = readOrders();
        writeOrders([localOrder, ...existing.filter((o) => o.id !== localOrder.id)]);
      } catch { /* ignore */ }

      placed.current = true;
      clear();
      void refreshCatalog().catch(() => undefined);
      navigate("/checkout/success", { state: { order: { ...order, total: localOrder.total }, email: form.email, discount } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
      setStep("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-x py-8">
      <Link to="/cart" className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-plum hover:text-berry">
        <ArrowLeft className="size-3.5" /> Back to bag
      </Link>
      <h1 className="mt-3 text-[32px] text-plum sm:text-[42px]">Checkout</h1>

      <form onSubmit={submit} className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-lg text-plum">Delivery details</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.name} className={field.name === "address1" ? "sm:col-span-2" : ""}>
                  <span className="text-[11px] font-semibold text-navy/70">
                    {field.label}
                    {"required" in field && field.required ? " *" : ""}
                  </span>
                  {field.name === "pincode" ? (
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      value={form.pincode}
                      onChange={(event) => void handlePincode(event.target.value)}
                      placeholder={field.placeholder}
                      className="field mt-1"
                    />
                  ) : (
                    <input
                      required={"required" in field && field.required}
                      type={"type" in field ? field.type : "text"}
                      value={form[field.name]}
                      onChange={(event) => set(field.name, event.target.value)}
                      placeholder={field.placeholder}
                      className="field mt-1"
                    />
                  )}
                </label>
              ))}

              <label>
                <span className="text-[11px] font-semibold text-navy/70">State *</span>
                <Combobox
                  value={form.state}
                  onChange={handleStateChange}
                  options={STATE_NAMES}
                  placeholder="Start typing or pick a state"
                  required
                  ariaLabel="State"
                  emptyMessage="No matching state — you can keep typing your state"
                />
              </label>

              <label>
                <span className="text-[11px] font-semibold text-navy/70">District *</span>
                <Combobox
                  value={form.city}
                  onChange={(value) => set("city", value)}
                  options={districtOptions}
                  placeholder={form.state ? "Start typing or pick a district" : "Choose a state first, or type your district"}
                  required
                  ariaLabel="District"
                  emptyMessage="No matching district — you can keep typing your district"
                />
              </label>
            </div>

            {pinMessage ? (
              <p
                className={`mt-3 rounded-lg px-3 py-2 text-[11px] font-medium ${
                  pinStatus === "found"
                    ? "bg-cerulean/10 text-cerulean"
                    : pinStatus === "loading"
                      ? "bg-sand text-mauve"
                      : "bg-blush/70 text-plum"
                }`}
              >
                {pinMessage}
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-lg text-plum">Payment</h2>
            <div className="mt-3 grid gap-2">
              <label
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  onlineReady === false
                    ? "cursor-not-allowed border-line opacity-60"
                    : "cursor-pointer border-berry bg-blush/50"
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="RAZORPAY"
                  checked
                  readOnly
                  disabled={onlineReady === false}
                  className="mt-1 accent-berry"
                />
                <span>
                  <span className="block text-sm font-semibold text-navy">Pay online (Razorpay)</span>
                  <span className="block text-[11px] text-mauve">
                    {onlineReady === false
                      ? "Activation in progress — online checkout opens once Razorpay is live"
                      : "UPI, cards and net banking — secure"}
                  </span>
                </span>
              </label>
            </div>
            {onlineReady === false ? (
              <p className="mt-3 rounded-lg bg-blush/60 px-3 py-2 text-[11px] font-medium text-plum">
                Payments are being activated. Please check back in a little while to place your order.
              </p>
            ) : null}
          </section>
        </div>

        <aside className="h-fit min-w-0 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-28">
          <h2 className="text-lg text-plum">Your order</h2>
          <ul className="mt-3 max-h-64 space-y-2.5 overflow-y-auto">
            {cart.map((item) => (
              <li key={item.key} className="flex items-center gap-2.5">
                <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-blush">
                  <img src={item.image} alt="" className="size-full object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-navy">{item.name}</span>
                  <span className="block text-[10px] text-mauve">Qty {item.qty}</span>
                </span>
                <span className="text-[12px] font-semibold text-plum">{money.format(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-line pt-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy/70"><Tag className="size-3.5 text-berry" /> Coupon code</p>
            <div className="mt-2 flex gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Enter code"
                className="field h-9 flex-1"
              />
              <button type="button" onClick={applyCoupon} className="btn btn-outline h-9 px-3 text-xs">Apply</button>
            </div>
            {couponMsg ? <p className={`mt-2 text-[11px] ${couponApplied ? "text-cerulean" : "text-berry"}`}>{couponMsg}</p> : null}
          </div>

          <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-mauve">Subtotal</dt>
              <dd className="font-semibold">{money.format(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mauve">Shipping</dt>
              <dd className="font-semibold">{shipping === 0 ? "Free" : money.format(shipping)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between text-cerulean">
                <dt>Coupon ({couponApplied?.code})</dt>
                <dd className="font-semibold">- {money.format(discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2">
              <dt className="font-bold text-plum">Total</dt>
              <dd className="font-bold text-plum">{money.format(total)}</dd>
            </div>
          </dl>
          {error && <p className="mt-3 rounded-lg bg-berry/10 px-3 py-2 text-[11px] text-berry">{error}</p>}
          <button type="submit" disabled={busy || onlineReady === false} className="btn btn-primary mt-4 w-full disabled:opacity-60">
            <Lock className="size-3.5" /> {busy ? step || "Please wait..." : `Place order - ${money.format(total)}`}
          </button>
          <p className="mt-3 text-center text-[10px] text-mauve">
            By placing an order you agree to our shipping & returns policy.
          </p>
        </aside>
      </form>
    </div>
  );
}

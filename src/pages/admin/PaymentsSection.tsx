import { useEffect, useState } from "react";
import { Check, CreditCard, ExternalLink, Eye, EyeOff, Loader2, ShieldCheck, Unplug } from "lucide-react";
import { adminAuthHeaders } from "../../lib/admin-session";
import { AdminField, Panel } from "./shared";

type PaymentStatus = {
  configured: boolean;
  keyId: string | null;
  source: "env" | "database" | null;
  canEdit: boolean;
};

export function PaymentsSection({ notify }: { notify: (message: string) => void }) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/payments", { headers: { ...adminAuthHeaders() } });
      const payload = (await response.json().catch(() => null)) as
        | (PaymentStatus & { error?: string })
        | null;
      if (!response.ok || !payload) {
        setError(payload?.error ?? "Could not load payment settings.");
        return;
      }
      setStatus(payload);
      setKeyId(payload.configured && payload.keyId ? payload.keyId : "");
    } catch {
      setError("Could not reach the store server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/payments", {
        method: "PUT",
        headers: { "content-type": "application/json", ...adminAuthHeaders() },
        body: JSON.stringify({ keyId, keySecret }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; keyId?: string | null; configured?: boolean }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error ?? "Could not save the Razorpay keys.");
        return;
      }
      setKeySecret("");
      setMessage(
        payload.configured
          ? "Razorpay is linked. Online payments will appear at checkout."
          : "Razorpay has been disconnected.",
      );
      notify(payload.configured ? "Razorpay linked" : "Razorpay disconnected");
      await refresh();
    } catch {
      setError("Could not reach the store server.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("Disconnect Razorpay? Customers will only be able to pay with Cash on Delivery.")) return;
    setKeyId("");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/payments", {
        method: "PUT",
        headers: { "content-type": "application/json", ...adminAuthHeaders() },
        body: JSON.stringify({ keyId: "" }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error ?? "Could not disconnect Razorpay.");
        return;
      }
      setMessage("Razorpay has been disconnected.");
      notify("Razorpay disconnected");
      await refresh();
    } catch {
      setError("Could not reach the store server.");
    } finally {
      setBusy(false);
    }
  }

  const configured = Boolean(status?.configured);

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel
        title="Payments"
        subtitle="Link your Razorpay account so customers can pay by UPI, card, or net banking. Cash on Delivery keeps working alongside it."
        action={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${
              configured ? "bg-cerulean/10 text-cerulean" : "bg-line text-mauve"
            }`}
          >
            {configured ? <ShieldCheck className="size-3.5" /> : <CreditCard className="size-3.5" />}
            {configured ? "Connected" : "Not linked"}
          </span>
        }
      >
        {loading ? (
          <p className="flex items-center gap-2 rounded-xl border border-line bg-sand px-4 py-3 text-xs text-mauve">
            <Loader2 className="size-4 animate-spin" /> Checking payment settings…
          </p>
        ) : status && !status.canEdit ? (
          <div className="rounded-xl border border-line bg-sand p-4 text-sm text-navy">
            <p className="font-semibold">Razorpay is configured from the server environment.</p>
            <p className="mt-1 text-xs text-mauve">
              The keys on this deployment are managed by the Cloudflare Worker secrets, so they cannot be
              changed from here.
            </p>
            {status.keyId ? (
              <p className="mt-3 text-[11px] text-mauve">
                Key ID: <span className="font-mono text-navy">{status.keyId}</span>
              </p>
            ) : null}
          </div>
        ) : (
          <form onSubmit={save} className="space-y-3">
            <AdminField
              label="Razorpay Key ID"
              hint="Starts with rzp_live_ (or rzp_test_ while testing)."
            >
              <input
                value={keyId}
                onChange={(event) => setKeyId(event.target.value.trim())}
                className="field h-10 font-mono"
                placeholder="rzp_live_xxxxxxxxxxxxxx"
                autoComplete="off"
                spellCheck={false}
              />
            </AdminField>

            <AdminField
              label="Razorpay Key Secret"
              hint={
                configured
                  ? "Leave blank to keep the saved secret. Paste a new one to replace it."
                  : "Copy this from the Razorpay dashboard. It is stored on the server only."
              }
            >
              <div className="relative">
                <input
                  type={showSecret ? "text" : "password"}
                  value={keySecret}
                  onChange={(event) => setKeySecret(event.target.value.trim())}
                  className="field h-10 pr-10 font-mono"
                  placeholder={configured ? "•••••••••••• (saved)" : "Enter the key secret"}
                  autoComplete="new-password"
                  spellCheck={false}
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((value) => !value)}
                  aria-label={showSecret ? "Hide key secret" : "Show key secret"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-mauve hover:bg-sand hover:text-navy"
                >
                  {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </AdminField>

            {error ? (
              <p className="rounded-xl border border-berry/30 bg-berry/5 px-3 py-2 text-[11px] font-semibold text-berry">
                {error}
              </p>
            ) : null}
            {message ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                {message}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-mauve">
                {configured
                  ? "Online payments are live at checkout."
                  : "Add both keys to turn on online payments."}
              </p>
              <div className="flex items-center gap-2">
                {configured ? (
                  <button
                    type="button"
                    onClick={disconnect}
                    disabled={busy}
                    className="btn btn-outline h-9 px-3 text-[11px] text-berry disabled:opacity-40"
                  >
                    <Unplug className="size-3.5" /> Disconnect
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={busy || !keyId.trim()}
                  className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40"
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                  {configured ? "Update keys" : "Link Razorpay"}
                </button>
              </div>
            </div>
          </form>
        )}
      </Panel>

      <Panel title="How to find your keys" subtitle="Takes about a minute in the Razorpay dashboard.">
        <ol className="space-y-3 text-[12px] leading-relaxed text-navy/80">
          <li className="rounded-xl border border-line bg-sand p-3">
            <span className="font-bold text-navy">1.</span> Sign in at{" "}
            <a
              href="https://dashboard.razorpay.com/app/keys"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-berry underline decoration-berry/30 underline-offset-2"
            >
              dashboard.razorpay.com/app/keys <ExternalLink className="size-3" />
            </a>
          </li>
          <li className="rounded-xl border border-line bg-sand p-3">
            <span className="font-bold text-navy">2.</span> Make sure the account is activated and you are
            on <span className="font-semibold">Live mode</span> for real payments (use Test mode keys
            while trying it out).
          </li>
          <li className="rounded-xl border border-line bg-sand p-3">
            <span className="font-bold text-navy">3.</span> Generate a key if needed, then copy the{" "}
            <span className="font-semibold">Key ID</span> and <span className="font-semibold">Key Secret</span>{" "}
            into this form.
          </li>
          <li className="rounded-xl border border-line bg-sand p-3">
            <span className="font-bold text-navy">4.</span> Click <span className="font-semibold">Link Razorpay</span>.
            The keys are checked with Razorpay before they are saved.
          </li>
        </ol>
        <p className="mt-3 rounded-xl border border-cerulean/20 bg-cerulean/5 px-3 py-2 text-[11px] leading-relaxed text-navy/75">
          The Key Secret is kept on the server and is never sent to customers. Orders are only marked paid
          after Razorpay&apos;s signature and amount are verified.
        </p>
      </Panel>
    </div>
  );
}

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { authClient } from "../lib/auth-client";
import { Logo } from "../components/Logo";
import { assetUrl } from "../lib/assets";

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result =
        mode === "login"
          ? await authClient.signIn.email({ email: normalizeEmail(email), password })
          : await authClient.signUp.email({
              email: normalizeEmail(email),
              password,
              name: name || email.split("@")[0],
            });
      if (result.error) {
        setError(result.error.message ?? "Could not sign in.");
        return;
      }
      navigate("/account");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-x py-12">
      <div className="mx-auto grid max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-line bg-white md:grid-cols-2">
        <div className="relative hidden bg-plum p-8 text-white md:block">
          <img
            src={assetUrl("/images/collections/collection-new-born-essentials.webp")}
            alt=""
            className="absolute inset-0 size-full object-cover opacity-30"
          />
          <div className="relative flex h-full flex-col justify-between">
            <Logo plaque className="h-9" />
            <div>
              <p className="eyebrow text-rose">Gentle beginnings</p>
              <h2 className="mt-2 text-[30px] leading-tight text-white">
                A softer way to shop for your little one.
              </h2>
              <p className="mt-3 text-sm text-white/70">
                Save your wishlist, track orders and get early access to new batches.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-9">
          <div className="flex rounded-full bg-blush p-1 text-xs font-bold">
            {(["login", "register"] as const).map((value) => (
              <button
                key={value}
                onClick={() => {
                  setMode(value);
                  setError("");
                }}
                className={`flex-1 rounded-full py-2 transition ${
                  mode === value ? "bg-white text-plum shadow-sm" : "text-mauve"
                }`}
              >
                {value === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <h1 className="mt-5 text-[26px] text-plum">
            {mode === "login" ? "Welcome back" : "Join the family"}
          </h1>
          <p className="mt-1 text-[12px] text-mauve">
            {mode === "login" ? "Sign in to see your orders and saved pieces." : "It takes less than a minute."}
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3" autoComplete="off">
            {mode === "register" && (
              <label className="block">
                <span className="text-[11px] font-semibold text-navy/70">Name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoComplete="off" className="field mt-1" />
              </label>
            )}
            <label className="block">
              <span className="text-[11px] font-semibold text-navy/70">Email</span>
              <input
                required
                type="email"
                name="babycon-customer-email"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="field mt-1"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-navy/70">Password</span>
              <span className="relative mt-1 block">
                <input
                  required
                  minLength={6}
                  type={show ? "text" : "password"}
                  name="babycon-customer-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((value) => !value)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-mauve"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </label>

            {error && <p className="rounded-lg bg-berry/10 px-3 py-2 text-[11px] text-berry">{error}</p>}

            <button type="submit" disabled={busy} className="btn btn-primary w-full disabled:opacity-60">
              {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] text-mauve">
            <Link to="/" className="hover:text-berry">
              Continue browsing
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

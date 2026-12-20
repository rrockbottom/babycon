import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, X } from "lucide-react";
import { adminLogin } from "../../lib/admin-session";
import { Doodle } from "../../components/Doodles";
import { Logo } from "../../components/Logo";

const MAX_LOGIN_ATTEMPTS = 3;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const LOGIN_GUARD_KEY = "babycon.admin.login-guard";

type LoginGuard = { attempts: number; lockedUntil: number };

function readLoginGuard(): LoginGuard {
  try {
    const raw = localStorage.getItem(LOGIN_GUARD_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LoginGuard>;
    return {
      attempts: Math.max(0, Number(parsed.attempts) || 0),
      lockedUntil: Math.max(0, Number(parsed.lockedUntil) || 0),
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

export function AdminGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [guard, setGuard] = useState<LoginGuard>(() => readLoginGuard());
  const [now, setNow] = useState(() => Date.now());

  const locked = guard.lockedUntil > now;
  const remainingSeconds = Math.max(0, Math.ceil((guard.lockedUntil - now) / 1000));
  const remainingLabel = `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const lockProgress = locked
    ? Math.min(100, Math.max(0, (remainingSeconds / (LOGIN_LOCK_MS / 1000)) * 100))
    : 0;
  const attemptsLeft = Math.max(0, MAX_LOGIN_ATTEMPTS - guard.attempts);

  useEffect(() => {
    if (!guard.lockedUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [guard.lockedUntil]);

  useEffect(() => {
    if (guard.lockedUntil && guard.lockedUntil <= now) {
      localStorage.removeItem(LOGIN_GUARD_KEY);
      setGuard({ attempts: 0, lockedUntil: 0 });
      setError("");
    }
  }, [guard.lockedUntil, now]);

  function saveGuard(next: LoginGuard) {
    setGuard(next);
    if (next.attempts === 0 && next.lockedUntil === 0) {
      localStorage.removeItem(LOGIN_GUARD_KEY);
    } else {
      localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(next));
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || locked) return;

    setBusy(true);
    setError("");

    const result = await adminLogin(email.trim(), password);

    if (!result.ok) {
      const attempts = guard.attempts + 1;
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        saveGuard({ attempts: MAX_LOGIN_ATTEMPTS, lockedUntil: Date.now() + LOGIN_LOCK_MS });
        setNow(Date.now());
        setError("");
      } else {
        saveGuard({ attempts, lockedUntil: 0 });
        const left = MAX_LOGIN_ATTEMPTS - attempts;
        setError(
          `${result.error ?? "Incorrect email or password."} ${left} attempt${left === 1 ? "" : "s"} left.`,
        );
      }
      setBusy(false);
      return;
    }

    saveGuard({ attempts: 0, lockedUntil: 0 });
    setPassword("");
    onUnlocked();
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-sand lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-plum px-14 py-12 text-cream lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute -right-28 -top-28 size-96 rounded-full bg-berry/45 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-36 -left-24 size-[26rem] rounded-full bg-cerulean/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute right-16 top-1/3 size-40 rounded-full border border-cream/10" />

        <Link to="/" className="relative inline-flex">
          <Logo plaque className="h-9" />
        </Link>

        <div className="relative mt-auto">
          <p className="eyebrow text-rose">Babycon studio</p>
          <h1 className="mt-3 max-w-sm font-display text-[44px] leading-[1.05]">For every little first.</h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream/70">
            The quiet back office behind the storefront — products, banners, age circles, orders and
            home page content, all in one place.
          </p>
          <ul className="mt-9 space-y-3 text-sm text-cream/80">
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-rose" />
              Only the store administrator can sign in.
            </li>
            <li className="flex items-start gap-3">
              <LockKeyhole className="mt-0.5 size-4 shrink-0 text-rose" />
              Login locks for 5 minutes after 3 wrong attempts.
            </li>
          </ul>
        </div>

        <p className="relative mt-auto pt-14 text-[10px] font-semibold uppercase tracking-[0.24em] text-cream/40">
          Erode · Tamil Nadu
        </p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <Link to="/" className="mb-8 inline-flex lg:hidden">
            <Logo className="h-10" />
          </Link>

          <div className="relative overflow-hidden rounded-[28px] border border-line bg-white p-7 shadow-[0_40px_90px_-60px_rgba(46,24,34,0.55)] sm:p-9">
            <Doodle name="sparkle" className="right-4 top-4 size-6" />
            <Doodle name="cloud" className="doodle-float -right-2 top-10 size-10 opacity-60" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#efe8ff,#ffe9f2)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-berry">
              <LockKeyhole className="size-3" /> Studio access
            </span>
            <h2 className="mt-4 font-display text-[30px] leading-tight text-plum">Admin login</h2>
            <p className="mt-1 text-sm text-mauve">Sign in to manage the Babycon storefront.</p>

            <form onSubmit={submit} className="mt-7 space-y-4" autoComplete="off">
              <label className="block text-xs font-semibold text-navy/70">
                Email
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#7c3aed]" />
                  <input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="field h-11 w-full pl-10"
                    type="email"
                    name="babycon-admin-email"
                    autoComplete="off"
                    placeholder="Enter your email"
                    disabled={locked || busy}
                    required
                  />
                </div>
              </label>

              <label className="block text-xs font-semibold text-navy/70">
                Password
                <div className="relative mt-1.5">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#a86b00]" />
                  <input
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="field h-11 w-full pl-10 pr-11"
                    type={showPassword ? "text" : "password"}
                    name="babycon-admin-password"
                    autoComplete="new-password"
                    placeholder="Enter your password"
                    disabled={locked || busy}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-mauve transition hover:bg-blush hover:text-berry"
                    disabled={busy}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </label>

              {error ? (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-berry/20 bg-berry/5 px-3 py-2.5 text-xs font-medium text-berry">
                  <X className="mt-0.5 size-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              {locked ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
                  <div className="flex items-center justify-between gap-3 text-xs font-semibold text-amber-800">
                    <span className="flex items-center gap-1.5">
                      <LockKeyhole className="size-3.5" /> Login locked
                    </span>
                    <span className="tabular-nums">{remainingLabel}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-amber-200/70">
                    <div className="h-full rounded-full bg-amber-500 transition-[width] duration-1000 ease-linear" style={{ width: `${lockProgress}%` }} />
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-amber-800/80">Too many wrong attempts. Try again when the timer ends.</p>
                </div>
              ) : null}

              <button type="submit" disabled={busy || locked} className="btn btn-primary h-11 w-full disabled:cursor-not-allowed disabled:opacity-60">
                {locked ? `Try again in ${remainingLabel}` : busy ? "Signing in…" : "Sign in"}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4 text-[11px] text-mauve">
              <span>{locked ? "Locked for 5 minutes" : guard.attempts > 0 ? `${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left` : "Secure admin area"}</span>
              <Link to="/" className="inline-flex items-center gap-1 font-semibold text-berry hover:text-plum">
                <ArrowLeft className="size-3.5" /> Back to store
              </Link>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-mauve/80">
            Only the store administrator can sign in. After 3 wrong attempts, login is locked for 5 minutes.
          </p>
        </div>
      </main>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { api } from "../lib/api";
import { useCatalogVersion } from "../lib/catalog-store";
import { defaultContact, resolveContact } from "../lib/contact";
import type { ContactInfo } from "../types";
import { Logo } from "./Logo";
import { Doodle } from "./Doodles";

const supportLinks = [
  { label: "Terms & Conditions", href: "/" },
  { label: "Privacy Policy", href: "/" },
  { label: "Shipping policy", href: "/contact#shipping-policy" },
  { label: "Returns & exchanges", href: "/contact#returns-policy" },
];

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

function LinkList({ links }: { links: FooterLink[] }) {
  return (
    <ul className="mt-4 space-y-3 text-base">
      {links.map((link) => (
        <li key={link.label}>
          {link.external ? (
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="inline-block leading-snug text-plum underline-offset-4 transition hover:text-berry hover:underline"
            >
              {link.label}
            </a>
          ) : (
            <Link
              to={link.href}
              className="inline-block leading-snug text-plum underline-offset-4 transition hover:text-berry hover:underline"
            >
              {link.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Footer() {
  const [contact, setContact] = useState<ContactInfo>(defaultContact);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const catalogVersion = useCatalogVersion();

  useEffect(() => {
    api<ContactInfo>("/api/contact")
      .then((info) => setContact(resolveContact(info)))
      .catch(() => setContact(defaultContact));
  }, [catalogVersion]);

  const careLinks: FooterLink[] = [
    { label: "About Us", href: "/" },
    { label: "Shop by Age", href: "/#shop-by-age" },
    ...(contact.instagram.trim()
      ? [{ label: "Instagram", href: contact.instagram, external: true }]
      : []),
    ...(contact.facebook.trim()
      ? [{ label: "Facebook", href: contact.facebook, external: true }]
      : []),
    ...(contact.googleReviewUrl.trim()
      ? [{ label: "Write a Google review", href: contact.googleReviewUrl, external: true }]
      : []),
  ];

  async function subscribe(event: React.FormEvent) {
    event.preventDefault();
    const normalized = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      return;
    }
    setStatus("sending");
    setMessage("");
    try {
      const result = await api<{
        ok: boolean;
        alreadySubscribed?: boolean;
        welcomeEmailSent?: boolean;
      }>("/api/newsletter", {
        method: "POST",
        body: JSON.stringify({ email: normalized }),
      });
      setStatus("done");
      setMessage(
        result.alreadySubscribed
          ? "You're already on the list. Thank you!"
          : result.welcomeEmailSent
            ? "You're on the list — check your inbox for a welcome note."
            : "You're on the list. Thank you!",
      );
      setEmail("");
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error && error.message
          ? error.message
          : "Could not subscribe right now. Please try again.",
      );
    }
  }

  return (
    <footer className="mt-16">
      {/* Brand promise band */}
      <div className="bg-[linear-gradient(120deg,#ffe1ec,#fff3d6_45%,#e7f6ff_78%,#f1e6ff)] text-black">
        <div className="container-x relative flex flex-col items-center gap-1.5 overflow-hidden py-9 text-center">
          <Doodle name="star" color="#f6b73c" className="doodle-float left-4 top-3 size-5 sm:size-6" />
          <Doodle name="heart" color="#ff7aa2" className="right-5 top-4 size-5 sm:size-6" />
          <Doodle name="sparkle" color="#b388ff" className="bottom-3 left-[30%] size-4 sm:size-5" />
          <p className="relative font-display text-[clamp(22px,3.4vw,34px)] font-semibold leading-tight tracking-tight">
            Babycon Promise
          </p>
          <p className="relative text-[11px] font-semibold uppercase tracking-[0.26em] text-black/60 sm:text-xs">
            Buy better · Buy less · Wear more
          </p>
        </div>
      </div>

      {/* Baker Miller pink body */}
      <div className="bg-baker text-plum">
        <div className="container-x grid grid-cols-1 gap-10 py-12 lg:grid-cols-[1.05fr_1.65fr] lg:gap-16 lg:py-14">
          <div>
            <Link to="/" className="inline-flex" aria-label="Babycon home">
              <Logo plaque className="h-8" />
            </Link>

            <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-plum">
              Join our mailing list
            </p>
            <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-plum">
              New arrivals, restocks and gentle offers — no noise.
            </p>

            <form className="mt-4 w-full max-w-md" onSubmit={subscribe} noValidate>
              <label htmlFor="footer-email" className="sr-only">
                Email address
              </label>
              <div className="flex flex-col gap-2.5 md:flex-row">
                <input
                  id="footer-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (status !== "idle") {
                      setStatus("idle");
                      setMessage("");
                    }
                  }}
                  placeholder="Enter your email"
                  className="h-[52px] w-full min-w-0 rounded-full border border-berry/30 bg-white px-6 text-[15px] text-plum outline-none placeholder:text-plum/55 focus:border-berry focus:bg-white focus:ring-2 focus:ring-berry/15 md:h-12 md:flex-1"
                />
                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="inline-flex h-[52px] items-center justify-center rounded-full bg-plum px-7 text-xs font-bold uppercase tracking-[0.18em] text-white transition hover:bg-berry focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baker-ink/40 disabled:cursor-not-allowed disabled:opacity-60 md:h-12"
                >
                  {status === "sending" ? "Sending…" : "Subscribe"}
                </button>
              </div>
              <p
                aria-live="polite"
                className={`mt-2 min-h-[1.25rem] text-[13px] ${
                  status === "error"
                    ? "font-semibold text-[#9e4a66]"
                    : "font-semibold text-berry"
                }`}
              >
                {message}
              </p>
            </form>

            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-plum">
              Soft muslin, gentle cotton and hospital-ready newborn essentials, made in small
              batches for every little first.
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            <div>
              <p className="font-display text-lg font-semibold tracking-tight">Support</p>
              <LinkList links={supportLinks} />
            </div>

            <div>
              <p className="font-display text-lg font-semibold tracking-tight">Care</p>
              <LinkList links={careLinks} />
            </div>

            <div>
              <p className="font-display text-lg font-semibold tracking-tight">Contact</p>
              <ul className="mt-4 space-y-3 text-base text-plum">
                <li className="flex items-start gap-2">
                  <Mail className="mt-0.5 size-4 shrink-0 text-[#0284c7]" />
                  <a
                    href={`mailto:${contact.email}`}
                    className="break-all underline-offset-4 transition hover:text-berry hover:underline"
                  >
                    {contact.email}
                  </a>
                </li>
                <li className="flex items-start gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0 text-[#16a34a]" />
                  <a
                    href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                    className="underline-offset-4 transition hover:text-berry hover:underline"
                  >
                    {contact.phone}
                  </a>
                </li>
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[#e11d48]" />
                  <span className="leading-snug">{contact.address}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Legal + payment row */}
      <div className="border-t border-line bg-[#ffeaf2] text-black">
        <div className="container-x flex flex-col items-center justify-between gap-3 pb-24 pt-5 text-xs sm:flex-row sm:pb-5">
          <p>© {new Date().getFullYear()} Babycon. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link to="/contact" className="transition hover:text-berry">
              Contact us
            </Link>
            <Link to="/contact#shipping-policy" className="transition hover:text-berry">
              Shipping policy
            </Link>
            <Link to="/contact#returns-policy" className="transition hover:text-berry">
              Returns
            </Link>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-black/70">
            <span>Visa</span>
            <span>Mastercard</span>
            <span>UPI</span>
            <span>Razorpay</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

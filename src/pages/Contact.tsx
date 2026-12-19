import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowRight,
  AtSign,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Star,
  Truck,
  Video,
} from "lucide-react";
import { api } from "../lib/api";
import type { ContactInfo, Faq, HomeData } from "../types";
import { defaultContact, resolveContact } from "../lib/contact";
import { useCatalogVersion } from "../lib/catalog-store";
import { Doodle } from "../components/Doodles";

export function Contact() {
  const [contact, setContact] = useState<ContactInfo>(defaultContact);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const catalogVersion = useCatalogVersion();
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace("#", "");
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [hash]);

  useEffect(() => {
    api<ContactInfo>("/api/contact")
      .then((info) => setContact(resolveContact(info)))
      .catch(() => setContact(defaultContact));
    api<HomeData>("/api/home")
      .then((home) => setFaqs(home.faqs ?? []))
      .catch(() => setFaqs([]));
  }, [catalogVersion]);

  const channels = [
    {
      label: "WhatsApp",
      value: "Chat with us",
      hint: "Fastest reply · 9am – 7pm",
      href: contact.whatsapp,
      icon: MessageCircle,
      external: true,
      tone: "bg-[#e7f9ee] text-[#128C4A]",
    },
    {
      label: "Call",
      value: contact.phone,
      hint: "Mon – Sat · 9am – 7pm",
      href: `tel:${contact.phone.replace(/\s+/g, "")}`,
      icon: Phone,
      external: false,
      tone: "bg-blush text-berry",
    },
    {
      label: "Email",
      value: contact.email,
      hint: "We reply within one working day",
      href: `mailto:${contact.email}`,
      icon: Mail,
      external: false,
      tone: "bg-[#fff0d9] text-plum",
    },
    {
      label: "Visit",
      value: contact.address,
      hint: "Open in Google Maps",
      href: `https://maps.google.com/?q=${encodeURIComponent(contact.address)}`,
      icon: MapPin,
      external: true,
      tone: "bg-rose text-plum",
    },
  ];

  const socials = [
    {
      label: "Instagram",
      href: contact.instagram,
      icon: AtSign,
      tone: "bg-[linear-gradient(135deg,#f9ce34,#ee2a7b_45%,#6228d7)] text-white hover:opacity-90",
    },
    {
      label: "Facebook",
      href: contact.facebook,
      icon: Share2,
      tone: "bg-[#1877F2] text-white hover:bg-[#0f5fc7]",
    },
    {
      label: "YouTube",
      href: contact.youtube,
      icon: Video,
      tone: "bg-[#FF0000] text-white hover:bg-[#d90000]",
    },
  ].filter((item) => item.href.trim().length > 0);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = encodeURIComponent(`Website enquiry from ${name.trim() || "a customer"}`);
    const body = encodeURIComponent(
      `${message.trim()}\n\n—\n${name.trim() || "Customer"}\n${email.trim()}`,
    );
    window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`;
    setSent(true);
  }

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-[linear-gradient(180deg,#f8c8dc,#ffffff)]">
        <Doodle name="heart" className="doodle-float right-6 top-8 size-8 opacity-80 sm:right-16 sm:size-12" />
        <Doodle name="star" className="right-24 top-24 hidden size-6 sm:block" />
        <div className="container-x py-10 sm:py-14">
          <nav className="flex items-center gap-1.5 text-[11px] text-mauve">
            <Link to="/" className="transition hover:text-berry">
              Home
            </Link>
            <span>/</span>
            <span className="text-navy/70">Contact us</span>
          </nav>
          <span className="section-kicker mt-4">
            <Sparkles className="size-3.5" /> Contact us
          </span>
          <h1 className="mt-3 max-w-2xl text-[34px] leading-tight text-navy sm:text-[46px]">
            We&apos;d love to hear from you.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-mauve sm:text-base">
            Questions about fit, fabrics, an order or a newborn kit? Our small team in Erode is here to
            help you find the softest thing for your little one.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={contact.whatsapp}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
            >
              <MessageCircle className="size-4" /> Chat on WhatsApp
            </a>
            <a href={`tel:${contact.phone.replace(/\s+/g, "")}`} className="btn btn-outline">
              <Phone className="size-4" /> {contact.phone}
            </a>
          </div>
        </div>
      </section>

      <div className="container-x py-10 sm:py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="min-w-0">
            <div className="grid gap-3 sm:grid-cols-2">
              {channels.map(({ label, value, hint, href, icon: Icon, external, tone }) => (
                <a
                  key={label}
                  href={href}
                  {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="group flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-berry/40 hover:shadow-md"
                >
                  <span className={`flex size-11 items-center justify-center rounded-full ${tone}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-cerulean">
                      {label}
                    </span>
                    <span className="mt-1 block break-words font-display text-[16px] font-semibold leading-snug text-navy">
                      {value}
                    </span>
                    <span className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-mauve group-hover:text-berry">
                      {hint} <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </span>
                </a>
              ))}
            </div>

            <div className="mt-4 rounded-2xl border border-line bg-sand p-5">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-navy">
                <Clock className="size-4 text-cerulean" /> Store hours
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-navy/75">
                Monday – Saturday · 9:00am – 7:00pm IST
                <br />
                Sunday · Closed (WhatsApp messages are answered the next working day)
              </p>
            </div>

            {contact.googleReviewUrl.trim() ? (
              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#fbe3b5] bg-[linear-gradient(120deg,#fff8e8,#fff1f6)] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-display text-[17px] font-semibold leading-snug text-navy">
                    <Star className="size-4 shrink-0 fill-[#f6b73c] text-[#f6b73c]" /> Loved shopping with us?
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-mauve">
                    Your Google review helps other parents find soft, safe essentials for their little ones.
                  </p>
                </div>
                <a
                  href={contact.googleReviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary shrink-0"
                >
                  <Star className="size-4" /> Leave a Google review
                </a>
              </div>
            ) : null}

            {socials.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-mauve">
                  Follow along
                </span>
                {socials.map(({ label, href, icon: Icon, tone }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold shadow-sm transition hover:-translate-y-0.5 ${tone}`}
                  >
                    <Icon className="size-4" /> {label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          <div className="rounded-[2rem] border border-line bg-white p-5 shadow-[0_26px_70px_-58px_rgba(81,64,71,0.35)] sm:p-7">
            <h2 className="text-[22px] text-navy sm:text-[26px]">Send a message</h2>
            <p className="mt-1.5 text-sm text-mauve">
              Fill in the details and we&apos;ll open your email app with everything ready to send.
            </p>
            <form onSubmit={submit} className="mt-5 space-y-3">
              <label className="block text-xs font-semibold text-navy/70">
                Your name
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Aarthi"
                  className="field mt-1.5"
                />
              </label>
              <label className="block text-xs font-semibold text-navy/70">
                Email address
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="field mt-1.5"
                />
              </label>
              <label className="block text-xs font-semibold text-navy/70">
                Message
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Tell us what you need help with…"
                  className="field mt-1.5 resize-y"
                />
              </label>
              <button type="submit" className="btn btn-primary w-full">
                <Send className="size-4" /> Send message
              </button>
            </form>
            {sent ? (
              <p className="mt-3 rounded-xl bg-blush px-4 py-3 text-xs font-semibold text-cerulean">
                Your email app should open now. If it doesn&apos;t, write to {contact.email}.
              </p>
            ) : null}
            <p className="mt-4 border-t border-line pt-4 text-[11px] leading-relaxed text-mauve">
              Prefer a quick chat? WhatsApp us on{" "}
              <a href={contact.whatsapp} target="_blank" rel="noreferrer" className="font-semibold text-berry underline">
                {contact.phone}
              </a>
              .
            </p>
          </div>
        </div>
      </div>

      <section id="shipping-returns" className="scroll-mt-4 border-t border-line bg-white py-12 sm:py-16">
        <div className="container-x">
          <span className="section-kicker">
            <Truck className="size-3.5" /> Good to know
          </span>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[26px] text-navy sm:text-[30px]">Shipping &amp; returns</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-mauve">
                Everything you need to know before and after your order. Still unsure? Message us
                and our team will help.
              </p>
            </div>
            <a href={contact.whatsapp} target="_blank" rel="noreferrer" className="btn btn-outline">
              <MessageCircle className="size-4" /> Ask a question
            </a>
          </div>

          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            <article id="shipping-policy" className="scroll-mt-4 rounded-[1.5rem] border border-line bg-blush/45 p-5 sm:p-6">
              <span className="flex size-11 items-center justify-center rounded-full bg-white text-berry shadow-sm">
                <Truck className="size-5" />
              </span>
              <h3 className="mt-4 text-[20px] text-navy">Shipping policy</h3>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-navy/75">
                {contact.shippingPolicy}
              </p>
            </article>

            <article id="returns-policy" className="scroll-mt-4 rounded-[1.5rem] border border-line bg-sand p-5 sm:p-6">
              <span className="flex size-11 items-center justify-center rounded-full bg-white text-berry shadow-sm">
                <RotateCcw className="size-5" />
              </span>
              <h3 className="mt-4 text-[20px] text-navy">Returns &amp; exchanges</h3>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-navy/75">
                {contact.returnsPolicy}
              </p>
            </article>
          </div>
        </div>
      </section>

      {faqs.length > 0 ? (
        <section className="border-t border-line bg-sand py-12 sm:py-16">
          <div className="container-x grid grid-cols-1 gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <span className="section-kicker">
                <Sparkles className="size-3.5" /> Good to know
              </span>
              <h2 className="mt-3 text-[26px] text-navy sm:text-[30px]">Questions, answered.</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-mauve">
                Fabric, fit, delivery and returns — the little things, made simple. Still unsure? Message
                us and we&apos;ll help.
              </p>
            </div>
            <div className="divide-y divide-line rounded-2xl border border-line bg-white px-5 shadow-[0_24px_60px_-52px_rgba(81,64,71,0.35)]">
              {faqs.slice(0, 6).map((faq) => (
                <details key={faq.id} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-navy">
                    {faq.question}
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blush text-sm text-berry transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-[13px] leading-relaxed text-mauve">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

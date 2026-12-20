import { useEffect, useState } from "react";
import { ArrowUp, MessageSquareHeart } from "lucide-react";
import { api } from "../lib/api";
import { defaultContact } from "../lib/contact";
import { useCatalogVersion } from "../lib/catalog-store";
import type { ContactInfo } from "../types";
import { FeedbackModal } from "./FeedbackModal";

export function FloatingActions() {
  const [showTop, setShowTop] = useState(false);
  const [whatsapp, setWhatsapp] = useState(defaultContact.whatsapp);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const catalogVersion = useCatalogVersion();

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 300);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    api<ContactInfo>("/api/contact")
      .then((info) => {
        const url = info?.whatsapp;
        setWhatsapp(typeof url === "string" && url.trim() ? url : defaultContact.whatsapp);
      })
      .catch(() => setWhatsapp(defaultContact.whatsapp));
  }, [catalogVersion]);

  return (
    <div className="fixed bottom-4 right-3 z-50 flex flex-col items-center gap-2 sm:bottom-8 sm:right-6 sm:gap-3">
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="flex size-10 items-center justify-center rounded-full border border-line bg-white text-plum shadow-lg transition hover:-translate-y-0.5 hover:bg-blush sm:size-11"
        >
          <ArrowUp className="size-5" />
        </button>
      )}

      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        aria-label="Give feedback"
        className="group relative flex size-11 items-center justify-center rounded-full bg-berry text-white shadow-xl transition hover:-translate-y-0.5 hover:bg-plum sm:size-12"
      >
        <MessageSquareHeart className="size-[18px] sm:size-5" />
        <span className="pointer-events-none absolute right-14 hidden whitespace-nowrap rounded-full bg-plum px-3 py-1.5 text-[11px] font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 sm:block">
          Give feedback
        </span>
      </button>

      <a
        href={whatsapp}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat with us on WhatsApp"
        className="group relative flex size-11 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl transition hover:-translate-y-0.5 hover:bg-[#20bd5a] sm:size-12"
      >
        <svg viewBox="0 0 24 24" className="size-5 sm:size-6" fill="currentColor" aria-hidden="true">
          <path d="M12.04 2C6.5 2 2 6.49 2 12.02c0 1.77.47 3.5 1.35 5.02L2 22l5.1-1.34a9.94 9.94 0 0 0 4.94 1.27h.01c5.54 0 10.04-4.49 10.04-10.02C22.09 6.49 17.59 2 12.04 2Zm0 18.03a8.3 8.3 0 0 1-4.23-1.16l-.3-.18-3.02.79.81-2.94-.2-.3a8.28 8.28 0 0 1-1.28-4.42c0-4.58 3.73-8.3 8.31-8.3 2.22 0 4.31.87 5.88 2.44a8.25 8.25 0 0 1 2.43 5.87c0 4.58-3.73 8.3-8.3 8.3Zm4.56-6.22c-.25-.13-1.48-.73-1.71-.81-.23-.09-.4-.13-.56.13-.17.25-.65.81-.79.98-.15.17-.29.19-.54.06-.25-.13-1.05-.39-2.01-1.24-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.44.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.43 1.03 2.6c.13.17 1.78 2.72 4.32 3.81.6.26 1.07.42 1.44.54.6.19 1.15.17 1.58.1.48-.07 1.48-.61 1.69-1.19.21-.58.21-1.08.15-1.19-.06-.11-.23-.17-.48-.3Z" />
        </svg>
        <span className="pointer-events-none absolute right-14 hidden whitespace-nowrap rounded-full bg-plum px-3 py-1.5 text-[11px] font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 sm:block">
          Chat on WhatsApp
        </span>
      </a>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} source="site" />
    </div>
  );
}

import { useEffect, useState } from "react";
import { CheckCircle2, Star, X } from "lucide-react";
import {
  GOOGLE_REVIEW_URL,
  notifyFeedbackUpdated,
  submitFeedback,
  type FeedbackEntry,
} from "../lib/feedback";

type FeedbackModalProps = {
  open: boolean;
  onClose: () => void;
  source?: "site" | "order";
  defaultName?: string;
  defaultEmail?: string;
  orderNumber?: string;
  reviewUrl?: string;
};

export function FeedbackModal({
  open,
  onClose,
  source = "site",
  defaultName = "",
  defaultEmail = "",
  orderNumber = "",
  reviewUrl = GOOGLE_REVIEW_URL,
}: FeedbackModalProps) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<FeedbackEntry | null>(null);
  const [googleOpened, setGoogleOpened] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setEmail(defaultEmail);
    setRating(0);
    setHoverRating(0);
    setMessage("");
    setStatus("idle");
    setError("");
    setSaved(null);
    setGoogleOpened(false);
  }, [open, defaultName, defaultEmail]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && status !== "sending") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, status, onClose]);

  if (!open) return null;

  const isOrder = source === "order";
  const activeStars = hoverRating || rating;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (rating < 1) {
      setError("Please tap a star rating first.");
      return;
    }
    if (message.trim().length < 3) {
      setError("Please write a short note about your experience.");
      return;
    }
    setError("");
    setStatus("sending");

    // Open the Google review page while we still have the user's click gesture;
    // Google does not let websites post reviews on a customer's behalf.
    const target = reviewUrl.trim() || GOOGLE_REVIEW_URL;
    let popup: Window | null = null;
    try {
      popup = window.open(target, "_blank");
      if (popup) {
        try {
          popup.opener = null;
        } catch {
          /* opener may be inaccessible on cross-origin windows */
        }
      }
    } catch {
      popup = null;
    }
    setGoogleOpened(popup !== null);

    try {
      const entry = await submitFeedback({
        name: name.trim(),
        email: email.trim(),
        rating,
        message: message.trim(),
        orderNumber: orderNumber || undefined,
        source,
      });
      setSaved(entry);
      setStatus("done");
      notifyFeedbackUpdated();
    } catch (cause) {
      // The review was not saved, so don't leave a stray Google tab open.
      try {
        popup?.close();
      } catch {
        /* ignore */
      }
      setGoogleOpened(false);
      setStatus("idle");
      setError(cause instanceof Error ? cause.message : "Could not submit your feedback. Please try again.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-plum/45 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && status !== "sending") onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-white p-5 shadow-[0_30px_70px_-30px_rgba(81,64,71,0.6)] sm:p-7">
        {status === "done" && saved ? (
          <div className="text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-cerulean/10">
              <CheckCircle2 className="size-8 text-cerulean" />
            </span>
            <h2 id="feedback-modal-title" className="mt-3 font-display text-[24px] leading-tight text-plum">
              Thank you, {saved.name.split(" ")[0]}!
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-mauve">
              Your {saved.rating}-star feedback is saved and will appear on the Babycon website once our
              team approves it.
            </p>
            <div className="mt-4 rounded-2xl bg-blush/60 p-4 text-left">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`size-4 ${star <= saved.rating ? "fill-gold text-gold" : "text-line"}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-navy/75">“{saved.message}”</p>
            </div>
            <p className="mt-4 text-[12px] leading-relaxed text-mauve">
              {googleOpened
                ? "A Google review page opened in a new tab — sign in and paste your note to share it there too."
                : "Google doesn't allow websites to post reviews automatically. Tap below to share the same note on our Google page."}
            </p>
            <div className="mt-4 grid gap-2">
              <a
                href={reviewUrl.trim() || GOOGLE_REVIEW_URL}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary w-full"
              >
                <Star className="size-4" /> Post on Google
              </a>
              <button type="button" onClick={onClose} className="btn btn-outline w-full">
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-berry">
                  {isOrder ? `Order ${orderNumber || "confirmed"}` : "Babycon feedback"}
                </p>
                <h2 id="feedback-modal-title" className="mt-1.5 font-display text-[24px] leading-tight text-plum">
                  {isOrder ? "How did we do?" : "Share your feedback"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close feedback"
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line text-mauve transition hover:bg-blush hover:text-berry"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-mauve">
              {isOrder
                ? "Your payment was successful. Tell us about the fabrics, fit and delivery — your note is reviewed by our team for the website, and you can share it on Google too."
                : "Loved something, or have an idea for us? Your note is reviewed by our team for the website, and you can share it on Google too."}
            </p>

            <form className="mt-4 grid gap-3" onSubmit={handleSubmit}>
              <div>
                <p className="text-[11px] font-semibold text-navy/70">Your rating *</p>
                <div className="mt-1.5 flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      aria-label={`${star} star${star === 1 ? "" : "s"}`}
                      aria-pressed={rating === star}
                      className="rounded-md p-0.5 transition hover:scale-110"
                    >
                      <Star
                        className={`size-7 ${
                          star <= activeStars ? "fill-gold text-gold" : "text-line"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label>
                <span className="text-[11px] font-semibold text-navy/70">Your name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ananya R."
                  maxLength={80}
                  className="field mt-1"
                />
              </label>

              <label>
                <span className="text-[11px] font-semibold text-navy/70">Email (not shown publicly)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  maxLength={160}
                  className="field mt-1"
                />
              </label>

              <label>
                <span className="text-[11px] font-semibold text-navy/70">Your feedback *</span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Soft fabric, quick delivery, lovely packaging…"
                  rows={4}
                  maxLength={1200}
                  required
                  className="field mt-1 min-h-[96px] resize-y py-2"
                />
              </label>

              {error ? (
                <p className="rounded-lg bg-berry/10 px-3 py-2 text-[11px] font-medium text-berry">{error}</p>
              ) : null}

              <button
                type="submit"
                disabled={status === "sending"}
                className="btn btn-primary mt-1 w-full disabled:opacity-60"
              >
                {status === "sending" ? "Saving your feedback…" : "Submit feedback"}
              </button>
              <p className="text-center text-[10px] leading-relaxed text-mauve">
                Submitting sends your review for approval on babycon.in and opens our Google review page so you can add it there as well.
              </p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Globe,
  MessageSquareHeart,
  Package,
  RefreshCw,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  deleteAdminFeedback,
  fetchAdminFeedback,
  setFeedbackStatus,
  type AdminFeedbackEntry,
  type FeedbackStatus,
} from "../../lib/feedback";
import type { CatalogData, TrashKind } from "../../lib/catalog-store";
import type { Testimonial } from "../../types";
import { Panel, formatDate } from "./shared";

type Filter = "all" | FeedbackStatus;

const statusMeta: Record<FeedbackStatus, { label: string; tone: string }> = {
  pending: { label: "Pending", tone: "bg-[#fff3da] text-[#a86b00]" },
  approved: { label: "Approved", tone: "bg-[#e2f6ef] text-[#0b6b58]" },
  rejected: { label: "Hidden", tone: "bg-[#ffe7e9] text-[#c2344b]" },
};

type SiteReview =
  | {
      kind: "testimonial";
      key: string;
      id: string;
      name: string;
      rating: number;
      message: string;
      location?: string | null;
      hidden: boolean;
      testimonial: Testimonial;
    }
  | {
      kind: "product";
      key: string;
      id: string;
      productId: string;
      productName: string;
      name: string;
      rating: number;
      title?: string | null;
      message: string;
      createdAt?: string;
      hidden: boolean;
    };

export function ReviewsSection({
  notify,
  catalog,
  update,
  onDelete,
}: {
  notify: (message: string) => void;
  catalog: CatalogData | null;
  update: (mutate: (draft: CatalogData) => void) => void;
  onDelete: (
    kind: TrashKind,
    label: string,
    data: unknown,
    remove: (draft: CatalogData) => void,
  ) => void;
}) {
  const [items, setItems] = useState<AdminFeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmSiteId, setConfirmSiteId] = useState<string | null>(null);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    setError("");
    try {
      const list = await fetchAdminFeedback();
      setItems(list);
      if (silent) notify("Reviews refreshed");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not load reviews.";
      setError(message);
      if (silent) notify(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reviews already added to the store catalog (home testimonials and
  // per-product reviews). They are live by default and listed here so the
  // admin can hide, show or delete every review shown on the site.
  const siteReviews = useMemo<SiteReview[]>(() => {
    if (!catalog) return [];
    const testimonials: SiteReview[] = (catalog.testimonials ?? []).map((testimonial) => ({
      kind: "testimonial",
      key: `testimonial:${testimonial.id}`,
      id: testimonial.id,
      name: testimonial.authorName,
      rating: testimonial.rating,
      message: testimonial.quote,
      location: testimonial.location,
      hidden: Boolean(testimonial.hidden),
      testimonial,
    }));
    const productReviews: SiteReview[] = (catalog.products ?? []).flatMap((product) =>
      (product.reviews ?? []).map(
        (review): SiteReview => ({
          kind: "product",
          key: `product:${product.id}:${review.id}`,
          id: review.id,
          productId: product.id,
          productName: product.name,
          name: review.authorName,
          rating: review.rating,
          title: review.title,
          message: review.body,
          createdAt: review.createdAt,
          hidden: Boolean(review.hidden),
        }),
      ),
    );
    return [...testimonials, ...productReviews];
  }, [catalog]);

  const counts = useMemo(() => {
    const base = { all: items.length, pending: 0, approved: 0, rejected: 0 };
    for (const item of items) base[item.status] += 1;
    return base;
  }, [items]);

  const siteCounts = useMemo(
    () => ({
      all: siteReviews.length,
      live: siteReviews.filter((review) => !review.hidden).length,
      hidden: siteReviews.filter((review) => review.hidden).length,
    }),
    [siteReviews],
  );

  const visible = useMemo(
    () => (filter === "all" ? items : items.filter((item) => item.status === filter)),
    [items, filter],
  );

  async function changeStatus(entry: AdminFeedbackEntry, status: FeedbackStatus) {
    setBusyId(entry.id);
    try {
      const updated = await setFeedbackStatus(entry.id, status);
      setItems((current) => current.map((item) => (item.id === entry.id ? updated : item)));
      notify(
        status === "approved"
          ? `Review from ${entry.name} is now live on the website`
          : status === "rejected"
            ? `Review from ${entry.name} is hidden from the website`
            : `Review from ${entry.name} moved back to pending`,
      );
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not update the review.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveAllPending() {
    const pending = items.filter((item) => item.status === "pending");
    if (!pending.length) return;
    setBulkBusy(true);
    let approved = 0;
    let failed = 0;
    for (const entry of pending) {
      try {
        const updated = await setFeedbackStatus(entry.id, "approved");
        approved += 1;
        setItems((current) => current.map((item) => (item.id === entry.id ? updated : item)));
      } catch {
        failed += 1;
      }
    }
    setBulkBusy(false);
    notify(
      failed
        ? `Approved ${approved} review${approved === 1 ? "" : "s"} — ${failed} failed`
        : `Approved ${approved} review${approved === 1 ? "" : "s"}`,
    );
  }

  async function remove(entry: AdminFeedbackEntry) {
    if (confirmId !== entry.id) {
      setConfirmId(entry.id);
      return;
    }
    setBusyId(entry.id);
    try {
      await deleteAdminFeedback(entry.id);
      setItems((current) => current.filter((item) => item.id !== entry.id));
      setConfirmId(null);
      notify(`Review from ${entry.name} deleted`);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not delete the review.");
    } finally {
      setBusyId(null);
    }
  }

  function toggleSiteReview(review: SiteReview) {
    if (!catalog) return;
    if (review.kind === "testimonial") {
      update((draft) => {
        draft.testimonials = (draft.testimonials ?? []).map((item) =>
          item.id === review.id ? { ...item, hidden: !review.hidden } : item,
        );
      });
      notify(
        review.hidden
          ? `Review from ${review.name} is live on the website again`
          : `Review from ${review.name} hidden from the website`,
      );
      return;
    }
    update((draft) => {
      draft.products = draft.products.map((product) =>
        product.id === review.productId
          ? {
              ...product,
              reviews: product.reviews.map((item) =>
                item.id === review.id ? { ...item, hidden: !review.hidden } : item,
              ),
            }
          : product,
      );
    });
    notify(
      review.hidden
        ? `Review from ${review.name} is live on the website again`
        : `Review from ${review.name} hidden from the website`,
    );
  }

  function deleteSiteReview(review: SiteReview) {
    if (confirmSiteId !== review.key) {
      setConfirmSiteId(review.key);
      return;
    }
    setConfirmSiteId(null);
    if (review.kind === "testimonial") {
      // Goes to Recently deleted (48-hour trash) like other admin deletes.
      onDelete("testimonial", `Review by ${review.name}`, review.testimonial, (draft) => {
        draft.testimonials = (draft.testimonials ?? []).filter((item) => item.id !== review.id);
      });
      return;
    }
    update((draft) => {
      draft.products = draft.products.map((product) =>
        product.id === review.productId
          ? { ...product, reviews: product.reviews.filter((item) => item.id !== review.id) }
          : product,
      );
    });
    notify(`Review from ${review.name} deleted from ${review.productName}`);
  }

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Hidden" },
  ];

  const totalReviews = counts.all + siteCounts.all;
  const liveReviews = counts.approved + siteCounts.live;
  const hiddenReviews = counts.rejected + siteCounts.hidden;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total reviews", value: totalReviews, icon: MessageSquareHeart, tone: "bg-[#efe8ff] text-[#6449a4]" },
          { label: "Pending approval", value: counts.pending, icon: Clock, tone: "bg-[#fff3da] text-[#a86b00]" },
          { label: "Live on website", value: liveReviews, icon: CheckCircle2, tone: "bg-[#e2f6ef] text-[#0b6b58]" },
          { label: "Hidden", value: hiddenReviews, icon: XCircle, tone: "bg-[#ffe7e9] text-[#c2344b]" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-white p-4">
            <span className={`flex size-9 items-center justify-center rounded-full ${stat.tone}`}>
              <stat.icon className="size-4" />
            </span>
            <p className="mt-3 font-display text-xl font-bold text-plum">{stat.value}</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-mauve">{stat.label}</p>
          </div>
        ))}
      </div>

      <Panel
        title="Customer reviews"
        subtitle="Every review submitted on the website or after an order lands here first. Only approved reviews are shown on the storefront."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {counts.pending > 0 ? (
              <button
                type="button"
                onClick={() => void approveAllPending()}
                disabled={bulkBusy}
                className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-60"
              >
                <CheckCircle2 className="size-3.5" />
                {bulkBusy ? "Approving…" : `Approve all pending (${counts.pending})`}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void load(true)}
              className="btn btn-outline h-9 px-4 text-[11px]"
            >
              <RefreshCw className="size-3.5" /> Refresh
            </button>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          {filters.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? "border-berry bg-berry text-white"
                    : "border-line bg-white text-mauve hover:bg-blush"
                }`}
              >
                {tab.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${active ? "bg-white/25 text-white" : "bg-sand text-mauve"}`}>
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        {error ? (
          <p className="mb-4 rounded-xl bg-berry/10 px-4 py-3 text-xs font-medium text-berry">{error}</p>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <span className="size-6 animate-spin rounded-full border-2 border-blush border-t-berry" />
          </div>
        ) : !visible.length ? (
          <div className="rounded-2xl border border-dashed border-line bg-sand/60 p-8 text-center">
            <MessageSquareHeart className="mx-auto size-8 text-mauve" />
            <p className="mt-3 text-sm font-semibold text-navy">
              {filter === "all" ? "No customer reviews yet" : `No ${filter} reviews`}
            </p>
            <p className="mt-1 text-xs text-mauve">
              Reviews submitted from the website or order tracking appear here for approval.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((entry) => {
              const busy = busyId === entry.id;
              const meta = statusMeta[entry.status];
              return (
                <article key={entry.id} className="rounded-2xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-plum">{entry.name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${meta.tone}`}>
                          {meta.label}
                        </span>
                        {entry.source === "order" ? (
                          <span className="rounded-full bg-blush px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-berry">
                            Verified buyer{entry.orderNumber ? ` · ${entry.orderNumber}` : ""}
                          </span>
                        ) : (
                          <span className="rounded-full bg-sand px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-mauve">
                            Website feedback
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-mauve">
                        <span className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`size-3.5 ${star <= entry.rating ? "fill-gold text-gold" : "text-line"}`}
                            />
                          ))}
                        </span>
                        <span>·</span>
                        <span>{formatDate(entry.createdAt)}</span>
                        {entry.email ? (
                          <>
                            <span>·</span>
                            <span className="break-all">{entry.email}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {entry.status !== "approved" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void changeStatus(entry, "approved")}
                          className="btn btn-primary h-8 px-3 text-[10px] disabled:opacity-60"
                        >
                          <CheckCircle2 className="size-3.5" /> Approve
                        </button>
                      ) : null}
                      {entry.status !== "rejected" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void changeStatus(entry, "rejected")}
                          className="btn btn-outline h-8 px-3 text-[10px] disabled:opacity-60"
                        >
                          <XCircle className="size-3.5" /> Hide
                        </button>
                      ) : null}
                      {entry.status !== "pending" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void changeStatus(entry, "pending")}
                          className="btn btn-outline h-8 px-3 text-[10px] disabled:opacity-60"
                        >
                          <Clock className="size-3.5" /> Pending
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void remove(entry)}
                        className={`btn h-8 px-3 text-[10px] disabled:opacity-60 ${
                          confirmId === entry.id
                            ? "border border-berry bg-berry text-white"
                            : "btn-outline"
                        }`}
                      >
                        <Trash2 className="size-3.5" />
                        {confirmId === entry.id ? "Confirm delete" : "Delete"}
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl bg-sand/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-navy/80">
                    “{entry.message}”
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel
        title="Already added on the site"
        subtitle="Reviews already in the store catalog — home page testimonials and product reviews. They are live by default; hide or delete them here and the storefront updates."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-berry">
            <Globe className="size-3.5" /> {siteCounts.live} live · {siteCounts.hidden} hidden
          </span>
        }
      >
        {!catalog ? (
          <div className="flex items-center justify-center py-10">
            <span className="size-6 animate-spin rounded-full border-2 border-blush border-t-berry" />
          </div>
        ) : !siteReviews.length ? (
          <div className="rounded-2xl border border-dashed border-line bg-sand/60 p-8 text-center">
            <MessageSquareHeart className="mx-auto size-8 text-mauve" />
            <p className="mt-3 text-sm font-semibold text-navy">No catalog reviews yet</p>
            <p className="mt-1 text-xs text-mauve">
              Home testimonials and product reviews added to the catalog appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {siteReviews.map((review) => (
              <article key={review.key} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-plum">{review.name}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
                          review.hidden ? "bg-[#ffe7e9] text-[#c2344b]" : "bg-[#e2f6ef] text-[#0b6b58]"
                        }`}
                      >
                        {review.hidden ? "Hidden" : "Live"}
                      </span>
                      {review.kind === "testimonial" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-berry">
                          <Globe className="size-3" /> Home testimonial
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-mauve">
                          <Package className="size-3" /> {review.productName}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-mauve">
                      <span className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`size-3.5 ${star <= review.rating ? "fill-gold text-gold" : "text-line"}`}
                          />
                        ))}
                      </span>
                      {review.kind === "testimonial" && review.location ? (
                        <>
                          <span>·</span>
                          <span>{review.location}</span>
                        </>
                      ) : null}
                      {review.kind === "product" && review.createdAt ? (
                        <>
                          <span>·</span>
                          <span>{formatDate(review.createdAt)}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSiteReview(review)}
                      className={`btn h-8 px-3 text-[10px] ${review.hidden ? "btn-primary" : "btn-outline"}`}
                    >
                      {review.hidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                      {review.hidden ? "Show on site" : "Hide from site"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSiteReview(review)}
                      className={`btn h-8 px-3 text-[10px] ${
                        confirmSiteId === review.key ? "border border-berry bg-berry text-white" : "btn-outline"
                      }`}
                    >
                      <Trash2 className="size-3.5" />
                      {confirmSiteId === review.key ? "Confirm delete" : "Delete"}
                    </button>
                  </div>
                </div>
                {review.kind === "product" && review.title ? (
                  <p className="mt-3 text-sm font-bold text-navy">{review.title}</p>
                ) : null}
                <p className="mt-3 rounded-xl bg-sand/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-navy/80">
                  “{review.message}”
                </p>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

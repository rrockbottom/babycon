import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  MessageSquareHeart,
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
import { Panel, formatDate } from "./shared";

type Filter = "all" | FeedbackStatus;

const statusMeta: Record<FeedbackStatus, { label: string; tone: string }> = {
  pending: { label: "Pending", tone: "bg-[#fff3da] text-[#a86b00]" },
  approved: { label: "Approved", tone: "bg-[#e2f6ef] text-[#0b6b58]" },
  rejected: { label: "Hidden", tone: "bg-[#ffe7e9] text-[#c2344b]" },
};

export function ReviewsSection({ notify }: { notify: (message: string) => void }) {
  const [items, setItems] = useState<AdminFeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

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

  const counts = useMemo(() => {
    const base = { all: items.length, pending: 0, approved: 0, rejected: 0 };
    for (const item of items) base[item.status] += 1;
    return base;
  }, [items]);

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

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Hidden" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total reviews", value: counts.all, icon: MessageSquareHeart, tone: "bg-[#efe8ff] text-[#6449a4]" },
          { label: "Pending approval", value: counts.pending, icon: Clock, tone: "bg-[#fff3da] text-[#a86b00]" },
          { label: "Live on website", value: counts.approved, icon: CheckCircle2, tone: "bg-[#e2f6ef] text-[#0b6b58]" },
          { label: "Hidden", value: counts.rejected, icon: XCircle, tone: "bg-[#ffe7e9] text-[#c2344b]" },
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
              {filter === "all" ? "No reviews yet" : `No ${filter} reviews`}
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
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AtSign,
  Check,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquareHeart,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AdminGate } from "./admin/AdminGate";
import { AgesSection, OverviewSection, SentencesSection } from "./admin/BasicsSections";
import {
  BannersSection,
  CategoriesSection,
  CollectionsSection,
  ContactSection,
  InstagramSection,
} from "./admin/DesignSections";
import { ProductsSection } from "./admin/ProductsSection";
import { OrdersSection } from "./admin/OrdersSection";
import { ReviewsSection } from "./admin/ReviewsSection";
import { TrashSection } from "./admin/TrashSection";
import { readOrders, writeOrders } from "./admin/shared";
import { adminAuthHeaders, adminSessionValid, clearAdminToken } from "../lib/admin-session";
import { fetchServerOrders, mergeServerOrders, saveServerOrder } from "../lib/orders-server";
import {
  decrementVariantStock,
  incrementVariantStock,
  variantStockTotal,
} from "../lib/variants";
import { assetUrl } from "../lib/assets";
import {
  TRASH_TTL_MS,
  loadCatalogWithSource,
  newTrashItem,
  removeMedia,
  saveCatalog,
  uploadMedia,
  type CatalogData,
  type CatalogProduct,
  type TrashKind,
} from "../lib/catalog-store";
import type { Banner, Category, Order } from "../types";
import { Doodle } from "../components/Doodles";
import { Logo } from "../components/Logo";

type Section =
  | "overview"
  | "sentences"
  | "ages"
  | "banners"
  | "products"
  | "categories"
  | "collections"
  | "instagram"
  | "orders"
  | "reviews"
  | "contact"
  | "profile"
  | "trash";

const sections: { key: Section; label: string; icon: typeof LayoutDashboard; hint: string }[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard, hint: "Store health at a glance" },
  { key: "sentences", label: "Moving sentences", icon: Megaphone, hint: "Top marquee text" },
  { key: "ages", label: "Shop by age", icon: Sparkles, hint: "Age circles" },
  { key: "banners", label: "Banner frames", icon: ImageIcon, hint: "Moving hero banners" },
  { key: "products", label: "Products", icon: Package, hint: "Catalog & badges" },
  { key: "categories", label: "Categories", icon: FolderTree, hint: "Explore tiles" },
  { key: "collections", label: "Collections", icon: Sparkles, hint: "Product collections" },
  { key: "instagram", label: "Instagram feed", icon: AtSign, hint: "Video embeds" },
  { key: "orders", label: "Orders & payments", icon: ShoppingBag, hint: "Receipts & status" },
  { key: "reviews", label: "Reviews", icon: MessageSquareHeart, hint: "Approve site feedback" },
  { key: "contact", label: "Contact us", icon: Mail, hint: "Store contact details" },
  { key: "profile", label: "Profile", icon: User, hint: "Email, password & image" },
  { key: "trash", label: "Recently deleted", icon: Trash2, hint: "48-hour trash" },
];

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function Admin() {
  const [state, setState] = useState<"checking" | "locked" | "unlocked">("checking");

  useEffect(() => {
    let active = true;
    adminSessionValid().then((valid) => {
      if (active) setState(valid ? "unlocked" : "locked");
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  if (state === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sand">
        <span className="size-6 animate-spin rounded-full border-2 border-blush border-t-berry" />
      </div>
    );
  }

  if (state === "locked") {
    return <AdminGate onUnlocked={() => setState("unlocked")} />;
  }

  return (
    <AdminConsole
      user={{ name: "Babycon Admin", email: "Store administrator" }}
      onSignOut={() => setState("locked")}
    />
  );
}

function AdminConsole({
  user,
  onSignOut,
}: {
  user: { email: string; name: string };
  onSignOut: () => void;
}) {
  const [section, setSection] = useState<Section>("overview");
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [remoteReady, setRemoteReady] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: TrashKind;
    label: string;
    data: unknown;
    remove: (draft: CatalogData) => void;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCatalogWithSource({ fresh: true })
      .then(({ catalog: next, source }) => {
        if (cancelled) return;
        setCatalog(next);
        setRemoteReady(source === "remote");
        if (source === "local") {
          setToast("Live catalog unavailable. Reload before making changes.");
        }
      })
      .catch(() => {
        if (!cancelled) setToast("Live catalog unavailable. Reload before making changes.");
      });
    setOrders(readOrders());
    void fetchServerOrders()
      .then((server) => {
        if (cancelled || !server) return;
        const merged = mergeServerOrders(readOrders(), server);
        writeOrders(merged);
        setOrders(merged);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onPublish = (event: Event) => {
      const detail = (event as CustomEvent<{ ok?: boolean }>).detail;
      if (detail?.ok === false) setToast("Saved locally — cloud sync failed");
    };
    const onOrders = () => setOrders(readOrders());
    window.addEventListener("babycon:publish", onPublish);
    window.addEventListener("babycon:orders", onOrders);
    window.addEventListener("storage", onOrders);
    return () => {
      window.removeEventListener("babycon:publish", onPublish);
      window.removeEventListener("babycon:orders", onOrders);
      window.removeEventListener("storage", onOrders);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function notify(message: string) {
    setToast(message);
  }

  async function refreshOrders() {
    const server = await fetchServerOrders();
    if (!server) {
      setOrders(readOrders());
      notify("Server unavailable — showing orders saved in this browser");
      return;
    }
    const merged = mergeServerOrders(readOrders(), server);
    writeOrders(merged);
    setOrders(merged);
    notify("Orders refreshed from the server");
  }

  function commit(next: CatalogData) {
    if (!remoteReady) {
      notify("Live catalog not loaded — reload before saving.");
      return;
    }
    setCatalog(next);
    saveCatalog(next);
    setSavedAt(new Date());
  }

  function update(mutate: (draft: CatalogData) => void) {
    if (!catalog) return;
    const draft = clone(catalog);
    mutate(draft);
    commit(draft);
  }

  useEffect(() => {
    if (!catalog) return;
    const purge = () => {
      const now = Date.now();
      const expired = (catalog.trash ?? []).filter(
        (item) => new Date(item.deletedAt).getTime() + TRASH_TTL_MS <= now,
      );
      if (!expired.length) return;
      const next = clone(catalog);
      next.trash = (next.trash ?? []).filter(
        (item) => new Date(item.deletedAt).getTime() + TRASH_TTL_MS > now,
      );
      setCatalog(next);
      // Only push trash cleanup to the cloud after a fresh remote catalog has
      // loaded, so a stale localStorage snapshot can never overwrite the store.
      if (remoteReady) saveCatalog(next);
      notify(`${expired.length} expired item${expired.length === 1 ? "" : "s"} auto-deleted after 48 hours`);
    };
    purge();
    const timer = window.setInterval(purge, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, remoteReady]);

  function deleteEntity(
    kind: TrashKind,
    label: string,
    data: unknown,
    remove: (draft: CatalogData) => void,
  ) {
    setPendingDelete({ kind, label, data, remove });
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    const { kind, label, data, remove } = pendingDelete;
    update((draft) => {
      remove(draft);
      draft.trash = [newTrashItem(kind, label, data), ...(draft.trash ?? [])];
    });
    notify(`“${label}” moved to Recently deleted`);
    setPendingDelete(null);
  }

  function restoreTrash(id: string) {
    const item = catalog?.trash?.find((entry) => entry.id === id);
    if (!item) return;
    const value = clone(item.data);

    if (item.kind === "order") {
      const order = value as Order;
      const current = readOrders();
      if (!current.some((entry) => entry.id === order.id)) {
        const next = [order, ...current];
        writeOrders(next);
        setOrders(next);
        void saveServerOrder(order);
      }
      update((draft) => {
        draft.trash = (draft.trash ?? []).filter((entry) => entry.id !== id);
      });
      notify("Order restored");
      return;
    }

    update((draft) => {
      draft.trash = (draft.trash ?? []).filter((entry) => entry.id !== id);
      if (item.kind === "product") {
        const product = value as CatalogProduct;
        if (!draft.products.some((entry) => entry.id === product.id)) draft.products = [product, ...draft.products];
      } else if (item.kind === "category") {
        draft.categories = [...draft.categories, value as Category];
      } else if (item.kind === "banner") {
        draft.banners = [...draft.banners, value as Banner];
      } else if (item.kind === "sentence") {
        draft.movingSentences = [...(draft.movingSentences ?? []), String(value)];
      } else if (item.kind === "age") {
        draft.ageGroups = [...(draft.ageGroups ?? []), value as CatalogData["ageGroups"][number]];
        draft.ageImages = draft.ageGroups.map((entry) => entry.image);
      } else if (item.kind === "instagram") {
        draft.instagramFeed = [...(draft.instagramFeed ?? []), value as CatalogData["instagramFeed"][number]];
      } else if (item.kind === "collection") {
        draft.collections = [...draft.collections, value as CatalogData["collections"][number]];
      } else if (item.kind === "testimonial") {
        draft.testimonials = [...draft.testimonials, value as CatalogData["testimonials"][number]];
      } else if (item.kind === "faq") {
        draft.faqs = [...draft.faqs, value as CatalogData["faqs"][number]];
      }
    });
    notify("Restored from Recently deleted");
  }

  async function deleteForever(id: string) {
    const item = catalog?.trash?.find((entry) => entry.id === id);
    if (!item) return;
    if (item.kind === "media") {
      const ref = (item.data as { ref?: string } | null)?.ref;
      if (ref?.startsWith("media:")) await removeMedia(ref);
    }
    update((draft) => {
      draft.trash = (draft.trash ?? []).filter((entry) => entry.id !== id);
    });
    notify("Deleted permanently");
  }

  async function emptyTrash() {
    const items = catalog?.trash ?? [];
    const refs = items
      .filter((item) => item.kind === "media")
      .map((item) => (item.data as { ref?: string } | null)?.ref)
      .filter((ref): ref is string => Boolean(ref?.startsWith("media:")));
    await Promise.all(refs.map((ref) => removeMedia(ref)));
    update((draft) => {
      draft.trash = [];
    });
    notify("Trash emptied");
  }

  function trashOrder(order: Order) {
    update((draft) => {
      draft.trash = [newTrashItem("order", `Order ${order.number}`, order), ...(draft.trash ?? [])];
    });
  }

  /**
   * Cancelling an order puts its pieces back into stock; un-cancelling takes
   * them out again. Variant maps are adjusted per line, plain stock otherwise.
   */
  function changeOrderStock(order: Order, direction: 1 | -1) {
    const items = order.items ?? [];
    if (!items.length) return;
    update((draft) => {
      draft.products = draft.products.map((product) => {
        const lines = items.filter((item) => item.productId === product.id);
        if (!lines.length) return product;
        let variantStock = product.variantStock;
        let stock = Math.max(0, Number(product.stock) || 0);
        for (const line of lines) {
          const quantity = Math.max(0, Math.floor(Number(line.quantity) || 0));
          if (!quantity) continue;
          const size = line.size ?? "";
          const color = line.color ?? "";
          if (variantStock) {
            variantStock =
              direction > 0
                ? incrementVariantStock(variantStock, size, color, quantity)
                : decrementVariantStock(variantStock, size, color, quantity);
          } else {
            stock = direction > 0 ? stock + quantity : Math.max(0, stock - quantity);
          }
        }
        return {
          ...product,
          variantStock,
          stock: variantStock ? variantStockTotal(variantStock) : stock,
        };
      });
    });
  }

  function handleOrderStatusChange(order: Order, from: string, to: string) {
    if (to === "CANCELLED" && from !== "CANCELLED") changeOrderStock(order, 1);
    else if (from === "CANCELLED" && to !== "CANCELLED") changeOrderStock(order, -1);
  }

  async function upload(file: File): Promise<string> {
    const ref = await uploadMedia(file);
    setPreviews((current) => ({ ...current, [ref]: URL.createObjectURL(file) }));
    return ref;
  }

  const displayUrl = useMemo(
    () => (url: string) => previews[url] ?? assetUrl(url),
    [previews],
  );

  const content = useMemo(() => {
    if (section === "reviews") {
      return <ReviewsSection notify={notify} catalog={catalog} update={update} onDelete={deleteEntity} />;
    }
    if (!catalog) return null;
    switch (section) {
      case "overview":
        return <OverviewSection catalog={catalog} orders={orders} onNavigate={setSection} />;
      case "sentences":
        return <SentencesSection catalog={catalog} update={update} onDelete={deleteEntity} notify={notify} />;
      case "ages":
        return <AgesSection catalog={catalog} update={update} onDelete={deleteEntity} upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "banners":
        return <BannersSection catalog={catalog} update={update} onDelete={deleteEntity} upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "products":
        return <ProductsSection catalog={catalog} search={search} update={update} onDelete={deleteEntity} upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "categories":
        return <CategoriesSection catalog={catalog} update={update} onDelete={deleteEntity} upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "collections":
        return <CollectionsSection catalog={catalog} update={update} onDelete={deleteEntity} upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "instagram":
        return <InstagramSection catalog={catalog} update={update} onDelete={deleteEntity} notify={notify} />;
      case "orders":
        return <OrdersSection orders={orders} setOrders={setOrders} notify={notify} trashOrder={trashOrder} onRefresh={refreshOrders} onStatusChange={handleOrderStatusChange} />;
      case "contact":
        return <ContactSection catalog={catalog} update={update} notify={notify} />;
      case "profile":
        return <ProfileSection upload={upload} displayUrl={displayUrl} notify={notify} />;
      case "trash":
        return <TrashSection items={catalog.trash ?? []} onRestore={restoreTrash} onDelete={deleteForever} onEmpty={emptyTrash} />;
      default:
        return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, orders, section, search, previews, displayUrl]);

  const active = sections.find((item) => item.key === section);

  return (
    <div className="min-h-screen bg-sand text-navy">
      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 bg-plum/25 backdrop-blur-[2px] lg:hidden">
          <button aria-label="Close sidebar" className="absolute inset-0" onClick={() => setSidebarOpen(false)} />
        </div>
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-line bg-white text-navy shadow-[0_20px_60px_-45px_rgba(89,37,58,0.45)] transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-line px-5">
          <div>
            <Link to="/" className="inline-flex" aria-label="Babycon home">
              <Logo className="h-8" />
            </Link>
            <p className="mt-0.5 text-[9px] uppercase tracking-[0.2em] text-mauve">Studio</p>
          </div>
          <button className="lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          {sections.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setSection(item.key);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  isActive
                    ? "bg-blush text-black shadow-sm ring-1 ring-berry/25"
                    : "text-black hover:bg-blush"
                }`}
              >
                <Icon className={`size-4 shrink-0 ${isActive ? "text-berry" : "text-berry/80"}`} />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold leading-tight text-black">{item.label}</span>
                  <span className="block truncate text-[9.5px] font-medium text-black/60">{item.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line p-4">
          <div className="rounded-xl bg-blush p-3">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-mauve">Babycon account</p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-plum">{user.name || "Babycon studio"}</p>
            <p className="truncate text-[10px] text-mauve">{user.email}</p>
          </div>
          <p className="mt-2 truncate rounded-lg border border-line px-2.5 py-1.5 text-[10px] font-semibold text-mauve">
            babycon.clothing@gmail.com
          </p>
          <div className="mt-3 flex gap-2">
            <Link to="/" className="btn btn-outline h-9 flex-1 text-[10px] text-berry hover:border-berry">
              <ExternalLink className="size-3.5" /> Store
            </Link>
            <button
              onClick={() => {
                clearAdminToken();
                onSignOut();
              }}
              className="btn btn-primary h-9 flex-1 text-[10px]"
            >
              <LogOut className="size-3.5" /> Logout
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[280px]">
        <header className="sticky top-0 z-30 flex h-[76px] items-center gap-3 border-b border-line bg-white px-4 sm:px-7">
          <button className="lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="min-w-0">
            <p className="eyebrow text-cerulean">Babycon studio</p>
            <h1 className="truncate text-xl font-semibold text-plum">{active?.label ?? section}</h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {savedAt ? (
              <span className="hidden items-center gap-1 text-[11px] text-mauve sm:flex">
                <Check className="size-3.5 text-cerulean" /> Saved {savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            ) : null}
            {section === "products" ? (
              <label className="hidden items-center gap-2 rounded-full border border-line bg-white px-3 py-2 sm:flex">
                <Search className="size-3.5 text-mauve" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search products…"
                  className="w-36 bg-transparent text-xs outline-none placeholder:text-mauve/60"
                />
              </label>
            ) : null}
          </div>
        </header>

        <main className="p-4 sm:p-7">{catalog ? content : <StudioLoader />}</main>
      </div>

      <Doodle name="sparkle" className="pointer-events-none fixed bottom-4 right-4 hidden size-8 opacity-30 lg:block" />

      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-delete-title"
          aria-describedby="admin-delete-copy"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPendingDelete(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-berry/10 text-berry">
                <Trash2 className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="admin-delete-title" className="text-lg font-semibold text-black">
                  Move to Recently deleted?
                </h2>
                <p id="admin-delete-copy" className="mt-1 text-sm leading-relaxed text-black/70">
                  “{pendingDelete.label}” will be moved to Recently deleted and permanently removed after 48 hours.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="btn btn-outline h-10 px-4 text-[11px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="btn h-10 px-4 text-[11px] text-white shadow-sm"
                style={{ background: "linear-gradient(135deg,#e11d48,#9e4a66)" }}
              >
                <Trash2 className="size-3.5" /> Move to trash
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-plum px-5 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

function StudioLoader() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-32 animate-pulse rounded-2xl bg-white" />
      ))}
    </div>
  );
}

function ProfileSection({ upload, displayUrl, notify }: { upload: (file: File) => Promise<string>; displayUrl: (url: string) => string; notify: (m: string) => void }) {
  const [profile, setProfile] = useState({ name: "Babycon Admin", email: "babycon.clothing@gmail.com", image: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/profile", { headers: { ...adminAuthHeaders() } });
        const data = await res.json().catch(() => null) as any;
        if (data?.profile) setProfile({ name: data.profile.name || "Babycon Admin", email: data.profile.email || "babycon.clothing@gmail.com", image: data.profile.image || "" });
      } catch { /* ignore */ }
      setLoading(false);
    })();
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/profile", { method: "PUT", headers: { "content-type": "application/json", ...adminAuthHeaders() }, body: JSON.stringify(profile) });
      const data = await res.json().catch(() => null) as any;
      if (!res.ok) throw new Error(data?.error || "Could not save profile");
      if (data?.profile) setProfile({ name: data.profile.name || profile.name, email: data.profile.email || profile.email, image: data.profile.image || "" });
      notify("Profile saved");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr(""); setPwMsg("");
    if (pw.next.length < 6) { setPwErr("New password must be at least 6 characters."); return; }
    if (pw.next !== pw.confirm) { setPwErr("New passwords do not match."); return; }
    try {
      const res = await fetch("/api/admin/password", { method: "POST", headers: { "content-type": "application/json", ...adminAuthHeaders() }, body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }) });
      const data = await res.json().catch(() => null) as any;
      if (!res.ok) throw new Error(data?.error || "Could not change password");
      setPw({ current: "", next: "", confirm: "" });
      setPwMsg("Password updated successfully.");
      notify("Password updated");
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : "Could not change password");
    }
  }

  async function onImage(file: File) {
    const url = await upload(file);
    setProfile((p) => ({ ...p, image: url }));
    return url;
  }

  if (loading) return <div className="rounded-2xl border border-line bg-white p-6 text-sm text-mauve">Loading profile...</div>;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_18px_50px_-45px_rgba(23,30,69,0.6)]">
        <h2 className="text-xl font-semibold text-plum">Profile</h2>
        <p className="mt-1 text-xs text-mauve">Manage your admin profile, email and photo.</p>
        <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-[120px_1fr]">
          <div>
            <div className="flex size-24 items-center justify-center overflow-hidden rounded-full border border-line bg-sand">
              {profile.image ? <img src={displayUrl(profile.image)} alt="Profile" className="size-full object-cover" /> : <User className="size-8 text-mauve" />}
            </div>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-berry hover:underline">
              <ImageIcon className="size-3.5" /> Change photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { await onImage(f); notify('Image uploaded (save profile to keep it)'); } catch { notify('Image upload failed'); } } }} />
            </label>
            {profile.image ? <button type="button" onClick={() => setProfile(p => ({...p, image: ""}))} className="mt-2 block text-[11px] font-semibold text-mauve hover:text-berry">Remove photo</button> : null}
          </div>
          <div className="grid gap-3">
            <label className="block text-[11px] font-semibold text-navy/70">Name
              <input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="field mt-1.5 h-10 w-full" />
            </label>
            <label className="block text-[11px] font-semibold text-navy/70">Email
              <input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className="field mt-1.5 h-10 w-full" />
            </label>
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-60"><Check className="size-3.5" /> {saving ? "Saving..." : "Save profile"}</button>
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_18px_50px_-45px_rgba(23,30,69,0.6)]">
        <h2 className="text-xl font-semibold text-plum">Change password</h2>
        <p className="mt-1 text-xs text-mauve">Use your current password, then set a new one. The permanent owner login also remains available.</p>
        <form onSubmit={changePassword} className="mt-5 grid max-w-lg gap-3">
          <label className="block text-[11px] font-semibold text-navy/70">Current password
            <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className="field mt-1.5 h-10 w-full" required />
          </label>
          <label className="block text-[11px] font-semibold text-navy/70">New password
            <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className="field mt-1.5 h-10 w-full" required />
          </label>
          <label className="block text-[11px] font-semibold text-navy/70">Confirm new password
            <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className="field mt-1.5 h-10 w-full" required />
          </label>
          {pwErr ? <p className="rounded-lg bg-berry/10 px-3 py-2 text-[11px] text-berry">{pwErr}</p> : null}
          {pwMsg ? <p className="rounded-lg bg-cerulean/10 px-3 py-2 text-[11px] text-cerulean">{pwMsg}</p> : null}
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary h-9 px-4 text-[11px]">Update password</button>
          </div>
        </form>
      </section>
    </div>
  );
}

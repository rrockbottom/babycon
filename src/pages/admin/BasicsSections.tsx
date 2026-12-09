import { useEffect, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Check,
  Clock,
  ExternalLink,
  Megaphone,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { defaultAgeGroups, type AgeGroup, type CatalogData, type TrashKind } from "../../lib/catalog-store";
import { DEFAULT_SHIPPING } from "../../lib/commerce";
import type { Order } from "../../types";
import { AdminField, CollectionLinkPicker, ImageUploader, Panel, money, uid } from "./shared";
import type { DisplayFn, UploadFn } from "./shared";

type Mutator = (mutate: (draft: CatalogData) => void) => void;
type DeleteFn = (kind: TrashKind, label: string, data: unknown, remove: (draft: CatalogData) => void) => void;

export function OverviewSection({
  catalog,
  orders,
  onNavigate,
}: {
  catalog: CatalogData;
  orders: Order[];
  onNavigate: (section: "sentences" | "ages" | "banners" | "products" | "categories" | "collections" | "instagram" | "orders" | "contact" | "trash") => void;
}) {
  const newIn = catalog.products.filter((product) =>
    (product.badges ?? []).some((badge) => badge.trim().toLowerCase() === "new in"),
  ).length;
  const outOfStock = catalog.products.filter((product) => product.stock <= 0).length;
  const topSelling = catalog.products.filter((product) => product.isTopSelling).length;
  const revenue = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const pendingPayments = orders.filter((order) => (order.paymentStatus ?? "PENDING") !== "PAID").length;

  const stats = [
    { label: "Products", value: catalog.products.length, hint: `${newIn} New in · ${outOfStock} out of stock`, section: "products" as const, tone: "bg-[#efe8ff] text-[#6449a4]" },
    { label: "Top selling", value: topSelling, hint: "Products shown in the top-selling row", section: "products" as const, tone: "bg-[#fff3da] text-[#a86b00]" },
    { label: "Orders", value: orders.length, hint: `${money.format(revenue)} collected`, section: "orders" as const, tone: "bg-[#e2f6ef] text-[#0b6b58]" },
    { label: "Pending payments", value: pendingPayments, hint: "Receipts awaiting confirmation", section: "orders" as const, tone: "bg-[#ffe7e9] text-[#e13b52]" },
  ];

  const quick = [
    { label: "Moving sentences", hint: `${catalog.movingSentences?.length ?? 0} in the marquee`, section: "sentences" as const },
    { label: "Shop by age", hint: `${catalog.ageGroups.length} age circles`, section: "ages" as const },
    { label: "Banner frames", hint: `${catalog.banners.length} hero banners`, section: "banners" as const },
    { label: "Categories", hint: `${catalog.categories.length} tiles on the home page`, section: "categories" as const },
    { label: "Instagram feed", hint: `${catalog.instagramFeed?.length ?? 0} videos or posts`, section: "instagram" as const },
    { label: "Contact us", hint: catalog.contact.email, section: "contact" as const },
  ];

  const recent = catalog.products.slice(0, 5);

  return (
    <div className="space-y-5">
      <Panel
        title="Store overview"
        subtitle="Everything in your storefront is driven by this catalog — edits publish to the live store automatically."
        action={
          <div className="flex gap-2">
            <button type="button" onClick={() => onNavigate("products")} className="btn btn-primary h-9 px-4 text-[11px]">
              <Plus className="size-3.5" /> Add product
            </button>
            <button type="button" onClick={() => onNavigate("banners")} className="btn btn-outline h-9 px-4 text-[11px]">
              <Pencil className="size-3.5" /> Edit banners
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.section)}
              className="rounded-2xl border border-line bg-sand p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className={`flex size-9 items-center justify-center rounded-full ${stat.tone}`}>
                {stat.label === "Products" ? <Package className="size-4" /> : stat.label === "Orders" ? <ShoppingBag className="size-4" /> : stat.label === "Top selling" ? <Star className="size-4" /> : <Clock className="size-4" />}
              </span>
              <p className="mt-3 font-display text-2xl font-bold text-plum">{stat.value}</p>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-navy/70">{stat.label}</p>
              <p className="mt-0.5 text-[10px] text-mauve">{stat.hint}</p>
            </button>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Quick actions" subtitle="Jump straight to the part of the storefront you want to change.">
          <div className="grid gap-2">
            {quick.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.section)}
                className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition hover:border-berry/40 hover:bg-blush/50"
              >
                <span>
                  <span className="block text-[12px] font-semibold text-navy">{item.label}</span>
                  <span className="block text-[10px] text-mauve">{item.hint}</span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-berry">Edit</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          title="Recently added products"
          subtitle="The newest pieces in your catalog."
          action={
            <button type="button" onClick={() => onNavigate("products")} className="text-[10px] font-bold uppercase tracking-wide text-berry">
              View all
            </button>
          }
        >
          {recent.length ? (
            <ul className="space-y-2">
              {recent.map((product) => (
                <li key={product.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                  <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sand">
                    {product.images[0] ? <img src={product.images[0].url} alt="" className="size-full object-cover" /> : <Package className="size-4 text-mauve" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold text-navy">{product.name}</span>
                    <span className="block text-[10px] text-mauve">{money.format(product.price)} · {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}</span>
                  </span>
                  <button type="button" onClick={() => onNavigate("products")} aria-label={`Edit ${product.name}`} className="text-mauve hover:text-berry">
                    <Pencil className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-mauve">
              No products yet. Add your first product to start filling the storefront.
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Trash", value: catalog.trash?.length ?? 0, hint: "Auto-deletes after 48 hours", section: "trash" as const },
          { label: "Collections", value: catalog.collections.length, hint: "Curated product groups", section: "collections" as const },
          { label: "Categories", value: catalog.categories.length, hint: "Explore by category tiles", section: "categories" as const },
        ].map((item) => (
          <button key={item.label} type="button" onClick={() => onNavigate(item.section)} className="rounded-2xl border border-line bg-white p-4 text-left transition hover:border-berry/40">
            <p className="font-display text-xl font-bold text-plum">{item.value}</p>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-navy/70">{item.label}</p>
            <p className="mt-0.5 text-[10px] text-mauve">{item.hint}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SentencesSection({
  catalog,
  update,
  onDelete,
  notify,
}: {
  catalog: CatalogData;
  update: Mutator;
  onDelete: DeleteFn;
  notify: (message: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const sentences = catalog.movingSentences ?? [];
  const coupon = catalog.coupon ?? { code: "", amount: 0, active: false, label: "" };
  const [couponDraft, setCouponDraft] = useState(coupon);
  useEffect(() => setCouponDraft(catalog.coupon ?? { code: "", amount: 0, active: false, label: "" }), [catalog.coupon?.code, catalog.coupon?.amount, catalog.coupon?.active, catalog.coupon?.label]);

  const shipping = catalog.shipping ?? DEFAULT_SHIPPING;
  const [shippingDraft, setShippingDraft] = useState(shipping);
  useEffect(
    () => setShippingDraft(catalog.shipping ?? DEFAULT_SHIPPING),
    [catalog.shipping?.fee, catalog.shipping?.freeAbove, catalog.shipping?.active],
  );

  function addSentence(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    update((next) => {
      next.movingSentences = [...(next.movingSentences ?? []), text];
    });
    setDraft("");
    notify("Sentence added to the storefront marquee");
  }

  function saveSentence(index: number, value: string) {
    update((next) => {
      const list = [...(next.movingSentences ?? [])];
      list[index] = value;
      next.movingSentences = list;
    });
    notify("Sentence saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.movingSentences ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.movingSentences = list;
    });
  }

  function saveCoupon() {
    update((next) => {
      next.coupon = {
        code: couponDraft.code.trim().toUpperCase(),
        amount: Math.max(0, Number(couponDraft.amount) || 0),
        active: Boolean(couponDraft.active),
        label: couponDraft.label?.trim() || "",
      };
    });
    notify("Coupon saved");
  }

  function saveShipping() {
    update((next) => {
      next.shipping = {
        fee: Math.max(0, Math.round(Number(shippingDraft.fee) || 0)),
        freeAbove: Math.max(0, Math.round(Number(shippingDraft.freeAbove) || 0)),
        active: Boolean(shippingDraft.active),
      };
    });
    notify("Shipping charge saved");
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Moving sentences"
        subtitle="The text that scrolls across the very top of every storefront page."
        action={<span className="rounded-full bg-blush px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-berry">{sentences.length} sentences</span>}
      >
        <form onSubmit={addSentence} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="e.g. Free shipping on all orders above Rs 1999"
            className="field h-10 flex-1"
          />
          <button type="submit" className="btn btn-primary h-10 px-5 text-[11px]">
            <Plus className="size-3.5" /> Add sentence
          </button>
        </form>

        <div className="mt-5 space-y-2">
          {sentences.map((sentence, index) => (
            <SentenceRow
              key={`${index}-${sentence}`}
              index={index}
              value={sentence}
              total={sentences.length}
              onSave={saveSentence}
              onMove={move}
              onDelete={() =>
                onDelete("sentence", sentence, sentence, (next) => {
                  next.movingSentences = (next.movingSentences ?? []).filter((_, itemIndex) => itemIndex !== index);
                })
              }
            />
          ))}
          {!sentences.length ? (
            <p className="rounded-xl border border-dashed border-line p-5 text-center text-xs text-mauve">
              No moving sentences yet. Add one above to start the top marquee.
            </p>
          ) : null}
        </div>
      </Panel>

      <div className="rounded-2xl border border-line bg-white p-5">
        <p className="eyebrow text-cerulean">Live preview</p>
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-blush">
          <div className="flex w-max marquee gap-10 py-2.5 pr-10 text-[11px] font-semibold tracking-[0.06em]">
            {(sentences.length ? sentences : ["Add a sentence to preview the marquee"]).map((sentence, index) => (
              <span key={`${sentence}-${index}`} className={index === 0 ? "text-berry" : "text-navy/75"}>
                {index === 0 ? "* " : "- "} {sentence}
              </span>
            ))}
          </div>
        </div>
      </div>

      <Panel
        title="Shipping charge"
        subtitle="Set the delivery fee and the free-shipping minimum. This is used across the cart, checkout, and product pages."
        action={<span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${shippingDraft.active ? "bg-cerulean/10 text-cerulean" : "bg-line text-mauve"}`}>{shippingDraft.active ? "Active" : "Free shipping"}</span>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <AdminField label="Shipping fee (Rs)" hint="Charged when the order is below the free-shipping amount.">
            <input type="number" min={0} value={shippingDraft.fee} onChange={(e) => setShippingDraft({ ...shippingDraft, fee: Number(e.target.value) })} className="field h-10" placeholder="79" />
          </AdminField>
          <AdminField label="Free shipping above (Rs)" hint="Orders at or above this amount get free shipping.">
            <input type="number" min={0} value={shippingDraft.freeAbove} onChange={(e) => setShippingDraft({ ...shippingDraft, freeAbove: Number(e.target.value) })} className="field h-10" placeholder="1999" />
          </AdminField>
          <label className="flex items-center gap-3 rounded-xl border border-line bg-sand px-4 py-3 text-sm font-semibold text-navy sm:col-span-2">
            <input type="checkbox" checked={Boolean(shippingDraft.active)} onChange={(e) => setShippingDraft({ ...shippingDraft, active: e.target.checked })} className="size-4 accent-berry" />
            Shipping charge is active (turn off for free shipping on every order)
          </label>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-mauve">
            {shippingDraft.active
              ? `Rs ${Math.max(0, Number(shippingDraft.fee) || 0)} shipping, free above Rs ${Math.max(0, Number(shippingDraft.freeAbove) || 0)}.`
              : "Every order will get free shipping."}
          </p>
          <button type="button" onClick={saveShipping} className="btn btn-primary h-9 px-4 text-[11px]"><Check className="size-3.5" /> Save shipping</button>
        </div>
      </Panel>

      <Panel
        title="Coupon code"
        subtitle="Create a coupon for checkout. When a customer applies this code, the amount is reduced from the order total before payment."
        action={<span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${couponDraft.active ? "bg-cerulean/10 text-cerulean" : "bg-line text-mauve"}`}>{couponDraft.active ? "Active" : "Inactive"}</span>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <AdminField label="Coupon code" hint="Customers enter this at checkout (e.g. BABY10).">
            <input value={couponDraft.code} onChange={(e) => setCouponDraft({ ...couponDraft, code: e.target.value.toUpperCase() })} className="field h-10 uppercase" placeholder="BABY10" />
          </AdminField>
          <AdminField label="Discount amount (Rs)" hint="Flat amount reduced from the order total.">
            <input type="number" min={0} value={couponDraft.amount} onChange={(e) => setCouponDraft({ ...couponDraft, amount: Number(e.target.value) })} className="field h-10" placeholder="100" />
          </AdminField>
          <AdminField label="Label (optional)" hint="Shown to the customer after applying.">
            <input value={couponDraft.label ?? ""} onChange={(e) => setCouponDraft({ ...couponDraft, label: e.target.value })} className="field h-10" placeholder="New baby offer" />
          </AdminField>
          <label className="flex items-center gap-3 rounded-xl border border-line bg-sand px-4 py-3 text-sm font-semibold text-navy self-end">
            <input type="checkbox" checked={Boolean(couponDraft.active)} onChange={(e) => setCouponDraft({ ...couponDraft, active: e.target.checked })} className="size-4 accent-berry" />
            Coupon is active
          </label>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-mauve">{couponDraft.code ? `Customers will save Rs ${Number(couponDraft.amount) || 0} with code ${couponDraft.code.toUpperCase()}.` : "Add a code and amount, then save."}</p>
          <button type="button" onClick={saveCoupon} className="btn btn-primary h-9 px-4 text-[11px]"><Check className="size-3.5" /> Save coupon</button>
        </div>
      </Panel>
    </div>
  );
}

function SentenceRow({
  index,
  value,
  total,
  onSave,
  onMove,
  onDelete,
}: {
  index: number;
  value: string;
  total: number;
  onSave: (index: number, value: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const dirty = draft.trim() !== value && draft.trim().length > 0;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-2.5 sm:flex-row sm:items-center">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blush text-[10px] font-bold text-berry">{index + 1}</span>
      <input value={draft} onChange={(event) => setDraft(event.target.value)} className="field h-9 flex-1" aria-label={`Sentence ${index + 1}`} />
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move up" className="rounded-lg border border-line p-1.5 text-navy disabled:opacity-30">
          <ArrowUp className="size-3.5" />
        </button>
        <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move down" className="rounded-lg border border-line p-1.5 text-navy disabled:opacity-30">
          <ArrowDown className="size-3.5" />
        </button>
        <button type="button" onClick={() => onSave(index, draft.trim())} disabled={!dirty} className="rounded-lg border border-cerulean/30 p-1.5 text-cerulean disabled:opacity-30" aria-label="Save sentence">
          <Check className="size-3.5" />
        </button>
        <button type="button" onClick={onDelete} className="rounded-lg border border-berry/30 p-1.5 text-berry hover:bg-berry/10" aria-label="Delete sentence">
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AgesSection({
  catalog,
  update,
  onDelete,
  upload,
  displayUrl,
  notify,
}: {
  catalog: CatalogData;
  update: Mutator;
  onDelete: DeleteFn;
  upload: UploadFn;
  displayUrl: DisplayFn;
  notify: (message: string) => void;
}) {
  const groups = catalog.ageGroups ?? [];

  function addAge() {
    const group: AgeGroup = {
      id: uid("age"),
      label: "New age",
      sub: "Little moments",
      href: "/shop?sort=newest",
      image: defaultAgeGroups[0]?.image ?? "",
    };
    update((next) => {
      next.ageGroups = [...(next.ageGroups ?? []), group];
      next.ageImages = next.ageGroups.map((item) => item.image);
    });
    notify("Age circle added");
  }

  function saveAge(nextGroup: AgeGroup) {
    update((next) => {
      next.ageGroups = (next.ageGroups ?? []).map((item) => (item.id === nextGroup.id ? nextGroup : item));
      next.ageImages = next.ageGroups.map((item) => item.image);
    });
    notify("Age circle saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.ageGroups ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.ageGroups = list;
      next.ageImages = list.map((item) => item.image);
    });
  }

  return (
    <Panel
      title="Shop by age"
      subtitle="The age circles on the home page. Their labels also become the size checklist for products."
      action={
        <button type="button" onClick={addAge} className="btn btn-primary h-9 px-4 text-[11px]">
          <Plus className="size-3.5" /> Add age circle
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {groups.map((group, index) => (
          <AgeCard key={group.id} group={group} index={index} total={groups.length} collections={catalog.collections ?? []} onSave={saveAge} onMove={move} onDelete={() => onDelete("age", group.label, group, (next) => { next.ageGroups = (next.ageGroups ?? []).filter((item) => item.id !== group.id); next.ageImages = next.ageGroups.map((item) => item.image); })} upload={upload} displayUrl={displayUrl} />
        ))}
      </div>
    </Panel>
  );
}

function AgeCard({
  group,
  index,
  total,
  collections,
  onSave,
  onMove,
  onDelete,
  upload,
  displayUrl,
}: {
  group: AgeGroup;
  index: number;
  total: number;
  collections: CatalogData["collections"];
  onSave: (group: AgeGroup) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
}) {
  const [draft, setDraft] = useState<AgeGroup>(group);
  useEffect(() => setDraft(group), [group]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(group);

  return (
    <div className="rounded-2xl border border-line bg-sand p-3">
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-mauve">
          <Sparkles className="size-3.5 text-berry" /> Circle {index + 1}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move age circle up" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move age circle down" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowDown className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label="Delete age circle" className="rounded-lg border border-berry/30 bg-white p-1.5 text-berry hover:bg-berry/10">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-white shadow-sm">
          {draft.image ? <img src={displayUrl(draft.image)} alt={draft.label} className="size-full rounded-full object-cover" /> : <Upload className="size-4 text-mauve" />}
        </span>
        <div className="min-w-0 flex-1 grid gap-2">
          <AdminField label="Label">
            <input value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} className="field h-9" placeholder="NB - 3M" />
          </AdminField>
          <AdminField label="Subtitle">
            <input value={draft.sub} onChange={(event) => setDraft({ ...draft, sub: event.target.value })} className="field h-9" placeholder="Newborn" />
          </AdminField>
        </div>
      </div>

      <div className="mt-3 block text-[11px] font-semibold text-navy/70">
        <span className="block">Button link</span>
        <span className="mt-0.5 block text-[10px] font-normal text-mauve">
          Tick one collection. This list updates automatically when you add or edit collections.
        </span>
        <div className="mt-1.5">
          <CollectionLinkPicker
            value={draft.href}
            collections={collections}
            onChange={(href) => setDraft({ ...draft, href })}
          />
        </div>
        {draft.href ? (
          <span className="mt-1 block text-[10px] font-normal text-mauve">Links to {draft.href}</span>
        ) : null}
      </div>

      <div className="mt-3">
        <ImageUploader label="Circle image" value={draft.image ? [draft.image] : []} onChange={(next) => setDraft({ ...draft, image: next[0] ?? "" })} upload={upload} displayUrl={displayUrl} multiple={false} compact />
      </div>

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => onSave(draft)} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
          <Check className="size-3.5" /> Save circle
        </button>
      </div>
    </div>
  );
}

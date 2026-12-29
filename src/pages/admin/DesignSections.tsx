import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  AtSign,
  Check,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  MapPin,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { Banner, Category, Collection, ContactInfo, InstagramFeedItem } from "../../types";
import type { AgeGroup, CatalogData, TrashKind } from "../../lib/catalog-store";
import { InstagramMedia } from "../../components/InstagramMedia";
import { instagramUrlKey, isInstagramUrl } from "../../lib/instagram";
import { AdminField, CollectionLinkPicker, ImageUploader, Panel, clone, uid, toEmbedUrl } from "./shared";
import type { DisplayFn, UploadFn } from "./shared";

type Mutator = (mutate: (draft: CatalogData) => void) => void;
type DeleteFn = (kind: TrashKind, label: string, data: unknown, remove: (draft: CatalogData) => void) => void;

const fieldClass = "field h-9";

// ---------------------------------------------------------------------------
// Banner frames
// ---------------------------------------------------------------------------

export function BannersSection({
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
  const banners = catalog.banners ?? [];

  function addBanner() {
    const banner: Banner = {
      key: uid("banner"),
      eyebrow: "New banner",
      headline: "A gentle new story",
      body: "Tell parents what makes this collection special.",
      image: "/images/banners/hero-1.webp",
      mobileImage: "/images/banners/hero-1.webp",
      ctaLabel: "Shop now",
      ctaHref: "/shop",
    };
    update((next) => {
      next.banners = [...(next.banners ?? []), banner];
    });
    notify("Banner frame added");
  }

  function saveBanner(nextBanner: Banner) {
    update((next) => {
      next.banners = (next.banners ?? []).map((item) => (item.key === nextBanner.key ? nextBanner : item));
    });
    notify("Banner frame saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.banners ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.banners = list;
    });
  }

  return (
    <Panel
      title="Banner frames"
      subtitle="The moving hero banners on the home page. Upload one image and it will be used for both desktop and mobile."
      action={
        <button type="button" onClick={addBanner} className="btn btn-primary h-9 px-4 text-[11px]">
          <Plus className="size-3.5" /> Add banner
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {banners.map((banner, index) => (
          <BannerCard
            key={banner.key}
            banner={banner}
            index={index}
            total={banners.length}
            collections={catalog.collections ?? []}
            onSave={saveBanner}
            onMove={move}
            onDelete={() =>
              onDelete("banner", banner.headline || banner.key, banner, (next) => {
                next.banners = (next.banners ?? []).filter((item) => item.key !== banner.key);
              })
            }
            upload={upload}
            displayUrl={displayUrl}
          />
        ))}
      </div>
    </Panel>
  );
}

function BannerCard({
  banner,
  index,
  total,
  collections,
  onSave,
  onMove,
  onDelete,
  upload,
  displayUrl,
}: {
  banner: Banner;
  index: number;
  total: number;
  collections: Collection[];
  onSave: (banner: Banner) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
}) {
  const [draft, setDraft] = useState<Banner>(banner);
  useEffect(() => setDraft(banner), [banner]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(banner);

  return (
    <div className="rounded-2xl border border-line bg-sand p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-mauve">
          <ImageIcon className="size-3.5 text-berry" /> Frame {index + 1}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move banner up" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move banner down" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowDown className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label="Delete banner" className="rounded-lg border border-berry/30 bg-white p-1.5 text-berry hover:bg-berry/10">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
        <div className="relative aspect-[16/7] bg-sand">
          {draft.image ? <img src={displayUrl(draft.image)} alt={draft.headline ?? "Banner"} className="size-full object-cover" /> : null}
          <div className="absolute inset-0 bg-[linear-gradient(95deg,rgba(23,30,69,0.72),transparent)]" />
          <div className="absolute inset-0 flex flex-col justify-center p-4">
            <span className="text-[8px] font-bold uppercase tracking-[0.18em] text-rose">{draft.eyebrow || "Eyebrow"}</span>
            <span className="mt-1 line-clamp-2 max-w-[80%] font-display text-[16px] font-semibold leading-tight text-white">{draft.headline || "Headline"}</span>
            <span className="mt-2 w-fit rounded-full bg-white px-3 py-1 text-[8px] font-bold uppercase tracking-wide text-plum">{draft.ctaLabel || "Shop now"}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <AdminField label="Eyebrow">
          <input value={draft.eyebrow ?? ""} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="CTA label">
          <input value={draft.ctaLabel ?? ""} onChange={(event) => setDraft({ ...draft, ctaLabel: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Headline" className="sm:col-span-2">
          <input value={draft.headline ?? ""} onChange={(event) => setDraft({ ...draft, headline: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Body copy" className="sm:col-span-2">
          <textarea value={draft.body ?? ""} onChange={(event) => setDraft({ ...draft, body: event.target.value })} rows={2} className="field" />
        </AdminField>
        <div className="block text-[11px] font-semibold text-navy/70 sm:col-span-2">
          <span className="block">Button link</span>
          <span className="mt-0.5 block text-[10px] font-normal text-mauve">
            Tick one collection. This list updates automatically when you add or edit collections.
          </span>
          <div className="mt-1.5">
            <CollectionLinkPicker
              value={draft.ctaHref ?? ""}
              collections={collections}
              onChange={(href) => setDraft({ ...draft, ctaHref: href })}
              allowClear
            />
          </div>
          {draft.ctaHref ? (
            <span className="mt-1 block text-[10px] font-normal text-mauve">Links to {draft.ctaHref}</span>
          ) : null}
        </div>
        <AdminField label="Banner key">
          <input value={draft.key} readOnly className={`${fieldClass} bg-sand text-mauve`} />
        </AdminField>
      </div>

      <div className="mt-3">
        <ImageUploader
          label="Banner image (desktop & mobile)"
          value={draft.image ? [draft.image] : []}
          onChange={(next) => {
            const url = next[0] ?? null;
            setDraft({ ...draft, image: url, mobileImage: url });
          }}
          upload={upload}
          displayUrl={displayUrl}
          multiple={false}
          compact
          hint="One image is used for both desktop and mobile automatically. Use the trash icon on the image to remove it."
        />
        {draft.image ? (
          <button
            type="button"
            onClick={() => setDraft({ ...draft, image: null, mobileImage: null })}
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-berry hover:underline"
          >
            <Trash2 className="size-3.5" /> Remove image
          </button>
        ) : null}
      </div>

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => onSave(draft)} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
          <Check className="size-3.5" /> Save frame
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export function CategoriesSection({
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
  const categories = catalog.categories ?? [];

  function addCategory() {
    const category: Category = {
      id: uid("cat"),
      name: "New category",
      slug: `new-category-${Date.now().toString(36).slice(-4)}`,
      description: null,
      image: "/images/reference/cat-baby-clothing.webp",
      sortOrder: categories.length,
    };
    update((next) => {
      next.categories = [...(next.categories ?? []), category];
    });
    notify("Category tile added");
  }

  function saveCategory(nextCategory: Category) {
    update((next) => {
      next.categories = (next.categories ?? []).map((item) => (item.id === nextCategory.id ? nextCategory : item));
    });
    notify("Category saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.categories ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.categories = list.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex }));
    });
  }

  return (
    <Panel
      title="Categories"
      subtitle="The eight “Explore by category” tiles on the home page. Keep the first eight in the order you want them shown."
      action={
        <button type="button" onClick={addCategory} className="btn btn-primary h-9 px-4 text-[11px]">
          <Plus className="size-3.5" /> Add category
        </button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((category, index) => (
          <CategoryCard
            key={category.id}
            category={category}
            index={index}
            total={categories.length}
            onSave={saveCategory}
            onMove={move}
            onDelete={() =>
              onDelete("category", category.name, category, (next) => {
                next.categories = (next.categories ?? []).filter((item) => item.id !== category.id);
              })
            }
            upload={upload}
            displayUrl={displayUrl}
          />
        ))}
      </div>
    </Panel>
  );
}

function CategoryCard({
  category,
  index,
  total,
  onSave,
  onMove,
  onDelete,
  upload,
  displayUrl,
}: {
  category: Category;
  index: number;
  total: number;
  onSave: (category: Category) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
}) {
  const [draft, setDraft] = useState<Category>(category);
  useEffect(() => setDraft(category), [category]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(category);

  return (
    <div className="flex flex-col rounded-2xl border border-line bg-sand p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-mauve">
          <FolderTree className="size-3.5 text-cerulean" /> Tile {index + 1}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move category up" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move category down" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowDown className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label="Delete category" className="rounded-lg border border-berry/30 bg-white p-1.5 text-berry hover:bg-berry/10">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="relative mt-3 aspect-square overflow-hidden rounded-xl border border-line bg-white">
        {draft.image ? <img src={displayUrl(draft.image)} alt={draft.name} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-mauve"><ImageIcon className="size-5" /></span>}
        {draft.image ? (
          <button
            type="button"
            onClick={() => setDraft({ ...draft, image: null })}
            aria-label={`Remove image for ${draft.name}`}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-berry shadow-sm transition hover:bg-berry hover:text-white"
          >
            <Trash2 className="size-3" /> Remove image
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-3">
        <AdminField label="Name">
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Slug (shop filter)">
          <input value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Description">
          <textarea value={draft.description ?? ""} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={2} className="field" />
        </AdminField>
      </div>

      <div className="mt-3">
        <ImageUploader label="Tile image" value={draft.image ? [draft.image] : []} onChange={(next) => setDraft({ ...draft, image: next[0] ?? null })} upload={upload} displayUrl={displayUrl} multiple={false} compact />
      </div>

      <div className="mt-auto flex justify-end pt-3">
        <button type="button" onClick={() => onSave(draft)} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
          <Check className="size-3.5" /> Save tile
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Instagram feed
// ---------------------------------------------------------------------------

export function InstagramSection({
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
  const feed = catalog.instagramFeed ?? [];
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState<"video" | "post">("video");

  function addItem(event: React.FormEvent) {
    event.preventDefault();
    const link = url.trim();
    if (!link) return;
    const key = instagramUrlKey(link);
    if (feed.some((entry) => instagramUrlKey(entry.url) === key)) {
      notify("That video or post is already in the Instagram feed");
      return;
    }
    const item: InstagramFeedItem = {
      id: uid("ig"),
      kind,
      url: link,
      caption: caption.trim() || null,
    };
    update((next) => {
      next.instagramFeed = [...(next.instagramFeed ?? []), item];
    });
    setUrl("");
    setCaption("");
    notify("Instagram item added to the storefront");
  }

  function saveItem(nextItem: InstagramFeedItem) {
    const key = instagramUrlKey(nextItem.url);
    if (feed.some((entry) => entry.id !== nextItem.id && instagramUrlKey(entry.url) === key)) {
      notify("That video or post is already in the Instagram feed");
      return;
    }
    update((next) => {
      next.instagramFeed = (next.instagramFeed ?? []).map((item) => (item.id === nextItem.id ? nextItem : item));
    });
    notify("Instagram item saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.instagramFeed ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.instagramFeed = list;
    });
  }

  return (
    <div className="space-y-5">
      <Panel title="Add Instagram video" subtitle="Paste an Instagram reel, post, YouTube video or Vimeo link. Embeds are shown at 16:9 on mobile.">
        <form onSubmit={addItem} className="grid gap-3 sm:grid-cols-[1.4fr_1fr_auto]">
          <AdminField label="Video or post URL">
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.instagram.com/reel/..." className={`${fieldClass} h-10`} required />
          </AdminField>
          <AdminField label="Caption (optional)">
            <input value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Softest little set" className={`${fieldClass} h-10`} />
          </AdminField>
          <div className="flex items-end gap-2">
            <select value={kind} onChange={(event) => setKind(event.target.value as "video" | "post")} className={`${fieldClass} h-10 w-24`}>
              <option value="video">Video</option>
              <option value="post">Post</option>
            </select>
            <button type="submit" className="btn btn-primary h-10 px-4 text-[11px]">
              <Plus className="size-3.5" /> Add
            </button>
          </div>
        </form>
      </Panel>

      <Panel title="Instagram feed" subtitle={`${feed.length} item${feed.length === 1 ? "" : "s"} in the home page feed.`}>
        {feed.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {feed.map((item, index) => (
              <InstagramCard
                key={item.id}
                item={item}
                index={index}
                total={feed.length}
                onSave={saveItem}
                onMove={move}
                onDelete={() =>
                  onDelete("instagram", item.caption || item.url, item, (next) => {
                    next.instagramFeed = (next.instagramFeed ?? []).filter((entry) => entry.id !== item.id);
                  })
                }
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line p-8 text-center">
            <AtSign className="mx-auto size-7 text-berry" />
            <p className="mt-2 text-sm font-semibold text-navy">No Instagram items yet</p>
            <p className="mt-1 text-xs text-mauve">Add a reel above and it will appear on the home page instantly.</p>
          </div>
        )}
      </Panel>
    </div>
  );
}

function InstagramCard({
  item,
  index,
  total,
  onSave,
  onMove,
  onDelete,
}: {
  item: InstagramFeedItem;
  index: number;
  total: number;
  onSave: (item: InstagramFeedItem) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState<InstagramFeedItem>(item);
  useEffect(() => setDraft(item), [item]);
  const src = toEmbedUrl(draft.url);
  const dirty = JSON.stringify(draft) !== JSON.stringify(item);

  return (
    <div className="rounded-2xl border border-line bg-sand p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wide text-mauve">Item {index + 1}</span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move item up" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move item down" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowDown className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label="Delete Instagram item" className="rounded-lg border border-berry/30 bg-white p-1.5 text-berry hover:bg-berry/10">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 aspect-video overflow-hidden rounded-xl border border-line bg-white">
        {isInstagramUrl(draft.url) ? (
          <InstagramMedia url={draft.url} caption={draft.caption} aspectClassName="size-full" className="size-full" />
        ) : src ? (
          <iframe src={src} title={draft.caption || "Instagram embed"} loading="lazy" allowFullScreen className="size-full" />
        ) : (
          <a href={draft.url} target="_blank" rel="noreferrer" className="flex size-full flex-col items-center justify-center gap-1 text-xs font-semibold text-berry">
            <AtSign className="size-5" /> Open link
          </a>
        )}
      </div>

      <div className="mt-3 grid gap-3">
        <AdminField label="URL">
          <input value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Caption">
          <input value={draft.caption ?? ""} onChange={(event) => setDraft({ ...draft, caption: event.target.value || null })} className={fieldClass} />
        </AdminField>
        <AdminField label="Type">
          <select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as "video" | "post" })} className={fieldClass}>
            <option value="video">Video</option>
            <option value="post">Post</option>
          </select>
        </AdminField>
      </div>

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => onSave(draft)} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
          <Check className="size-3.5" /> Save item
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Contact us
// ---------------------------------------------------------------------------

export function ContactSection({
  catalog,
  update,
  notify,
}: {
  catalog: CatalogData;
  update: Mutator;
  notify: (message: string) => void;
}) {
  const [draft, setDraft] = useState<ContactInfo>(catalog.contact);
  useEffect(() => setDraft(catalog.contact), [catalog.contact]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(catalog.contact);

  const fields: { key: keyof ContactInfo; label: string; hint?: string; placeholder: string }[] = [
    { key: "email", label: "Email", placeholder: "babycon.clothing@gmail.com" },
    { key: "phone", label: "Phone", placeholder: "+91 95979 58497" },
    { key: "address", label: "Address", placeholder: "Erode, Tamil Nadu, India - 638311" },
    { key: "whatsapp", label: "WhatsApp link", hint: "Full wa.me link used by the Contact page", placeholder: "https://wa.me/919597958497" },
    { key: "instagram", label: "Instagram link", placeholder: "https://instagram.com/babycon" },
    { key: "facebook", label: "Facebook link", placeholder: "https://facebook.com/babycon" },
    { key: "youtube", label: "YouTube link", placeholder: "https://youtube.com/@babycon" },
    { key: "googleReviewUrl", label: "Google review link", hint: "Used by the storefront review buttons and delivery review emails", placeholder: "https://g.page/r/.../review" },
  ];

  const policyFields: { key: "shippingPolicy" | "returnsPolicy"; label: string; hint: string }[] = [
    {
      key: "shippingPolicy",
      label: "Shipping policy",
      hint: "Delivery timelines, charges and free-shipping threshold.",
    },
    {
      key: "returnsPolicy",
      label: "Returns & exchanges",
      hint: "Return window, eligibility and how to start a return.",
    },
  ];

  function save() {
    update((next) => {
      next.contact = clone(draft);
    });
    notify("Contact details and policies saved to the storefront");
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel
        title="Contact us"
        subtitle="These details power the Contact page, footer links, WhatsApp button, Google review buttons and the shipping & returns policy."
        action={
          <button type="button" onClick={save} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
            <Save className="size-3.5" /> Save contact
          </button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((field) => (
            <AdminField key={field.key} label={field.label} hint={field.hint} className={field.key === "address" || field.key === "googleReviewUrl" ? "sm:col-span-2" : ""}>
              <input value={draft[field.key]} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} placeholder={field.placeholder} className="field h-10" />
            </AdminField>
          ))}
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-berry">Shipping &amp; returns</p>
          <p className="mt-1 text-xs text-mauve">Shown on the Contact page and linked from the footer.</p>
          <div className="mt-3 grid gap-3">
            {policyFields.map((field) => (
              <AdminField key={field.key} label={field.label} hint={field.hint}>
                <textarea
                  rows={4}
                  value={draft[field.key]}
                  onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })}
                  className="field resize-y leading-relaxed"
                />
              </AdminField>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title="Storefront preview" subtitle="This is how the contact card will read on the Contact page.">
        <div className="rounded-2xl border border-line bg-sand p-5">
          <p className="font-display text-xl font-semibold text-plum">Babycon</p>
          <p className="mt-1 text-xs text-mauve">Gentle beginnings, thoughtfully made.</p>
          <ul className="mt-4 space-y-2.5 text-[12px] text-navy/80">
            <li className="flex items-center gap-2"><span className="text-cerulean">✉</span>{draft.email || "Email"}</li>
            <li className="flex items-center gap-2"><span className="text-cerulean">✆</span>{draft.phone || "Phone"}</li>
            <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-3.5 shrink-0 text-cerulean" />{draft.address || "Address"}</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {draft.whatsapp ? <a href={draft.whatsapp} target="_blank" rel="noreferrer" className="btn btn-cerulean h-8 px-3 text-[10px]">WhatsApp</a> : null}
            {draft.instagram ? <a href={draft.instagram} target="_blank" rel="noreferrer" className="btn btn-outline h-8 px-3 text-[10px]"><AtSign className="size-3" /> Instagram</a> : null}
            {draft.facebook ? <a href={draft.facebook} target="_blank" rel="noreferrer" className="btn btn-outline h-8 px-3 text-[10px]"><ExternalLink className="size-3" /> Facebook</a> : null}
            {draft.googleReviewUrl ? <a href={draft.googleReviewUrl} target="_blank" rel="noreferrer" className="btn btn-outline h-8 px-3 text-[10px]"><ExternalLink className="size-3" /> Google review</a> : null}
          </div>
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

export function CollectionsSection({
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
  const collections = catalog.collections ?? [];

  function addCollection() {
    const collection: Collection = {
      id: uid("col"),
      name: "New collection",
      slug: `new-collection-${Date.now().toString(36).slice(-4)}`,
      eyebrow: "Collection",
      description: "",
      image: "/images/reference/cat-baby-clothing.webp",
      videoUrl: null,
      sortOrder: collections.length,
      isFeatured: false,
    };
    update((next) => {
      next.collections = [...(next.collections ?? []), collection];
    });
    notify("Collection added");
  }

  function saveCollection(nextCollection: Collection) {
    update((next) => {
      next.collections = (next.collections ?? []).map((item) => (item.id === nextCollection.id ? nextCollection : item));
    });
    notify("Collection saved");
  }

  function move(index: number, direction: -1 | 1) {
    update((next) => {
      const list = [...(next.collections ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      next.collections = list.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex }));
    });
  }

  return (
    <Panel
      title="Collections"
      subtitle="Collections group products for storefront pages. Edit the collections already used by your products here."
      action={
        <button type="button" onClick={addCollection} className="btn btn-primary h-9 px-4 text-[11px]">
          <Plus className="size-3.5" /> Add collection
        </button>
      }
    >
      {collections.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {collections.map((collection, index) => (
            <CollectionCard
              key={collection.id}
              collection={collection}
              index={index}
              total={collections.length}
              onSave={saveCollection}
              onMove={move}
              onDelete={() =>
                onDelete("collection", collection.name, collection, (next) => {
                  next.collections = (next.collections ?? []).filter((item) => item.id !== collection.id);
                })
              }
              upload={upload}
              displayUrl={displayUrl}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-line p-5 text-center text-xs text-mauve">No collections yet. Add one to group products.</p>
      )}
    </Panel>
  );
}

function CollectionCard({
  collection,
  index,
  total,
  onSave,
  onMove,
  onDelete,
  upload,
  displayUrl,
}: {
  collection: Collection;
  index: number;
  total: number;
  onSave: (collection: Collection) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: () => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
}) {
  const [draft, setDraft] = useState<Collection>(collection);
  useEffect(() => setDraft(collection), [collection]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(collection);

  return (
    <div className="flex flex-col rounded-2xl border border-line bg-sand p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-mauve">
          <FolderTree className="size-3.5 text-berry" /> Collection {index + 1}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label="Move collection up" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label="Move collection down" className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30">
            <ArrowDown className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label="Delete collection" className="rounded-lg border border-berry/30 bg-white p-1.5 text-berry hover:bg-berry/10">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="relative mt-3 aspect-[4/3] overflow-hidden rounded-xl border border-line bg-white">
        {draft.image ? <img src={displayUrl(draft.image)} alt={draft.name} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-mauve"><ImageIcon className="size-5" /></span>}
      </div>

      <div className="mt-3 grid gap-3">
        <AdminField label="Name">
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Slug">
          <input value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Eyebrow">
          <input value={draft.eyebrow ?? ""} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })} className={fieldClass} />
        </AdminField>
        <AdminField label="Description">
          <textarea value={draft.description ?? ""} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={2} className="field" />
        </AdminField>
        <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[11px] font-semibold text-navy">
          <input type="checkbox" checked={Boolean(draft.isFeatured)} onChange={(event) => setDraft({ ...draft, isFeatured: event.target.checked })} className="size-4 accent-berry" />
          Featured collection
        </label>
      </div>

      <div className="mt-3">
        <ImageUploader
          label="Collection image"
          value={draft.image ? [draft.image] : []}
          onChange={(next) => setDraft({ ...draft, image: next[0] ?? null })}
          upload={upload}
          displayUrl={displayUrl}
          multiple={false}
          compact
          hint="Used on collection cards and pages."
        />
      </div>

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={() => onSave(draft)} disabled={!dirty} className="btn btn-primary h-9 px-4 text-[11px] disabled:opacity-40">
          <Check className="size-3.5" /> Save
        </button>
      </div>
    </div>
  );
}

// Re-exported so the console can reference the upload type from one place.
export type { AgeGroup };

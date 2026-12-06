import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Package,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { CatalogData, CatalogProduct, TrashKind } from "../../lib/catalog-store";
import {
  buildVariantStock,
  parseVariantKey,
  spreadStock,
  syncVariantStock,
  variantCombos,
  variantKey,
  variantStockTotal,
  zeroVariantStock,
} from "../../lib/variants";
import { AdminField, ImageUploader, NEW_IN_BADGE, Panel, Toggle, isNewIn, money, uid, uniqueSlug, withNewIn } from "./shared";
import type { DisplayFn, UploadFn } from "./shared";

type Mutator = (mutate: (draft: CatalogData) => void) => void;

export function ProductsSection({
  catalog,
  search,
  update,
  onDelete,
  upload,
  displayUrl,
  notify,
}: {
  catalog: CatalogData;
  search: string;
  update: Mutator;
  onDelete: (kind: TrashKind, label: string, data: unknown, remove: (draft: CatalogData) => void) => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
  notify: (message: string) => void;
}) {
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return catalog.products;
    return catalog.products.filter((product) =>
      [product.name, product.slug, product.category.name, product.sku, ...(product.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [catalog.products, search]);

  function startNew() {
    const category = catalog.categories[0] ?? { id: "uncategorised", name: "Uncategorised", slug: "uncategorised" };
    setCreating(true);
    setEditing({
      id: uid("prod"),
      name: "",
      slug: "",
      description: "",
      shortDescription: null,
      price: 0,
      compareAtPrice: null,
      sku: `BC-${Date.now().toString().slice(-4)}`,
      stock: 0,
      variantStock: undefined,
      category: { id: category.id, name: category.name, slug: category.slug },
      collections: [],
      images: [],
      sizes: [],
      colors: [],
      fabric: null,
      care: null,
      badges: [],
      tags: [],
      relatedSlugs: [],
      isFeatured: false,
      isTopSelling: false,
      returnsPolicy: null,
      rating: 5,
      reviewCount: 0,
      soldCount: 0,
      createdAt: new Date().toISOString(),
      reviews: [],
    });
  }

  function saveProduct(product: CatalogProduct) {
    const name = product.name.trim() || "Untitled product";
    const shortDescription = product.shortDescription?.trim() || null;
    const compareAtPrice =
      product.compareAtPrice && product.compareAtPrice > product.price ? product.compareAtPrice : null;
    const badges = withNewIn(product.badges, isNewIn(product.badges));
    const stockState = syncVariantStock({
      stock: product.stock,
      sizes: product.sizes,
      colors: product.colors,
      variantStock: product.variantStock,
    });
    const slug = uniqueSlug(
      catalog.products.filter((item) => item.id !== product.id).map((item) => item.slug),
      product.slug || name,
      "product",
    );
    const next: CatalogProduct = {
      ...product,
      name,
      slug,
      shortDescription,
      description: product.description?.trim() || shortDescription || name,
      compareAtPrice,
      badges,
      variantStock: stockState.variantStock,
      stock: stockState.stock,
      isFeatured: isNewIn(badges),
      images: product.images.map((image) => ({
        url: image.url,
        altText: image.altText || name,
      })),
    };
    update((draft) => {
      const exists = draft.products.some((item) => item.id === next.id);
      draft.products = exists
        ? draft.products.map((item) => (item.id === next.id ? next : item))
        : [next, ...draft.products];
    });
    setEditing(null);
    setCreating(false);
    notify(creating ? "Product added to the storefront" : "Product saved");
  }

  function quickToggleTopSelling(product: CatalogProduct) {
    update((draft) => {
      draft.products = draft.products.map((item) =>
        item.id === product.id ? { ...item, isTopSelling: !item.isTopSelling } : item,
      );
    });
    notify(product.isTopSelling ? "Removed from top selling" : "Added to top selling");
  }

  function quickToggleStock(product: CatalogProduct) {
    const inStock = product.stock > 0;
    update((draft) => {
      draft.products = draft.products.map((item) => {
        if (item.id !== product.id) return item;
        if (inStock) {
          return {
            ...item,
            variantStock: zeroVariantStock(item.variantStock),
            stock: 0,
          };
        }
        const variantStock = item.variantStock
          ? spreadStock(12, item.sizes, item.colors)
          : buildVariantStock(undefined, item.sizes, item.colors, 12);
        return {
          ...item,
          variantStock,
          stock: variantStock ? variantStockTotal(variantStock) : 12,
        };
      });
    });
    notify(inStock ? "Marked out of stock" : "Marked in stock");
  }

  return (
    <div className="space-y-5">
      {creating && editing ? (
        <ProductEditor
          product={editing}
          catalog={catalog}
          creating={creating}
          onChange={setEditing}
          onCancel={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSave={saveProduct}
          upload={upload}
          displayUrl={displayUrl}
        />
      ) : null}

      <Panel
        title="Products"
        subtitle={`${catalog.products.length} product${catalog.products.length === 1 ? "" : "s"} in the catalog. Every flag here drives a storefront section.`}
        action={
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-blush px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-berry sm:inline-flex">
              {filtered.length} shown
            </span>
            <button type="button" onClick={startNew} className="btn btn-primary h-9 px-4 text-[11px]">
              <Plus className="size-3.5" /> Add product
            </button>
          </div>
        }
      >
        {filtered.length ? (
          <div className="divide-y divide-line">
            {filtered.map((product) =>
              !creating && editing?.id === product.id ? (
                <div key={product.id} className="py-4">
                  <ProductEditor
                    product={editing ?? product}
                    catalog={catalog}
                    creating={false}
                    onChange={setEditing}
                    onCancel={() => {
                      setEditing(null);
                      setCreating(false);
                    }}
                    onSave={saveProduct}
                    upload={upload}
                    displayUrl={displayUrl}
                  />
                </div>
              ) : (
              <div key={product.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-sand">
                  {product.images[0] ? (
                    <img src={displayUrl(product.images[0].url)} alt={product.name} className="size-full object-cover" />
                  ) : (
                    <ImageIcon className="size-4 text-mauve" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-[13px] font-semibold text-navy">{product.name || "Untitled product"}</p>
                    {isNewIn(product.badges) ? <span className="rounded-full bg-berry/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-berry">New in</span> : null}
                    {product.isTopSelling ? <span className="rounded-full bg-[#fff3da] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#a86b00]">Top selling</span> : null}
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${product.stock > 0 ? "bg-cerulean/10 text-cerulean" : "bg-berry/10 text-berry"}`}>
                      {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-mauve">
                    {product.category.name} · {money.format(product.price)}
                    {product.compareAtPrice ? ` · was ${money.format(product.compareAtPrice)}` : ""} · {product.sizes.length} sizes · {product.collections.length} collections
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-mauve/80">/{product.slug}</p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={() => quickToggleStock(product)} title="Toggle stock" aria-label={`Toggle stock for ${product.name}`} className={`rounded-lg border p-1.5 ${product.stock > 0 ? "border-cerulean/30 text-cerulean" : "border-line text-mauve"} hover:bg-blush`}>
                    <BadgeCheck className="size-3.5" />
                  </button>
                  <button type="button" onClick={() => quickToggleTopSelling(product)} title="Toggle top selling" aria-label={`Toggle top selling for ${product.name}`} className={`rounded-lg border p-1.5 ${product.isTopSelling ? "border-[#a86b00]/30 bg-[#fff3da] text-[#a86b00]" : "border-line text-mauve"} hover:bg-blush`}>
                    <Star className="size-3.5" />
                  </button>
                  <button type="button" onClick={() => { setCreating(false); setEditing(product); }} aria-label={`Edit ${product.name}`} className="rounded-lg border border-line p-1.5 text-navy hover:bg-blush">
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDelete("product", product.name || "Untitled product", product, (draft) => {
                        draft.products = draft.products.filter((item) => item.id !== product.id);
                      })
                    }
                    aria-label={`Delete ${product.name}`}
                    className="rounded-lg border border-berry/30 p-1.5 text-berry hover:bg-berry/10"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line p-10 text-center">
            <Package className="mx-auto size-7 text-mauve" />
            <p className="mt-2 text-sm font-semibold text-navy">{catalog.products.length ? "No products match your search" : "No products yet"}</p>
            <p className="mt-1 text-xs text-mauve">{catalog.products.length ? "Try a different search." : "Add your first product to fill the storefront."}</p>
            {!catalog.products.length ? (
              <button type="button" onClick={startNew} className="btn btn-primary mt-4 h-9 px-4 text-[11px]">
                <Plus className="size-3.5" /> Add product
              </button>
            ) : null}
          </div>
        )}
      </Panel>
    </div>
  );
}

function ProductEditor({
  product,
  catalog,
  creating,
  onChange,
  onCancel,
  onSave,
  upload,
  displayUrl,
}: {
  product: CatalogProduct;
  catalog: CatalogData;
  creating: boolean;
  onChange: (product: CatalogProduct) => void;
  onCancel: () => void;
  onSave: (product: CatalogProduct) => void;
  upload: UploadFn;
  displayUrl: DisplayFn;
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [colourDraft, setColourDraft] = useState("");
  const [fillCount, setFillCount] = useState("5");
  const [error, setError] = useState("");
  const variants = buildVariantStock(
    product.variantStock,
    product.sizes,
    product.colors,
    product.stock,
  );
  const usesVariants = product.sizes.length > 0 || product.colors.length > 0;
  const totalStock = variants ? variantStockTotal(variants) : product.stock;
  const inStock = totalStock > 0;
  const newIn = isNewIn(product.badges);
  const ageLabels = catalog.ageGroups.map((group) => group.label);

  useEffect(() => {
    setError("");
  }, [product.id]);

  function set<K extends keyof CatalogProduct>(key: K, value: CatalogProduct[K]) {
    onChange({ ...product, [key]: value });
  }

  function setBadges(next: boolean) {
    onChange({ ...product, badges: withNewIn(product.badges, next), isFeatured: next });
  }

  function toggleSize(label: string) {
    set("sizes", product.sizes.includes(label) ? product.sizes.filter((size) => size !== label) : [...product.sizes, label]);
  }

  function toggleStock(value: boolean) {
    if (usesVariants) {
      const next = value
        ? spreadStock(12, product.sizes, product.colors)
        : zeroVariantStock(variants);
      onChange({
        ...product,
        variantStock: next,
        stock: next ? variantStockTotal(next) : 0,
      });
      return;
    }
    onChange({ ...product, stock: value ? Math.max(1, product.stock) : 0 });
  }

  function setVariant(size: string, color: string, value: number) {
    const next = { ...(variants ?? {}) };
    next[variantKey(size, color)] = Math.max(0, Math.floor(Number(value) || 0));
    onChange({ ...product, variantStock: next, stock: variantStockTotal(next) });
  }

  function fillVariants(value: number) {
    const count = Math.max(0, Math.floor(Number(value) || 0));
    const next = Object.fromEntries(
      variantCombos(product.sizes, product.colors).map((combo) => [combo.key, count]),
    );
    onChange({ ...product, variantStock: next, stock: variantStockTotal(next) });
  }

  function addColour() {
    const value = colourDraft.trim();
    if (!value) return;
    if (!product.colors.some((color) => color.toLowerCase() === value.toLowerCase())) {
      let variantStock = product.variantStock;
      // Adding the first colour migrates the single "size-only" stock rows so
      // existing quantities are not silently zeroed.
      if (!product.colors.length && variantStock) {
        const next: Record<string, number> = {};
        for (const [key, count] of Object.entries(variantStock)) {
          const { size } = parseVariantKey(key);
          const target = variantKey(size, value);
          next[target] = (next[target] ?? 0) + count;
        }
        variantStock = next;
      }
      onChange({
        ...product,
        colors: [...product.colors, value],
        variantStock,
        stock: variantStock ? variantStockTotal(variantStock) : product.stock,
      });
    }
    setColourDraft("");
  }

  function removeColour(color: string) {
    const colors = product.colors.filter((item) => item !== color);
    let variantStock = product.variantStock;
    // Removing the last colour folds the per-colour rows back into single
    // size-only rows so the totals stay intact.
    if (!colors.length && variantStock) {
      const next: Record<string, number> = {};
      for (const [key, count] of Object.entries(variantStock)) {
        const { size } = parseVariantKey(key);
        const target = variantKey(size, "");
        next[target] = (next[target] ?? 0) + count;
      }
      variantStock = next;
    }
    onChange({
      ...product,
      colors,
      variantStock,
      stock: variantStock ? variantStockTotal(variantStock) : product.stock,
    });
  }

  function toggleCollection(collection: { name: string; slug: string }) {
    const exists = product.collections.some((item) => item.slug === collection.slug);
    set(
      "collections",
      exists
        ? product.collections.filter((item) => item.slug !== collection.slug)
        : [...product.collections, collection],
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!product.name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (!product.images.length) {
      setError("Add at least one product image.");
      return;
    }
    if (!product.price || product.price <= 0) {
      setError("Enter a price greater than zero.");
      return;
    }
    onSave(product);
  }

  function addImageUrl() {
    const value = imageUrl.trim();
    if (!value) return;
    set("images", [...product.images, { url: value, altText: product.name }]);
    setImageUrl("");
  }

  return (
    <Panel
      title={creating ? "Add product" : `Edit ${product.name || "product"}`}
      subtitle="Name, colour and size stock, New in badge, sizes, pricing, collections, top selling, fabric, care, returns and images."
      action={
        <button type="button" onClick={onCancel} className="flex size-8 items-center justify-center rounded-full border border-line text-mauve hover:bg-blush hover:text-berry" aria-label="Close editor">
          <X className="size-4" />
        </button>
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <AdminField label="Product name *">
              <input value={product.name} onChange={(event) => set("name", event.target.value)} className="field h-10" placeholder="Helloworld 3 pcs set" />
            </AdminField>
            <AdminField label="Short description">
              <textarea value={product.shortDescription ?? ""} onChange={(event) => set("shortDescription", event.target.value || null)} rows={2} className="field" placeholder="A soft little set for everyday moments." />
            </AdminField>
            <AdminField label="Full description">
              <textarea value={product.description} onChange={(event) => set("description", event.target.value)} rows={4} className="field" placeholder="Describe the product, fabric and fit." />
            </AdminField>
            <div className="grid gap-3 sm:grid-cols-2">
              <AdminField label="Price *">
                <input type="number" min={0} value={product.price || ""} onChange={(event) => set("price", Number(event.target.value) || 0)} className="field h-10" placeholder="1200" />
              </AdminField>
              <AdminField label="Compare at price">
                <input type="number" min={0} value={product.compareAtPrice ?? ""} onChange={(event) => set("compareAtPrice", Number(event.target.value) || null)} className="field h-10" placeholder="1800" />
              </AdminField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <AdminField label="Category">
                <select
                  value={product.category.slug}
                  onChange={(event) => {
                    const category = catalog.categories.find((item) => item.slug === event.target.value);
                    if (category) set("category", { id: category.id, name: category.name, slug: category.slug });
                  }}
                  className="field h-10"
                >
                  {catalog.categories.map((category) => (
                    <option key={category.id} value={category.slug}>{category.name}</option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="SKU">
                <input value={product.sku} onChange={(event) => set("sku", event.target.value)} className="field h-10" placeholder="BC-0001" />
              </AdminField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <AdminField label="Fabric">
                <textarea value={product.fabric ?? ""} onChange={(event) => set("fabric", event.target.value || null)} rows={2} className="field" placeholder="100% cotton muslin" />
              </AdminField>
              <AdminField label="Care">
                <textarea value={product.care ?? ""} onChange={(event) => set("care", event.target.value || null)} rows={2} className="field" placeholder="Machine wash cold" />
              </AdminField>
              <AdminField label="Returns policy" className="sm:col-span-2 xl:col-span-1">
                <textarea value={product.returnsPolicy ?? ""} onChange={(event) => set("returnsPolicy", event.target.value || null)} rows={2} className="field" placeholder="7-day easy replacement..." />
              </AdminField>
            </div>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Toggle checked={inStock} onChange={toggleStock} label={inStock ? "In stock" : "Out of stock"} hint="Driven by the colour and size counts below" />
              <Toggle checked={newIn} onChange={setBadges} label="New in badge" hint="Adds the product to the New In list and count" />
              <Toggle checked={Boolean(product.isTopSelling)} onChange={(value) => set("isTopSelling", value)} label="Top selling" hint="Shows this product in the top-selling row" />
            </div>

            {usesVariants ? (
              <div className="rounded-2xl border border-line bg-sand p-2.5 sm:p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">Stock by colour &amp; size</p>
                    <p className="text-[10px] leading-relaxed text-mauve">Each cell is the number of pieces ready to ship. When every cell reaches 0 the product is automatically out of stock on the storefront.</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${totalStock > 0 ? "bg-cerulean/10 text-cerulean" : "bg-berry/10 text-berry"}`}>
                    {totalStock > 0 ? `${totalStock} total` : "Out of stock"}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[10px] font-semibold text-navy/70">Set all to</span>
                  <input type="number" min={0} value={fillCount} onChange={(event) => setFillCount(event.target.value)} className="field h-8 w-16 text-center text-[11px]" />
                  <button type="button" onClick={() => fillVariants(Number(fillCount) || 0)} className="btn btn-outline h-8 px-2.5 text-[10px]">Apply</button>
                  <button type="button" onClick={() => fillVariants(0)} className="btn btn-outline h-8 px-2.5 text-[10px]">Clear</button>
                </div>
                <div className="-mx-0.5 mt-3 overflow-x-auto pb-1">
                  <table className="w-full min-w-[260px] border-separate border-spacing-0 text-[10px] sm:text-[11px]">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-[1] bg-sand px-1.5 py-1.5 text-left text-[9px] font-bold uppercase tracking-[0.08em] text-mauve sm:px-2 sm:text-[10px]">Size</th>
                        {(product.colors.length ? product.colors : ["Stock"]).map((color) => (
                          <th key={color} className="px-1 py-1.5 text-center text-[9px] font-bold uppercase tracking-[0.06em] text-mauve sm:px-2 sm:text-[10px]">{color}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(product.sizes.length ? product.sizes : ["One size"]).map((sizeLabel) => {
                        const size = product.sizes.length ? sizeLabel : "";
                        return (
                          <tr key={sizeLabel}>
                            <th className="sticky left-0 z-[1] bg-sand px-1.5 py-1 text-left text-[10px] font-semibold text-navy sm:px-2 sm:text-[11px]">{sizeLabel}</th>
                            {(product.colors.length ? product.colors : [""]).map((color) => (
                              <td key={`${size}-${color}`} className="px-0.5 py-1 text-center sm:px-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={variants?.[variantKey(size, color)] ?? 0}
                                  onChange={(event) => setVariant(size, color, Number(event.target.value))}
                                  className="field h-8 w-14 px-1 text-center text-[11px] sm:w-16 sm:px-2"
                                  aria-label={`${sizeLabel} ${color || "stock"}`}
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <AdminField label="Stock quantity">
                <input type="number" min={0} value={product.stock} onChange={(event) => set("stock", Math.max(0, Number(event.target.value) || 0))} className="field h-10" />
              </AdminField>
            )}

            <div className="rounded-2xl border border-line bg-sand p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">Sizes (from Shop by age)</p>
              <p className="text-[10px] text-mauve">The checklist is generated from your age-circle labels.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ageLabels.map((label) => {
                  const checked = product.sizes.includes(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleSize(label)}
                      aria-pressed={checked}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                        checked ? "border-berry bg-berry text-white" : "border-line bg-white text-navy/70 hover:border-berry/40"
                      }`}
                    >
                      {checked ? <Check className="size-3" /> : null}
                      {label}
                    </button>
                  );
                })}
                {!ageLabels.length ? <p className="text-[10px] text-mauve">Add age circles first to create a size checklist.</p> : null}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-sand p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">Colours</p>
              <p className="text-[10px] text-mauve">Add every colour that has its own stock count. Leave empty for a single stock row.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {product.colors.map((color) => (
                  <span key={color} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-navy">
                    {color}
                    <button type="button" onClick={() => removeColour(color)} aria-label={`Remove ${color}`} className="text-mauve hover:text-berry">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {!product.colors.length ? <span className="text-[10px] text-mauve">No colours yet — the product uses one stock row.</span> : null}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={colourDraft}
                  onChange={(event) => setColourDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addColour();
                    }
                  }}
                  placeholder="Red, Blue, Mint…"
                  className="field h-9 flex-1"
                />
                <button type="button" onClick={addColour} className="btn btn-outline h-9 px-3 text-[10px]">Add</button>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-sand p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">Collections</p>
              <p className="text-[10px] text-mauve">Pick the collections this product belongs to.</p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {catalog.collections.map((collection) => {
                  const checked = product.collections.some((item) => item.slug === collection.slug);
                  return (
                    <label key={collection.slug} className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-navy/80">
                      <input type="checkbox" checked={checked} onChange={() => toggleCollection({ name: collection.name, slug: collection.slug })} className="accent-berry" />
                      {collection.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>



        <div className="space-y-3">
          <ImageUploader
            label="Product images"
            value={product.images.map((image) => image.url)}
            onChange={(next) => set("images", next.map((url, index) => ({ url, altText: product.images[index]?.altText ?? product.name })))}
            upload={upload}
            displayUrl={displayUrl}
            multiple
            hint="Upload one or many images at once. Every image type is accepted. The first image is the cover."
          />
          <div className="rounded-2xl border border-line bg-sand p-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">Add image by URL (optional)</p>
            <div className="mt-2 flex gap-2">
              <input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="/images/products/... or https://..." className="field h-9 flex-1" />
              <button type="button" onClick={addImageUrl} className="btn btn-outline h-9 px-3 text-[10px]">Add URL</button>
            </div>
            <p className="mt-2 text-[10px] text-mauve">Paste a link or use the uploader above — both work.</p>
          </div>
        </div>

        <button type="button" onClick={() => setShowAdvanced((value) => !value)} className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-berry">
          {showAdvanced ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />} {showAdvanced ? "Hide" : "Show"} advanced details
        </button>

        {showAdvanced ? (
          <div className="grid gap-3 rounded-2xl border border-line bg-sand p-3 sm:grid-cols-3">
            <AdminField label="Tags (comma separated)">
              <input value={(product.tags ?? []).join(", ")} onChange={(event) => set("tags", event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} className="field h-9" />
            </AdminField>
            <AdminField label="Slug">
              <input value={product.slug} onChange={(event) => set("slug", event.target.value)} className="field h-9" placeholder={uniqueSlug([], product.name || "product", "product")} />
            </AdminField>
            <AdminField label="Rating">
              <input type="number" step="0.1" min={0} max={5} value={product.rating} onChange={(event) => set("rating", Number(event.target.value) || 0)} className="field h-9" />
            </AdminField>
            <AdminField label="Reviews count">
              <input type="number" min={0} value={product.reviewCount} onChange={(event) => set("reviewCount", Number(event.target.value) || 0)} className="field h-9" />
            </AdminField>
            <AdminField label="Sold count">
              <input type="number" min={0} value={product.soldCount} onChange={(event) => set("soldCount", Number(event.target.value) || 0)} className="field h-9" />
            </AdminField>
          </div>
        ) : null}

        {error ? <p className="rounded-xl bg-berry/10 px-3 py-2 text-[11px] font-semibold text-berry">{error}</p> : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-[10px] text-mauve">
            Saving publishes to the storefront immediately. New in badge: <strong>{NEW_IN_BADGE}</strong>.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="btn btn-outline h-10 px-4 text-[11px]">Cancel</button>
            <button type="submit" className="btn btn-primary h-10 px-5 text-[11px]">
              <Save className="size-3.5" /> {creating ? "Publish product" : "Save product"}
            </button>
          </div>
        </div>
      </form>
    </Panel>
  );
}

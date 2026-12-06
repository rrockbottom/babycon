import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import type { Category, Collection, ProductList } from "../types";
import { ProductCard } from "../components/ProductCard";
import { Doodle } from "../components/Doodles";
import { useCatalogVersion, useShippingConfig } from "../lib/catalog-store";
import { shippingShortLabel } from "../lib/commerce";

const sorts = [
  { value: "", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
];

const priceBands = [
  { label: "Under ₹500", min: "", max: "500" },
  { label: "₹500 – ₹999", min: "500", max: "999" },
  { label: "₹1,000 – ₹1,999", min: "1000", max: "1999" },
  { label: "₹2,000 & above", min: "2000", max: "" },
];

export function Shop() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<ProductList | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const catalogVersion = useCatalogVersion();
  const shipping = useShippingConfig();

  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const collection = params.get("collection") ?? "";
  const sort = params.get("sort") ?? "";
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const page = Number(params.get("page") ?? 1);

  useEffect(() => {
    api<Category[]>("/api/categories").then(setCategories).catch(() => undefined);
    api<Collection[]>("/api/collections")
      .then((items) => setCollections(items.filter((item) => item.slug !== "special-offers")))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    if (collection) query.set("collection", collection);
    if (sort) query.set("sort", sort);
    if (min) query.set("min", min);
    if (max) query.set("max", max);
    query.set("page", String(page));
    api<ProductList>(`/api/products?${query}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [q, category, collection, sort, min, max, page, catalogVersion]);

  const patch = (next: Record<string, string>) => {
    const query = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    query.delete("page");
    setParams(query);
  };

  const activeCategory = useMemo(() => categories.find((item) => item.slug === category), [categories, category]);
  const activeCollection = useMemo(() => collections.find((item) => item.slug === collection), [collections, collection]);
  const heading = q ? `Results for “${q}”` : activeCategory?.name ?? activeCollection?.name ?? "All soft things";

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-[linear-gradient(180deg,#f8c8dc,#ffffff)]">
        <Doodle name="sparkle" className="doodle-float right-8 top-10 size-8 opacity-80 sm:right-20 sm:size-10" />
        <Doodle name="squiggle" className="bottom-8 right-28 hidden size-8 sm:block" />
        <div className="container-x py-10 sm:py-14">
          <nav className="flex items-center gap-1.5 text-[11px] text-mauve">
            <Link to="/" className="transition hover:text-berry">
              Home
            </Link>
            <span>/</span>
            <span className="text-navy/70">Shop</span>
          </nav>
          <span className="section-kicker mt-4">The shop</span>
          <h1 className="mt-3 max-w-2xl text-[34px] leading-tight text-navy sm:text-[46px]">{heading}</h1>
          <p className="mt-2 max-w-xl text-sm text-mauve">
            {data?.total ?? 0} pieces across muslin, gentle cotton and everyday newborn layers.
          </p>
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-[40px] border border-line bg-white px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-cerulean">
            <Sparkles className="size-3.5" /> {shippingShortLabel(shipping)}
          </span>
        </div>
      </section>

      <div className="sticky top-16 z-20 border-b border-line bg-white/95 backdrop-blur sm:top-[104px]">
        <div className="container-x no-scrollbar flex items-center gap-2 overflow-x-auto py-3">
          <button
            onClick={() => patch({ category: "", collection: "" })}
            className={`shrink-0 rounded-full border px-4 py-2 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
              !category && !collection
                ? "border-berry bg-berry text-white"
                : "border-line bg-white text-navy/70 hover:border-berry/40 hover:text-berry"
            }`}
          >
            All
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              onClick={() => patch({ category: item.slug, collection: "" })}
              className={`shrink-0 rounded-full border px-4 py-2 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
                category === item.slug
                  ? "border-berry bg-berry text-white"
                  : "border-line bg-white text-navy/70 hover:border-berry/40 hover:text-berry"
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      <div className="container-x py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-40 space-y-6">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-navy">
                  <SlidersHorizontal className="size-3.5 text-cerulean" /> Filters
                </p>
                {(category || collection || min || max || q) && (
                  <Link to="/shop" className="text-[11px] text-mauve underline hover:text-berry">
                    Clear
                  </Link>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mauve">Collection</p>
                <ul className="mt-2 space-y-1">
                  <li>
                    <button onClick={() => patch({ collection: "" })} className={`w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition ${!collection ? "bg-blush font-semibold text-berry" : "text-navy/65 hover:bg-blush/60"}`}>
                      All collections
                    </button>
                  </li>
                  {collections.map((item) => (
                    <li key={item.id}>
                      <button onClick={() => patch({ collection: item.slug })} className={`w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition ${collection === item.slug ? "bg-blush font-semibold text-berry" : "text-navy/65 hover:bg-blush/60"}`}>
                        {item.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mauve">Price</p>
                <ul className="mt-2 space-y-1">
                  <li>
                    <button onClick={() => patch({ min: "", max: "" })} className={`w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition ${!min && !max ? "bg-blush font-semibold text-berry" : "text-navy/65 hover:bg-blush/60"}`}>
                      Any price
                    </button>
                  </li>
                  {priceBands.map((band) => (
                    <li key={band.label}>
                      <button onClick={() => patch({ min: band.min, max: band.max })} className={`w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition ${min === band.min && max === band.max ? "bg-blush font-semibold text-berry" : "text-navy/65 hover:bg-blush/60"}`}>
                        {band.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
              <p className="text-xs text-mauve">
                Showing <span className="font-semibold text-navy">{data?.items.length ?? 0}</span> of {data?.total ?? 0}
              </p>
              <label className="flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-[11px] font-semibold">
                <span className="text-mauve">Sort</span>
                <select
                  value={sort}
                  onChange={(event) => patch({ sort: event.target.value })}
                  className="bg-transparent text-[11px] font-bold text-navy outline-none"
                >
                  {sorts.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="animate-pulse">
                    <div className="aspect-square rounded-2xl bg-sand" />
                    <div className="mt-3 h-3 w-2/3 rounded bg-sand" />
                    <div className="mt-2 h-3 w-1/3 rounded bg-sand" />
                  </div>
                ))}
              </div>
            ) : data && data.items.length > 0 ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-line bg-sand p-10 text-center">
                <p className="font-display text-2xl text-navy">Nothing here yet</p>
                <p className="mt-1 text-sm text-mauve">Try another category or clear your filters.</p>
                <Link to="/shop" className="btn btn-primary mt-5">Shop all</Link>
              </div>
            )}

            {data && data.pages > 1 && (
              <nav className="mt-12 flex items-center justify-center gap-1.5">
                {Array.from({ length: data.pages }, (_, index) => index + 1).map((number) => (
                  <button
                    key={number}
                    onClick={() => {
                      const query = new URLSearchParams(params);
                      query.set("page", String(number));
                      setParams(query);
                    }}
                    className={`flex size-9 items-center justify-center rounded-full text-sm font-semibold transition ${
                      number === data.page ? "bg-berry text-white" : "border border-line bg-white text-navy/70 hover:border-berry/40 hover:text-berry"
                    }`}
                  >
                    {number}
                  </button>
                ))}
              </nav>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

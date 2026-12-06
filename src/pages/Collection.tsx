import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api } from "../lib/api";
import { assetUrl } from "../lib/assets";
import type { Collection as CollectionType, ProductList } from "../types";
import { ProductCard } from "../components/ProductCard";
import { Doodle } from "../components/Doodles";
import { useCatalogVersion } from "../lib/catalog-store";

export function Collection() {
  const { slug = "" } = useParams();
  const [collection, setCollection] = useState<CollectionType | null>(null);
  const [data, setData] = useState<ProductList | null>(null);
  const [missing, setMissing] = useState(false);
  const catalogVersion = useCatalogVersion();

  useEffect(() => {
    setMissing(false);
    setCollection(null);
    setData(null);
    api<CollectionType>(`/api/collections/${slug}`)
      .then(setCollection)
      .catch(() => setMissing(true));
    api<ProductList>(`/api/products?collection=${slug}&limit=48`)
      .then(setData)
      .catch(() => undefined);
  }, [slug, catalogVersion]);

  if (missing || slug === "special-offers") {
    return (
      <div className="container-x py-20 text-center">
        <p className="font-display text-3xl text-navy">This collection has moved</p>
        <Link to="/shop" className="btn btn-primary mt-5">
          Shop all
        </Link>
      </div>
    );
  }

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-[linear-gradient(180deg,#f8c8dc,#ffffff)]">
        <Doodle name="cloud" className="doodle-float right-8 top-8 size-9 opacity-70 sm:right-24 sm:size-12" />
        <Doodle name="heart" className="right-28 top-28 hidden size-6 sm:block" />
        <div className="container-x grid grid-cols-1 items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="min-w-0">
            <nav className="flex items-center gap-1.5 text-[11px] text-mauve">
              <Link to="/" className="transition hover:text-berry">
                Home
              </Link>
              <span>/</span>
              <Link to="/shop" className="transition hover:text-berry">
                Shop
              </Link>
              <span>/</span>
              <span className="line-clamp-1 text-navy/70">{collection?.name ?? "Collection"}</span>
            </nav>
            <span className="section-kicker mt-4">{collection?.eyebrow ?? "Collection"}</span>
            <h1 className="mt-3 max-w-2xl text-[34px] leading-tight text-navy sm:text-[46px]">
              {collection?.name ?? "Loading…"}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-mauve sm:text-base">{collection?.description}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to={`/shop?collection=${slug}`} className="btn btn-primary">
                Shop the edit <ArrowRight className="size-4" />
              </Link>
              <span className="text-xs font-semibold text-mauve">{data?.total ?? 0} pieces</span>
            </div>
          </div>
          {collection?.image ? (
            <div className="relative mx-auto w-full min-w-0 max-w-md overflow-hidden rounded-[28px] bg-blush">
              <div className="aspect-[4/3]">
                <img
                  src={assetUrl(collection.image)}
                  alt={collection.name}
                  className="size-full object-cover"
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <div className="container-x py-10">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
          <p className="font-display text-[17px] font-medium text-navy">In this collection</p>
          <Link to={`/shop?collection=${slug}`} className="text-[11px] font-bold uppercase tracking-[0.14em] text-plum transition hover:text-berry">
            Open in shop
          </Link>
        </div>
        {data && data.items.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {data.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-square rounded-2xl bg-sand" />
                <div className="mt-3 h-3 w-2/3 rounded bg-sand" />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

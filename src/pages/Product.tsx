import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  BadgeCheck,
  ChevronDown,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import { api, discount, money } from "../lib/api";
import { assetUrl, responsiveSrcSet } from "../lib/assets";
import { useShop } from "../store/shop";
import type { ProductDetail } from "../types";
import { ProductCard } from "../components/ProductCard";
import { Doodle } from "../components/Doodles";
import { useCatalogVersion, useShippingConfig } from "../lib/catalog-store";
import { shippingHeadline, shippingShortLabel } from "../lib/commerce";
import { colorAvailable, firstAvailableSelection, hasVariantStock, sizeAvailable, variantAvailable } from "../lib/variants";

export function Product() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { add, toggleWish, inWish } = useShop();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [error, setError] = useState(false);
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [qty, setQty] = useState(1);
  const [active, setActive] = useState(0);
  const catalogVersion = useCatalogVersion();
  const shipping = useShippingConfig();

  useEffect(() => {
    setProduct(null);
    setError(false);
    setActive(0);
    api<ProductDetail>(`/api/products/${slug}`)
      .then((data) => {
        setProduct(data);
        document.title = `${data.name} | Babycon`;
        const selection = firstAvailableSelection(data);
        setSize(selection.size);
        setColor(selection.color);
        const colorIndex = selection.color ? data.colors.findIndex((entry) => entry === selection.color) : -1;
        if (colorIndex >= 0 && data.images.length > 0) {
          setActive(Math.min(colorIndex, data.images.length - 1));
        } else {
          setActive(0);
        }
      })
      .catch(() => setError(true));
  }, [slug, catalogVersion]);

  const off = useMemo(
    () => (product ? discount(product.price, product.compareAtPrice) : null),
    [product],
  );

  const available = useMemo(
    () => (product ? variantAvailable(product, size, color) : 0),
    [product, size, color],
  );
  const tracksVariants = product ? hasVariantStock(product) : false;
  const maxQty = Math.max(1, Math.min(20, available));

  useEffect(() => {
    if (!product) return;
    setQty((value) => Math.max(1, Math.min(value, maxQty)));
  }, [product, maxQty]);

  if (error) {
    return (
      <div className="container-x py-20 text-center">
        <p className="font-display text-3xl text-navy">We couldn't find that piece</p>
        <Link to="/shop" className="btn btn-primary mt-5">
          Back to the shop
        </Link>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container-x grid grid-cols-1 gap-8 py-10 lg:grid-cols-2">
        <div className="aspect-square animate-pulse rounded-2xl bg-sand" />
        <div className="min-w-0 space-y-3">
          <div className="h-4 w-24 animate-pulse rounded bg-sand" />
          <div className="h-10 w-3/4 animate-pulse rounded bg-sand" />
          <div className="h-5 w-32 animate-pulse rounded bg-sand" />
          <div className="h-28 animate-pulse rounded bg-sand" />
        </div>
      </div>
    );
  }

  const wished = inWish(product.id);
  const image = product.images[active] ?? product.images[0];

  return (
    <div className="container-x py-6 sm:py-8">
      <nav className="mb-5 flex items-center gap-1.5 text-[11px] text-mauve">
        <Link to="/" className="transition hover:text-berry">
          Home
        </Link>
        <span>/</span>
        <Link to={`/shop?category=${product.category.slug}`} className="transition hover:text-berry">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="line-clamp-1 text-navy/70">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <div className="relative aspect-square overflow-hidden rounded-[20px] bg-sand">
            {image ? (
              <img
                src={assetUrl(image.url)}
                srcSet={responsiveSrcSet(image.url)}
                sizes="(max-width: 1023px) 100vw, 600px"
                alt={image.altText || product.name}
                fetchPriority="high"
                className="size-full object-cover"
              />
            ) : null}
            {off ? (
              <span className="absolute left-3 top-3 z-[2] rounded-md bg-berry px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white shadow-sm">
                {off}% off
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => toggleWish(product)}
              aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
              className={`absolute right-3 top-3 z-[2] flex size-9 items-center justify-center rounded-full shadow-sm transition hover:scale-110 ${
                wished ? "bg-berry text-white" : "bg-white/90 text-navy hover:text-berry"
              }`}
            >
              <Heart className={`size-4 ${wished ? "fill-current" : ""}`} />
            </button>
            <Doodle name="heart" className="doodle-float bottom-3 left-3 z-[2] size-7 opacity-90" />
          </div>
          {product.images.length > 1 && (
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
              {product.images.map((item, index) => (
                <button
                  key={`${item.url}-${index}`}
                  onClick={() => {
                    setActive(index);
                    if (product.colors.length > 0) {
                      const nextColor = product.colors[Math.min(index, product.colors.length - 1)];
                      if (nextColor) setColor(nextColor);
                    }
                  }}
                  className={`size-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    index === active ? "border-berry shadow-sm" : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  <img
                    src={assetUrl(item.url)}
                    srcSet={responsiveSrcSet(item.url)}
                    sizes="64px"
                    alt={product.colors[index] ? `${product.name} ${product.colors[index]}` : product.name}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 lg:py-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cerulean">
            {product.category.name}
          </p>
          <h1 className="mt-2 text-[26px] leading-tight text-navy sm:text-[32px]">{product.name}</h1>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-mauve">
            <span className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`size-3.5 ${
                    star <= Math.round(product.rating) ? "fill-gold text-gold" : "text-line"
                  }`}
                />
              ))}
            </span>
            <span className="font-semibold text-navy">{product.rating.toFixed(1)}</span>
            <span>· {product.reviewCount} reviews</span>
            <span>· {product.soldCount}+ sold</span>
          </div>

          <div className="mt-5 border-y border-line py-4">
            <div className="flex flex-wrap items-end gap-2.5">
              <span className="text-[13px] font-semibold text-mauve">Sale price</span>
              <span className="text-[26px] font-bold leading-none text-navy">{money.format(product.price)}</span>
              {product.compareAtPrice ? (
                <>
                  <span className="text-[13px] font-semibold text-mauve">Regular price</span>
                  <span className="text-sm text-mauve line-through">{money.format(product.compareAtPrice)}</span>
                </>
              ) : null}
              {off ? (
                <span className="rounded-md bg-blush px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-berry">
                  Save {off}%
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-[11px] text-mauve">Inclusive of all taxes · {shippingShortLabel(shipping)}</p>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-navy/75">{product.shortDescription}</p>

          {product.sizes.length > 0 && (
            <div className="mt-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mauve">Size</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.sizes.map((option) => {
                  const optionStock = tracksVariants ? sizeAvailable(product, option) : available;
                  const soldOut = optionStock <= 0;
                  return (
                    <button
                      key={option}
                      onClick={() => !soldOut && setSize(option)}
                      disabled={soldOut}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        size === option
                          ? "border-berry bg-berry text-white"
                          : soldOut
                            ? "cursor-not-allowed border-line bg-sand text-mauve/60 line-through"
                            : "border-line bg-white text-navy/70 hover:border-berry/40 hover:text-berry"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.colors.length > 0 && (
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mauve">Colour</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.colors.map((option) => {
                  const optionStock = tracksVariants ? colorAvailable(product, option) : available;
                  const soldOut = optionStock <= 0;
                  return (
                    <button
                      key={option}
                      onClick={() => {
                        if (soldOut) return;
                        setColor(option);
                        const imageIndex = product.colors.indexOf(option);
                        if (imageIndex >= 0 && product.images.length > 0) {
                          setActive(Math.min(imageIndex, product.images.length - 1));
                        }
                      }}
                      disabled={soldOut}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        color === option
                          ? "border-berry bg-blush text-berry"
                          : soldOut
                            ? "cursor-not-allowed border-line bg-sand text-mauve/60 line-through"
                            : "border-line bg-white text-navy/70 hover:border-berry/40 hover:text-berry"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div className="flex items-center justify-between gap-3 sm:contents">
              <div className="flex items-center rounded-full border border-line bg-white">
                <button onClick={() => setQty((value) => Math.max(1, value - 1))} className="p-2.5 text-[#e11d48]" aria-label="Decrease">
                  <Minus className="size-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold">{qty}</span>
                <button
                  onClick={() => setQty((value) => Math.min(maxQty, value + 1))}
                  disabled={qty >= maxQty}
                  className="p-2.5 text-[#16a34a] disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Increase"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <button
                onClick={() => toggleWish(product)}
                aria-label="Save to wishlist"
                className={`flex size-11 shrink-0 items-center justify-center rounded-full border transition sm:order-4 ${
                  wished ? "border-[#e11d48] bg-[#e11d48] text-white" : "border-[#e11d48]/30 bg-white text-[#e11d48] hover:bg-[#e11d48] hover:text-white"
                }`}
              >
                <Heart className={`size-4 ${wished ? "fill-current" : ""}`} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:min-w-0 sm:flex-1">
              <button
                onClick={() => add(product, { size, color, qty })}
                disabled={available <= 0}
                className="btn btn-primary h-12 min-w-0 justify-center whitespace-nowrap px-3 text-[13px] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1 sm:px-5 sm:text-sm"
              >
                <ShoppingBag className="size-4 shrink-0" /> {available > 0 ? "Add to cart" : "Out of stock"}
              </button>
              <button
                onClick={() => {
                  add(product, { size, color, qty, openDrawer: false });
                  navigate("/checkout");
                }}
                disabled={available <= 0}
                className="btn h-12 min-w-0 justify-center whitespace-nowrap bg-plum px-3 text-[13px] text-white hover:bg-berry disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1 sm:px-5 sm:text-sm"
              >
                <Zap className="size-4 shrink-0" /> Buy now
              </button>
            </div>
          </div>
          {tracksVariants ? (
            <p className={`mt-2 text-[11px] font-semibold ${available > 0 ? "text-cerulean" : "text-berry"}`}>
              {available > 0
                ? `Only ${available} left in ${[color, size].filter(Boolean).join(" · ")}`
                : "Out of stock for this colour and size."}
            </p>
          ) : null}

          <div className="mt-5 grid gap-2 rounded-2xl bg-blush p-4 text-[12px] text-navy/80">
            <p className="flex items-center gap-2">
              <Truck className="size-4 text-[#0284c7]" /> Dispatched within 24–48 hours
            </p>
            <p className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[#16a34a]" /> 7-day easy replacement
            </p>
            <p className="flex items-center gap-2">
              <BadgeCheck className="size-4 text-[#7c3aed]" /> {available > 0 ? `${available} in stock` : "Out of stock"}
            </p>
          </div>

          <div className="mt-6 divide-y divide-line border-y border-line">
            <details className="group py-3.5" open>
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-navy">
                Description
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-mauve">
                {product.description}
              </p>
            </details>
            {product.fabric ? (
              <details className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-navy">
                  Fabric & care
                  <ChevronDown className="size-4 transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-[13px] leading-relaxed text-mauve">
                  {product.fabric}
                  {product.care ? ` · ${product.care}` : ""}
                </p>
              </details>
            ) : null}
            <details className="group py-3.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-navy">
                Shipping & returns
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-[13px] leading-relaxed text-mauve">
                {product.returnsPolicy ||
                  `${shippingHeadline(shipping)}. Orders are dispatched in 24–48 hours and usually arrive in 3–6 working days. Unused pieces with tags can be exchanged within 7 days.`}
              </p>
            </details>
          </div>

          {product.collections.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {product.collections.map((collection) => (
                <Link
                  key={collection.slug}
                  to={`/collections/${collection.slug}`}
                  className="rounded-full bg-blush px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-berry transition hover:bg-berry hover:text-white"
                >
                  {collection.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {product.reviews.length > 0 && (
        <section className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
            <h2 className="text-[24px] text-navy sm:text-[30px]">Parent reviews</h2>
            <p className="text-xs text-mauve">
              {product.rating.toFixed(1)} average · {product.reviewCount} reviews
            </p>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {product.reviews.map((review) => (
              <blockquote key={review.id} className="rounded-2xl border border-line bg-sand p-4">
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`size-3.5 ${star <= review.rating ? "fill-gold text-gold" : "text-line"}`}
                    />
                  ))}
                </div>
                {review.title ? <p className="mt-2 text-sm font-bold text-navy">{review.title}</p> : null}
                <p className="mt-1 text-[13px] leading-relaxed text-navy/70">{review.body}</p>
                <footer className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-mauve">
                  {review.authorName}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {product.related.length > 0 && (
        <section className="mt-16">
          <h2 className="text-[24px] text-navy sm:text-[30px]">You may also love</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {product.related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

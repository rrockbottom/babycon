import { Link, useNavigate } from "react-router-dom";
import { Heart, ShoppingBag, Zap } from "lucide-react";
import { discount, money } from "../lib/api";
import { assetUrl, responsiveSrcSet } from "../lib/assets";
import { useShop } from "../store/shop";
import type { ProductCard as ProductCardType } from "../types";

export function ProductCard({ product }: { product: ProductCardType }) {
  const { add, toggleWish, inWish } = useShop();
  const navigate = useNavigate();
  const wished = inWish(product.id);
  const href = `/product/${product.slug}`;
  const off = discount(product.price, product.compareAtPrice);

  function buyNow() {
    add(product, { openDrawer: false });
    navigate("/checkout");
  }

  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-sand transition duration-500 group-hover:shadow-[0_24px_50px_-34px_rgba(81,64,71,0.38)]">
        <Link to={href} className="absolute inset-0 z-[1]" aria-label={`View ${product.name}`}>
          {product.images[0] ? (
            <img
              src={assetUrl(product.images[0].url)}
              srcSet={responsiveSrcSet(product.images[0].url)}
              sizes="(max-width: 639px) 45vw, 300px"
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover transition-all duration-700 group-hover:scale-105 group-hover:opacity-0"
            />
          ) : null}
          {product.images[1] ? (
            <img
              src={assetUrl(product.images[1].url)}
              srcSet={responsiveSrcSet(product.images[1].url)}
              sizes="(max-width: 639px) 45vw, 300px"
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover opacity-0 transition-all duration-700 group-hover:scale-105 group-hover:opacity-100"
            />
          ) : null}
        </Link>

        {off ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 z-[2] rounded-md bg-berry px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white shadow-sm">
            {off}% off
          </span>
        ) : product.badges[0] ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 z-[2] rounded-md bg-berry px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white shadow-sm">
            {product.badges[0]}
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => toggleWish(product)}
          aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
          className={`absolute right-2.5 top-2.5 z-[3] flex size-8 items-center justify-center rounded-full shadow-sm transition hover:scale-110 ${
            wished ? "bg-[#e11d48] text-white" : "bg-white/90 text-[#e11d48] hover:bg-[#e11d48] hover:text-white"
          }`}
        >
          <Heart className={`size-4 ${wished ? "fill-current" : ""}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-3">
        <Link
          to={href}
          className="line-clamp-2 min-h-[2.6em] font-display text-[13px] font-semibold leading-snug text-navy transition group-hover:text-berry"
        >
          {product.name}
        </Link>
        <div className="mt-auto pt-1.5">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-[14px] font-semibold text-navy">{money.format(product.price)}</span>
            {product.compareAtPrice ? (
              <span className="text-[12px] text-mauve line-through">{money.format(product.compareAtPrice)}</span>
            ) : null}
          </div>
          <div className="mt-2.5 grid gap-1.5">
            <button
              type="button"
              onClick={buyNow}
              disabled={product.stock <= 0}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-berry text-[11px] font-bold uppercase tracking-[0.1em] text-white transition hover:bg-plum disabled:cursor-not-allowed disabled:bg-mauve/50"
            >
              <Zap className="size-3.5" /> {product.stock > 0 ? "Buy now" : "Out of stock"}
            </button>
            <button
              type="button"
              onClick={() => add(product)}
              disabled={product.stock <= 0}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-berry/40 bg-white text-[11px] font-bold uppercase tracking-[0.1em] text-berry transition hover:bg-blush disabled:cursor-not-allowed disabled:border-line disabled:text-mauve/60"
            >
              <ShoppingBag className="size-3.5" /> {product.stock > 0 ? "Add to cart" : "Out of stock"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

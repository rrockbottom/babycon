import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  AtSign,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Play,
  Quote,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import { api, money } from "../lib/api";
import type { Banner, ContactInfo, HomeData, InstagramFeedItem } from "../types";
import { ProductCard } from "../components/ProductCard";
import { fetchFeedback, type FeedbackEntry } from "../lib/feedback";

const FeedbackModal = lazy(() =>
  import("../components/FeedbackModal").then((module) => ({ default: module.FeedbackModal })),
);
const InstagramMedia = lazy(() =>
  import("../components/InstagramMedia").then((module) => ({ default: module.InstagramMedia })),
);
import { Doodle } from "../components/Doodles";
import { assetUrl, responsiveSrcSet } from "../lib/assets";
import { isInstagramUrl } from "../lib/instagram";
import { loadCatalog, useCatalogVersion, defaultAgeGroups } from "../lib/catalog-store";
import { defaultContact, resolveContact } from "../lib/contact";

const heroPromos = [
  {
    key: "hospital-kit",
    href: "/collections/new-born-essentials",
    desktop: "/images/reference/hero-sale.webp",
    mobile: "/images/reference/hero-sale-mobile.webp",
    alt: "Newborn hospital kit special offer",
  },
  {
    key: "cloth-diapers",
    href: "/shop?category=muslin-cloths",
    desktop: "/images/reference/hero-diapers.webp",
    mobile: "/images/reference/hero-diapers-mobile.webp",
    alt: "Reusable cloth diapers and muslin essentials",
  },
  {
    key: "baby-quilt",
    href: "/shop?category=blankets-swaddles",
    desktop: "/images/reference/hero-quilt.webp",
    mobile: "/images/reference/hero-quilt-mobile.webp",
    alt: "Cosy baby quilts and nursery bedding",
  },
];

const exploreCategories = [
  { name: "Newborn Clothing", href: "/shop", image: "/images/reference/cat-baby-clothing.webp" },
  { name: "Nappies", href: "/shop?category=muslin-cloths", image: "/images/reference/cat-diaper-nappy.webp" },
  { name: "Baby Comfort", href: "/shop?category=everyday-essentials", image: "/images/reference/cat-baby-essentials.webp" },
  { name: "Baby care", href: "/shop?category=bath-care", image: "/images/reference/cat-baby-care.webp" },
  { name: "Newborn kit", href: "/collections/new-born-essentials", image: "/images/reference/cat-hospital-kit.webp" },
  { name: "Beddings", href: "/shop?category=blankets-swaddles", image: "/images/reference/cat-baby-bedding.webp" },
  { name: "baby Frocks", href: "/shop?category=dresses", image: "/images/reference/cat-frocks.webp" },
  { name: "Jabla & Shorts", href: "/shop?category=sets-combos", image: "/images/reference/cat-jabla-shorts.webp" },
];

const highlights = [
  { icon: BadgeCheck, title: "Premium quality", text: "Muslin & gentle cottons", tone: "bg-[#e0f2fe] text-[#0284c7]" },
  { icon: Leaf, title: "Baby-safe fabrics", text: "Skin-friendly, breathable", tone: "bg-[#dcfce7] text-[#16a34a]" },
  { icon: Truck, title: "Quick dispatch", text: "Within 24–48 hours", tone: "bg-[#fef3c7] text-[#d97706]" },
  { icon: ShieldCheck, title: "Easy returns", text: "7-day replacement", tone: "bg-[#ede9fe] text-[#7c3aed]" },
];

const fallbackSlides: Banner[] = [
  {
    key: "slide-1",
    eyebrow: "Newborn hospital kits",
    headline: "Softness for the very first days.",
    body: "Hospital-ready kits, gentle muslin and everyday essentials, thoughtfully packed for your little one.",
    image: "/images/banners/hero-1.webp",
    ctaLabel: "Shop the collection",
    ctaHref: "/shop",
  },
  {
    key: "slide-2",
    eyebrow: "Gentle everyday layers",
    headline: "Made for tiny, tender skin.",
    body: "Breathable muslin and soft cotton that keep up with every cuddle, nap and first adventure.",
    image: "/images/banners/hero-2.webp",
    ctaLabel: "Explore newborn essentials",
    ctaHref: "/collections/new-born-essentials",
  },
  {
    key: "slide-3",
    eyebrow: "Little milestones",
    headline: "Everything they need to come home.",
    body: "Beautifully bundled newborn kits, ready to go home with your growing family.",
    image: "/images/banners/hero-3.webp",
    ctaLabel: "Shop hospital kits",
    ctaHref: "/collections/new-born-essentials",
  },
];

function Stars({ rating = 5, className = "" }: { rating?: number; className?: string }) {
  return (
    <span className={`flex items-center gap-0.5 ${className}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`size-3.5 ${star <= Math.round(rating) ? "fill-gold text-gold" : "text-line"}`}
        />
      ))}
    </span>
  );
}

function embedUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/")) {
        const u = new URL(url);
        u.searchParams.set("autoplay", "1");
        u.searchParams.set("mute", "1");
        u.searchParams.set("loop", "1");
        u.searchParams.set("playsinline", "1");
        return u.toString();
      }
      const id = parsed.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&rel=0`;
      const shorts = parsed.pathname.match(/^\/shorts\/([^/?]+)/);
      if (shorts) return `https://www.youtube.com/embed/${shorts[1]}?autoplay=1&mute=1&loop=1&playlist=${shorts[1]}&playsinline=1&rel=0`;
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "");
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&rel=0`;
    }
    if (host === "vimeo.com") {
      const id = parsed.pathname.replace(/^\//, "");
      if (id) return `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1&autopause=0&playsinline=1`;
    }
    if (host === "instagram.com") {
      const match = parsed.pathname.match(/\/(reel|p|tv)\/([^/?]+)/);
      if (match) return `https://www.instagram.com/${match[1]}/${match[2]}/embed/captioned/`;
      if (parsed.pathname.includes("/embed")) return url;
    }
  } catch {
    return null;
  }
  return null;
}

function youtubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return parsed.pathname.replace(/^\//, "") || null;
    if (host === "youtube.com" || host === "m.youtube.com") {
      return (
        parsed.searchParams.get("v") ||
        parsed.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1] ||
        null
      );
    }
  } catch {
    return null;
  }
  return null;
}

function InstagramEmbed({ item }: { item: InstagramFeedItem }) {
  const [active, setActive] = useState(false);
  const src = embedUrl(item.url);
  const instagram = isInstagramUrl(item.url);
  const videoId = youtubeId(item.url);
  const playLabel = item.caption ? `Watch video ${item.caption}` : "Watch video";
  return (
    <figure className="shrink-0 w-[220px] sm:w-[260px] overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <div className="aspect-[9/16] w-full bg-blush">
        {active && instagram ? (
          <Suspense fallback={null}>
            <InstagramMedia url={item.url} caption={item.caption} className="size-full" aspectClassName="size-full" />
          </Suspense>
        ) : active && src ? (
          <iframe
            src={src}
            title={item.caption || "Babycon Instagram video"}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="size-full"
          />
        ) : src || instagram ? (
          <button
            type="button"
            onClick={() => setActive(true)}
            aria-label={playLabel}
            className="group/play relative block size-full cursor-pointer overflow-hidden"
          >
            {videoId ? (
              <img
                src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            ) : (
              <span className="flex size-full flex-col items-center justify-center gap-2 bg-[linear-gradient(160deg,#97355a,#b85c7a_55%,#efa3bd)] px-4 text-center text-white">
                <AtSign className="size-8" aria-hidden />
                <span className="text-xs font-bold uppercase tracking-[0.14em]">Watch video</span>
                <span className="line-clamp-3 text-[11px] font-medium normal-case tracking-normal text-white/85">
                  {item.caption || "Babycon on Instagram"}
                </span>
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur-sm transition group-hover/play:scale-110 group-hover/play:bg-black/60">
                <Play className="ml-0.5 size-6 fill-current" aria-hidden />
              </span>
            </span>
          </button>
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 px-3 text-center text-xs font-semibold text-berry">
            <AtSign className="size-6" />
            Video unavailable
          </div>
        )}
      </div>
      {item.caption ? <figcaption className="p-2 text-[11px] text-mauve line-clamp-2">{item.caption}</figcaption> : null}
    </figure>
  );
}

export function Home() {
  const [data, setData] = useState<HomeData | null>(null);
  const [ageGroups, setAgeGroups] = useState(defaultAgeGroups);
  const [contact, setContact] = useState<ContactInfo>(defaultContact);
  const [slide, setSlide] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const catalogVersion = useCatalogVersion();

  useEffect(() => {
    const loadFeedback = () => {
      void fetchFeedback().then((items) =>
        setFeedback(items.filter((item) => item.message && item.rating >= 1)),
      );
    };
    loadFeedback();
    window.addEventListener("focus", loadFeedback);
    window.addEventListener("babycon:feedback", loadFeedback);
    return () => {
      window.removeEventListener("focus", loadFeedback);
      window.removeEventListener("babycon:feedback", loadFeedback);
    };
  }, []);

  useEffect(() => {
    api<HomeData>("/api/home").then(setData).catch(() => undefined);
    api<ContactInfo>("/api/contact")
      .then((info) => setContact(resolveContact(info)))
      .catch(() => setContact(defaultContact));
    loadCatalog().then((catalog) => {
      setAgeGroups(catalog.ageGroups ?? defaultAgeGroups);
    });
  }, [catalogVersion]);

  const collections = data?.collections ?? [];
  const top = data?.topSelling ?? [];
  const featured = data?.featured ?? [];
  const banners = data?.banners ?? [];
  const testimonials = data?.testimonials ?? [];
  const parentReviews = [
    ...feedback.map((entry) => ({
      id: entry.id,
      authorName: entry.name,
      location: entry.source === "order" ? "Verified buyer" : "Website feedback",
      quote: entry.message,
      rating: entry.rating,
    })),
    ...testimonials.map((testimonial) => ({
      id: testimonial.id,
      authorName: testimonial.authorName,
      location: testimonial.location ?? "Erode",
      quote: testimonial.quote,
      rating: testimonial.rating,
    })),
  ].slice(0, 10);
  const ages = ageGroups.map((age, index) => ({
    ...age,
    image: age.image || defaultAgeGroups[index]?.image || defaultAgeGroups[0].image,
  }));

  const liveBanners = banners.filter((banner) => banner.image);
  const slides = liveBanners.length
    ? liveBanners.map((banner) => ({
        key: banner.key,
        href: banner.ctaHref || "/shop",
        desktop: banner.image as string,
        mobile: banner.mobileImage || (banner.image as string),
        alt: banner.headline || banner.eyebrow || "Babycon banner",
      }))
    : heroPromos;

  const activeSlide = Math.min(slide, slides.length - 1);
  const heroBanner = banners.find((banner) => banner.image) ?? fallbackSlides[1];

  const categoryTiles = data?.categories?.length
    ? data.categories.slice(0, 8).map((category) => ({
        name: category.name,
        href: `/shop?category=${category.slug}`,
        image: category.image || "/images/reference/cat-baby-clothing.webp",
      }))
    : exploreCategories;

  const instagramFeed = data?.instagramFeed ?? [];

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setTimeout(() => {
      setSlide((current) => (current + 1) % slides.length);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [slide, slides.length]);

  const promoProducts = (featured.length ? featured : top).slice(0, 6);

  const instagramImages = Array.from(
    new Set(
      [
        ...top.map((product) => product.images[0]?.url).filter((url): url is string => Boolean(url)),
        ...collections.map((collection) => collection.image).filter((url): url is string => Boolean(url)),
        "/images/banners/story.webp",
        "/images/banners/editorial-girl.webp",
        "/images/banners/editorial-boy.webp",
        "/images/banners/hero-2.webp",
      ],
    ),
  ).slice(0, 6);

  return (
    <>
      <h1 className="sr-only">Babycon — soft baby clothing, muslin essentials and newborn hospital kits in India</h1>

      {/* Age strip — colourful left-to-right manual scroller */}
      {ages.length > 0 ? (
        <section id="shop-by-age" className="container-x scroll-mt-28 pt-4">
          <div className="age-panel relative overflow-hidden rounded-[2rem] border border-white/70 px-4 py-6 shadow-[0_30px_80px_-64px_rgba(81,64,71,0.55)] sm:px-7 sm:py-7">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <Doodle name="star" color="#f6b73c" className="doodle-float left-3 top-3 size-6 sm:left-6 sm:size-8" />
              <Doodle name="cloud" color="#8fd3ff" className="doodle-float right-14 top-2 size-8 opacity-90 sm:right-28 sm:size-10" />
              <Doodle name="heart" color="#ff7aa2" className="right-4 top-11 size-5 opacity-90 sm:right-10 sm:top-12 sm:size-6" />
              <span className="age-dot-field" />
            </div>

            <div className="relative mb-4 flex items-end justify-between gap-3">
              <div>
                <span className="section-kicker">Find their fit</span>
                <h2 className="mt-2 text-[22px] text-black sm:text-[28px]">Shop by age</h2>
              </div>
              <Link to="/shop" className="flex items-center gap-1 pb-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-black hover:text-berry">
                All sizes <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            <div className="relative">
              <div className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0">
                {ages.map((age) => (
                  <Link
                    key={age.id}
                    to={age.href}
                    className="group flex w-[calc((100%-1rem)/3)] max-w-[118px] shrink-0 snap-start flex-col items-center text-center sm:w-full sm:max-w-[120px] sm:justify-self-center"
                  >
                    <span className="relative block size-[70px] rounded-full bg-blush p-[3px] transition duration-500 group-hover:-translate-y-1 group-hover:bg-rose min-[360px]:size-[80px] sm:size-[92px]">
                      <img
                        src={assetUrl(age.image)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="relative size-full rounded-full border-[2px] border-white object-cover shadow-sm"
                      />
                    </span>
                    <span className="mt-2.5 text-[12px] font-bold uppercase leading-tight tracking-[0.06em] text-black sm:text-[13px]">{age.label}</span>
                    {age.sub ? <span className="mt-0.5 text-[13px] font-medium leading-tight text-[#514047] sm:text-[13px] lg:text-[14px]">{age.sub}</span> : null}
                  </Link>
                ))}
              </div>
              <p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-[0.1em] text-[#514047]/75 sm:hidden">
                Scroll to view all ages →
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Hero slider */}
      <section className="container-x pt-5">
        <div className="relative isolate overflow-hidden rounded-[20px] bg-plum">
          <div className="relative aspect-[4/5] sm:aspect-[2048/682]">
            {slides.map((promo, index) => (
              <Link
                key={promo.key}
                to={promo.href}
                className={`absolute inset-0 block transition-opacity duration-700 ${
                  index === activeSlide ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
                inert={index !== activeSlide}
              >
                <picture>
                  <source media="(max-width: 639px)" srcSet={assetUrl(promo.mobile)} />
                  <img
                    src={assetUrl(promo.desktop)}
                    alt={promo.alt}
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    decoding={index === 0 ? "sync" : "async"}
                    className="size-full object-cover"
                  />
                </picture>
              </Link>
            ))}
            <span className="pointer-events-none absolute inset-0 z-[1] bg-[linear-gradient(115deg,rgba(248,200,220,0.38),rgba(248,200,220,0.05)_48%,transparent_70%)]" />
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlide((activeSlide - 1 + slides.length) % slides.length)}
                aria-label="Previous slide"
                className="absolute left-3 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-plum shadow-md backdrop-blur transition hover:bg-white"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => setSlide((activeSlide + 1) % slides.length)}
                aria-label="Next slide"
                className="absolute right-3 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-plum shadow-md backdrop-blur transition hover:bg-white"
              >
                <ChevronRight className="size-5" />
              </button>
              <div className="absolute inset-x-0 bottom-3 z-10 flex items-center justify-center">
                {slides.map((promo, index) => (
                  <button
                    key={promo.key}
                    type="button"
                    onClick={() => setSlide(index)}
                    aria-label={`Go to slide ${index + 1}`}
                    aria-current={index === activeSlide ? "true" : undefined}
                    className="group flex size-6 items-center justify-center"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all ${
                        index === activeSlide
                          ? "w-6 bg-white"
                          : "w-1.5 bg-white/60 group-hover:bg-white/90"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </>
          )}

          <Doodle name="heart" color="#ff7aa2" className="doodle-float left-3 top-3 z-10 size-6 sm:left-5 sm:top-5 sm:size-8" />
          <Doodle name="star" color="#f6b73c" className="doodle-float right-3 top-3 z-10 size-5 sm:right-5 sm:top-5 sm:size-7" />
          <Doodle name="sparkle" color="#b388ff" className="bottom-3 right-3 z-10 hidden size-6 opacity-90 sm:block" />
          <Doodle name="cloud" color="#8fd3ff" className="bottom-4 left-4 z-10 hidden size-8 opacity-80 sm:block" />
        </div>
      </section>

      {/* Trust strip */}
      <section className="container-x pt-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {highlights.map((item) => (
            <div key={item.title} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-3.5 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${item.tone} sm:size-10`}>
                <item.icon className="size-[18px] sm:size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-bold leading-snug text-navy">{item.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-mauve">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Explore by category */}
      <section className="container-x py-12">
        <div className="relative text-center">
          <Doodle name="sparkle" color="#b388ff" className="doodle-float -top-2 left-[calc(50%-9rem)] hidden size-7 sm:inline-flex" />
          <Doodle name="squiggle" color="#f6b73c" className="left-[calc(50%+7.5rem)] top-4 hidden size-8 opacity-90 sm:inline-flex" />
          <Doodle name="star" color="#8fd3ff" className="right-[calc(50%-12rem)] top-6 hidden size-5 opacity-90 sm:inline-flex" />
          <span className="section-kicker">Explore by category</span>
          <h2 className="mt-3 text-[26px] text-black sm:text-[32px]">Every little thing, sorted</h2>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
          {categoryTiles.map((category) => (
            <Link key={category.name} to={category.href} className="group block">
              <span className="relative block aspect-square overflow-hidden rounded-[28px] border border-line bg-blush shadow-[0_18px_40px_-32px_rgba(81,64,71,0.45)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_24px_50px_-30px_rgba(81,64,71,0.38)]">
                <img
                  src={assetUrl(category.image)}
                  srcSet={responsiveSrcSet(category.image, 800)}
                  sizes="(max-width: 639px) 45vw, 300px"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-plum/20 to-transparent opacity-0 transition group-hover:opacity-100" />
              </span>
              <span className="mt-3 block text-center font-display text-[14px] font-semibold leading-snug text-navy transition group-hover:text-berry sm:text-[15px]">
                {category.name}
              </span>
            </Link>
          ))}
        </div>
      </section>


      {/* Store highlights */}
      {top.length ? (
        <section className="container-x pb-12">
          <div className="text-center">
            <span className="section-kicker">Store highlights</span>
            <h2 className="mt-3 text-[26px] text-plum sm:text-[32px]">Top selling newborn kits</h2>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
            {top.slice(0, 6).map((product, index) => (
              <Link key={product.id} to={`/product/${product.slug}`} className="group flex h-full flex-col">
                <span className="relative block aspect-square overflow-hidden rounded-2xl bg-sand">
                  {product.images[0] ? (
                    <img
                      src={assetUrl(product.images[0].url)}
                      srcSet={responsiveSrcSet(product.images[0].url)}
                      sizes="(max-width: 639px) 45vw, 200px"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : null}
                  <span className="absolute left-2 top-2 flex size-7 items-center justify-center rounded-full bg-berry text-[11px] font-bold text-white shadow-sm">
                    #{index + 1}
                  </span>
                </span>
                <span className="mt-2.5 line-clamp-2 min-h-[2.6em] block font-display text-[12px] font-semibold leading-snug text-navy transition group-hover:text-berry">
                  {product.name}
                </span>
                <span className="mt-auto block pt-1 text-[13px] font-semibold text-navy">{money.format(product.price)}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* New in / featured products */}
      {promoProducts.length ? (
        <section className="bg-sand py-12">
          <div className="container-x">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="section-kicker">Just in</span>
                <h2 className="mt-3 text-[26px] text-plum sm:text-[32px]">New in this week</h2>
              </div>
              <Link to="/shop" className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-plum hover:text-berry">
                Shop all <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
              {promoProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Reviews + Instagram + achievements */}
      <section className="container-x py-12">
        <div className="text-center">
          <span className="section-kicker">Kind words</span>
          <h2 className="mt-3 text-[26px] text-plum sm:text-[32px]">Loved by parents</h2>
        </div>
        <div className="mt-7 flex flex-col gap-5 rounded-[2rem] border border-line bg-sand p-5 md:flex-row md:items-center md:p-6">
          <div className="shrink-0 text-center md:w-52 md:border-r md:border-line md:pr-6">
            <p className="font-display text-3xl font-bold text-navy">Excellent</p>
            <Stars className="mt-2 justify-center" />
            <p className="mt-2 text-[11px] text-mauve">Based on our parent reviews</p>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="mt-3 inline-flex h-8 items-center justify-center rounded-full border border-berry/40 bg-white px-3 text-[10px] font-bold uppercase tracking-[0.1em] text-berry transition hover:bg-blush"
            >
              Share your feedback
            </button>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {parentReviews.slice(0, 6).map((review) => (
              <figure key={review.id} className="w-full rounded-xl bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-semibold text-navy">{review.authorName}</p>
                  <Quote className="size-4 text-rose" />
                </div>
                <Stars rating={review.rating} className="mt-1.5" />
                <blockquote className="mt-2 line-clamp-4 text-[12.5px] leading-relaxed text-navy/75">
                  “{review.quote}”
                </blockquote>
                <figcaption className="mt-2 text-[10px] uppercase tracking-[0.12em] text-mauve">
                  {review.location}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>

        <div className="mt-14 text-center">
          <span className="section-kicker">Instagram</span>
          <h2 className="mt-3 text-[26px] text-plum sm:text-[34px]">Insta @babycon</h2>
          <p className="mt-1 text-sm text-mauve">Follow our little world of soft things</p>
          {instagramFeed.length ? (
            <div className="mt-6 overflow-hidden">
              <div className={instagramFeed.length > 1 ? "insta-marquee flex w-max gap-4" : "flex justify-center gap-4"}>
                {(instagramFeed.length > 1 ? [...instagramFeed, ...instagramFeed] : instagramFeed).map((item, index) => (
                  <InstagramEmbed key={`${item.id}-${index}`} item={item} />
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {instagramImages.map((image, index) => (
                <a
                  key={`${image}-${index}`}
                  href={contact.instagram}
                  target="_blank"
                  rel="noreferrer"
                  className="group relative block aspect-square overflow-hidden rounded-xl bg-blush"
                  aria-label="Open Babycon on Instagram"
                >
                  <img
                    src={assetUrl(image)}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-plum/0 text-white opacity-0 transition group-hover:bg-plum/40 group-hover:opacity-100">
                    <AtSign className="size-6" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="mt-12 rounded-[2rem] border border-line bg-white px-6 py-9 text-center sm:px-10">
          <span className="section-kicker">Our achievements</span>
          <h2 className="mt-3 text-[24px] text-plum sm:text-[30px]">Trusted by thousands of parents</h2>
          <div className="mx-auto mt-7 grid max-w-2xl grid-cols-3 gap-4">
            {[
              { value: "20K+", label: "Happy customers" },
              { value: "6+", label: "Years of care" },
              { value: "12+", label: "Countries reached" },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="font-display text-3xl font-bold text-navy sm:text-4xl">{stat.value}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-mauve">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {data === null && (
        <div className="container-x pb-10 text-center text-sm text-mauve">Loading the soft things…</div>
      )}

      {feedbackOpen ? (
        <Suspense fallback={null}>
          <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} source="site" />
        </Suspense>
      ) : null}
    </>
  );
}

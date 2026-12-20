import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Header } from "./Header";

const Footer = lazy(() => import("./Footer").then((module) => ({ default: module.Footer })));
const CartDrawer = lazy(() =>
  import("./CartDrawer").then((module) => ({ default: module.CartDrawer })),
);
const FloatingActions = lazy(() =>
  import("./FloatingActions").then((module) => ({ default: module.FloatingActions })),
);
import { Doodle } from "./Doodles";
import { useShop } from "../store/shop";
import { loadCatalog, refreshCatalog } from "../lib/catalog-store";

export function Layout() {
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const { notice, drawerOpen } = useShop();
  const [showFloating, setShowFloating] = useState(false);
  const [cartDrawerReady, setCartDrawerReady] = useState(false);

  // Floating feedback/chat actions and the footer are non-critical: load
  // them after the first paint so they never compete with the hero content.
  // The cart drawer loads the first time it is opened and then stays mounted
  // so its close transition still runs.
  useEffect(() => {
    const idle = window.setTimeout(() => setShowFloating(true), 2500);
    return () => window.clearTimeout(idle);
  }, []);

  useEffect(() => {
    if (drawerOpen) setCartDrawerReady(true);
  }, [drawerOpen]);

  function goBack() {
    if (location.key !== "default") navigate(-1);
    else navigate("/");
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  // Keep the canonical URL and title in sync with the current route so
  // subpages do not inherit the homepage canonical from index.html.
  useEffect(() => {
    const titles: Record<string, string> = {
      "/": "Babycon — Gentle beginnings, thoughtfully made",
      "/shop": "Shop baby clothing & essentials | Babycon",
      "/contact": "Contact us | Babycon",
      "/track-order": "Track your order | Babycon",
      "/cart": "Your cart | Babycon",
      "/login": "Sign in | Babycon",
      "/wishlist": "Your wishlist | Babycon",
      "/account": "Your account | Babycon",
    };
    document.title =
      titles[pathname] ??
      (pathname.startsWith("/product/")
        ? "Product | Babycon"
        : pathname.startsWith("/collections/")
          ? "Collection | Babycon"
          : "Babycon — Gentle beginnings, thoughtfully made");
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = `https://www.babycon.in${pathname === "/" ? "/" : pathname}`;
  }, [pathname]);

  // Keep the live catalog (shipping, coupons, images, stock) fresh on every
  // storefront page so admin edits reach open tabs without a hard refresh.
  useEffect(() => {
    void loadCatalog().catch(() => undefined);
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void refreshCatalog().catch(() => undefined);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "babycon.catalog" || event.key === "babycon.catalog.version") refresh();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 120_000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="page-in relative flex-1">
        <div aria-hidden className="page-decor">
          <span className="blob -left-24 top-[96px] size-72 bg-[#ffc9dd]" />
          <span className="blob -right-24 top-[420px] size-80 bg-[#c6e7ff]" />
          <span className="blob left-[22%] top-[880px] size-64 bg-[#fff0b8]" />
          <span className="blob right-[18%] top-[1320px] size-64 bg-[#e4d4ff]" />
          <Doodle name="star" color="#f6b73c" className="doodle-float left-4 top-[18%] size-5 opacity-60 sm:left-8 sm:size-6" />
          <Doodle name="heart" color="#ff7aa2" className="right-5 top-[26%] size-5 opacity-60 sm:right-10 sm:size-6" />
          <Doodle name="sparkle" color="#b388ff" className="doodle-float left-[8%] top-[48%] size-4 opacity-60 sm:size-5" />
          <Doodle name="cloud" color="#8fd3ff" className="right-[10%] top-[62%] size-7 opacity-60 sm:size-9" />
          <Doodle name="star" color="#ff9f68" className="bottom-[14%] left-[14%] size-4 opacity-60 sm:size-5" />
          <Doodle name="heart" color="#ff7aa2" className="bottom-[8%] right-[16%] size-4 opacity-60 sm:size-5" />
        </div>
        <div className="relative z-10">
          <Outlet />
        </div>
      </main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
      {cartDrawerReady ? (
        <Suspense fallback={null}>
          <CartDrawer />
        </Suspense>
      ) : null}
      {showFloating ? (
        <Suspense fallback={null}>
          <FloatingActions />
        </Suspense>
      ) : null}
      {pathname !== "/" && (
        <button
          type="button"
          onClick={goBack}
          aria-label="Go back"
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-3 z-50 inline-flex items-center gap-1.5 rounded-full border border-line bg-white/95 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] text-plum shadow-lg backdrop-blur transition hover:-translate-y-0.5 hover:bg-blush md:hidden"
        >
          <ArrowLeft className="size-4" /> Back
        </button>
      )}
      {notice && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-plum px-5 py-2.5 text-xs font-semibold text-white shadow-xl">
          {notice}
        </div>
      )}
    </div>
  );
}
